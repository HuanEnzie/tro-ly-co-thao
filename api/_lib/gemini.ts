/**
 * Gọi Gemini qua REST (không cần SDK). Key chỉ đọc ở máy chủ, gửi trong header chứ không đặt vào URL.
 * Xoay model khi gặp 400 / 404 / 429 / 5xx (giống bộ trợ lý của dự án rubik):
 * danh sách lấy từ GEMINI_MODELS, model chạy tốt được ưu tiên ở lần gọi sau.
 */
export class ApiError extends Error {
  /** thuLai: lỗi tạm thời, trình duyệt tự gọi lại được */
  constructor(public status: number, message: string, public thuLai = false) { super(message); }
}

/** đổi lỗi của Gemini (tiếng Anh) thành câu cô đọc hiểu; nguyên văn chỉ ghi ở nhật ký máy chủ */
export function loiChoCo(nguyenVan: string): ApiError {
  console.error('[gemini]', nguyenVan.slice(0, 300));
  if (/quota|exhausted|\b429\b|rate limit/i.test(nguyenVan)) return new ApiError(429, 'Máy AI tạm hết lượt. Cô đợi khoảng một phút rồi bấm Thử lại, việc đã làm vẫn còn.');
  if (/api key|permission|unauthenticated|\b40[13]\b/i.test(nguyenVan)) return new ApiError(503, 'Trợ lý chưa dùng được vì khoá AI của máy chủ có vấn đề. Cô báo người quản lý web giúp em.');
  if (/token count|too large|exceeds the maximum/i.test(nguyenVan)) return new ApiError(413, 'Cuộc trò chuyện dài quá. Cô mở cuộc trò chuyện mới nhé.');
  if (/high demand|overloaded|unavailable|internal|không gọi được|không trả lời|\b(?:500|502|503|504)\b/i.test(nguyenVan)) return new ApiError(503, 'Máy AI đang bận. Cô đợi một chút rồi bấm Thử lại, việc đã làm vẫn còn.', true);
  return new ApiError(502, 'Trợ lý chưa trả lời được câu này. Cô bấm Thử lại, hoặc mở cuộc trò chuyện mới rồi nhắn lại nhé.');
}

export interface GeminiResult { text: string; model: string; tokensIn: number; tokensOut: number; finish?: string }

const DEFAULT_MODELS = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];
const models = () => (process.env.GEMINI_MODELS ? process.env.GEMINI_MODELS.split(',').map(s => s.trim()).filter(Boolean) : DEFAULT_MODELS);
const keyOf = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || '';
export const geminiReady = () => !!keyOf();

let preferred = 0;
let doiLuc = 0; // lúc chuyển sang mô hình dự phòng
// soạn bài / soát giáo án không cần ra chữ ngay nên có thứ tự riêng: chỉ đổi mô hình khi mô hình chính hỏng, không đổi vì chat thấy nó chậm
let uuTien = 0, uuTienLuc = 0;

export async function callGemini(req: {
  system: string;
  user: string;
  schema?: Record<string, unknown>;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<GeminiResult> {
  const key = keyOf();
  if (!key) throw new ApiError(503, 'Máy chủ chưa có key Gemini (GEMINI_API_KEY).');
  const list = models();
  let lastError = 'Gemini không trả lời.';
  const het = Date.now() + (req.timeoutMs ?? 105_000); // máy chủ chỉ được chạy 120 giây cho cả các lần đổi mô hình
  if (uuTien && Date.now() - uuTienLuc > 600_000) uuTien = 0;
  const dau = uuTien;
  for (let k = 0; k < list.length; k++) {
    const i = (dau + k) % list.length;
    const model = list[i];
    // soát giáo án cần suy nghĩ một chút; model 2.5 dùng ngân sách token, model 3.x dùng mức
    const thinking = model.startsWith('gemini-2.5') ? { thinkingBudget: 1024 } : { thinkingLevel: 'low' };
    const body = {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: req.user }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: req.maxOutputTokens ?? 8192,
        thinkingConfig: thinking,
        responseMimeType: 'application/json',
        ...(req.schema && { responseSchema: req.schema }),
      },
    };
    const ctrl = new AbortController();
    const con = het - Date.now();
    if (con < 3_000) break;
    const timer = setTimeout(() => ctrl.abort(), k < list.length - 1 ? Math.min(con, 60_000) : con);
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } catch (e) {
      lastError = `Không gọi được Gemini (${(e as Error).name}${(e as { cause?: { code?: string } }).cause?.code ? ` ${(e as { cause?: { code?: string } }).cause!.code}` : ""}).`;
      continue;
    } finally {
      clearTimeout(timer);
    }
    const data = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
      error?: { message?: string };
    } | null;
    if (res.ok && data?.candidates?.length) {
      if (uuTien !== i) { uuTien = i; uuTienLuc = Date.now(); }
      const c = data.candidates[0];
      const u = data.usageMetadata ?? {};
      return {
        text: (c.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? '').join(''),
        model,
        tokensIn: u.promptTokenCount ?? 0,
        tokensOut: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
        finish: c.finishReason,
      };
    }
    lastError = data?.error?.message ?? `Gemini lỗi ${res.status}.`;
    if (![400, 404, 429, 500, 502, 503, 504].includes(res.status)) break;
    if (k < list.length - 1) console.warn(`[gemini] ${model} lỗi ${res.status}, chuyển ${list[(dau + k + 1) % list.length]}`);
  }
  throw loiChoCo(lastError);
}

// ---------------------------------------------------------------------------
// Chat có công cụ (function calling) cho trợ lý.
// Máy chủ chỉ chạy MỘT lượt của model; trình duyệt tự chạy công cụ (dữ liệu nằm ở máy cô) rồi gửi kết quả lên lượt sau.
// Các phần (parts) model trả về được gửi lại nguyên vẹn để giữ thoughtSignature của Gemini 3.

export interface ChatPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}
export interface ChatContent { role: 'user' | 'model'; parts: ChatPart[] }
export interface ChatResult { parts: ChatPart[]; model: string; finish?: string; tokensIn: number; tokensOut: number }

type GoiTra = { candidates?: { content?: { parts?: ChatPart[] }; finishReason?: string }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }; error?: { message?: string } };

/** ghép các mẩu stream: chữ thường liền nhau gộp một phần; phần có thoughtSignature giữ riêng, nguyên vẹn */
export function ghepParts(ds: ChatPart[]): ChatPart[] {
  const out: ChatPart[] = [];
  for (const p of ds) {
    if (p.thought && !p.thoughtSignature) continue;
    const cuoi = out[out.length - 1];
    const thuong = (x?: ChatPart) => !!x && typeof x.text === 'string' && !x.thoughtSignature && !x.functionCall && !x.thought;
    if (thuong(p) && thuong(cuoi)) cuoi.text += p.text!;
    else if (p.text || p.functionCall || p.thoughtSignature) out.push({ ...p });
  }
  return out;
}

export async function callGeminiChat(req: {
  system: string;
  contents: ChatContent[];
  functions: Record<string, unknown>[];
  timeoutMs?: number;
  /** có onText thì gọi kiểu stream, chữ ra tới đâu báo tới đó */
  onText?: (chu: string) => void;
  signal?: AbortSignal;
  /** chờ bao lâu chưa có chữ thì gọi thêm mô hình dự phòng */
  treMs?: number;
}): Promise<ChatResult> {
  const key = keyOf();
  if (!key) throw new ApiError(503, 'Máy chủ chưa có key Gemini (GEMINI_API_KEY).');
  const list = models();
  // đang tạm dùng mô hình dự phòng thì sau 10 phút thử lại mô hình chính
  if (preferred && Date.now() - doiLuc > 600_000) preferred = 0;
  const thuTu = list.map((_, k) => (preferred + k) % list.length);
  const ctrls: AbortController[] = [];
  const huyHet = () => ctrls.forEach(c => c.abort());
  req.signal?.addEventListener('abort', huyHet);
  let thang = -1; // lượt gọi có chữ đầu tiên: các lượt khác dừng, không đổi mô hình giữa chừng

  /** gọi một mô hình; ném lỗi có dừng=true nếu đổi mô hình cũng vô ích */
  const goi = async (luot: number): Promise<ChatResult> => {
    const model = list[thuTu[luot]];
    const ctrl = new AbortController();
    ctrls[luot] = ctrl;
    const han = req.timeoutMs ?? 90_000;
    let timer = setTimeout(() => ctrl.abort(), han);
    const thinking = model.startsWith('gemini-2.5') ? { thinkingBudget: 1024 } : { thinkingLevel: 'low' };
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:${req.onText ? 'streamGenerateContent?alt=sse' : 'generateContent'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: req.contents,
          tools: [{ functionDeclarations: req.functions }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 16_384, thinkingConfig: { ...thinking, includeThoughts: true } },
        }),
        signal: ctrl.signal,
      });
      const parts: ChatPart[] = [];
      let finish: string | undefined, u: NonNullable<GoiTra['usageMetadata']> = {}, loi = '', co = false;
      const nhan = (d: GoiTra | null) => {
        if (!d) return;
        if (d.error?.message) loi = d.error.message;
        if (d.usageMetadata) u = d.usageMetadata;
        const c = d.candidates?.[0];
        if (!c) return;
        co = true;
        if (c.finishReason) finish = c.finishReason;
        for (const p of c.content?.parts ?? []) {
          if (thang < 0 && (p.text || p.functionCall)) { thang = luot; ctrls.forEach((x, i) => { if (i !== luot) x.abort(); }); }
          if (p.thought) continue; // phần nghĩ chỉ để biết mô hình đang làm, không giữ
          parts.push(p);
          if (p.text && req.onText && thang === luot) req.onText(p.text);
        }
      };
      if (res.ok && req.onText && res.body) {
        const dec = new TextDecoder(), rd = res.body.getReader();
        let buf = '';
        for (;;) {
          const { done, value } = await rd.read();
          clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), han);
          buf += dec.decode(value, { stream: !done });
          const ls = buf.split(/\r?\n/);
          buf = done ? '' : ls.pop() ?? '';
          for (const l of ls) if (l.startsWith('data:')) { try { nhan(JSON.parse(l.slice(5)) as GoiTra); } catch { /* mẩu lạ */ } }
          if (done) break;
        }
      } else nhan((await res.json().catch(() => null)) as GoiTra | null);
      if (res.ok && co && !loi) {
        if (preferred !== thuTu[luot]) { preferred = thuTu[luot]; doiLuc = Date.now(); }
        return { parts: ghepParts(parts), model, finish, tokensIn: u.promptTokenCount ?? 0, tokensOut: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) };
      }
      throw Object.assign(new Error(loi || `Gemini lỗi ${res.status}.`), { dung: ![200, 400, 404, 429, 500, 502, 503, 504].includes(res.status) });
    } catch (e) {
      if ('dung' in (e as object)) throw e;
      const code = (e as { cause?: { code?: string } }).cause?.code;
      throw new Error(`Không gọi được Gemini (${(e as Error).name}${code ? ` ${code}` : ''}).`);
    } finally { clearTimeout(timer); }
  };

  try {
    return await new Promise<ChatResult>((ok, hong) => {
      let ke = 0, dang = 0, xong = false, hen: ReturnType<typeof setTimeout> | undefined;
      const chay = () => {
        clearTimeout(hen);
        if (xong || ke >= list.length || req.signal?.aborted) return;
        const luot = ke++;
        dang++;
        goi(luot).then(r => { xong = true; clearTimeout(hen); ok(r); }, (e: Error & { dung?: boolean }) => {
          dang--;
          if (xong || (thang >= 0 && thang !== luot)) return; // lượt thua cuộc bị dừng: không phải lỗi
          if (req.signal?.aborted) { xong = true; clearTimeout(hen); hong(new ApiError(499, 'Đã dừng.')); return; }
          if (e.dung || thang === luot || (!dang && ke >= list.length)) { xong = true; clearTimeout(hen); huyHet(); hong(loiChoCo(e.message)); return; }
          chay();
        });
        // mô hình này lâu quá chưa ra chữ: gọi thêm mô hình sau, ai có trước thì dùng
        hen = setTimeout(() => { if (thang < 0) chay(); }, req.treMs ?? 8_000);
      };
      chay();
      if (req.signal?.aborted) hong(new ApiError(499, 'Đã dừng.'));
    });
  } finally { req.signal?.removeEventListener('abort', huyHet); }
}
