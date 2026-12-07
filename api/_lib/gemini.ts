/**
 * Gọi Gemini qua REST (không cần SDK). Key chỉ đọc ở máy chủ, gửi trong header chứ không đặt vào URL.
 * Xoay model khi gặp 400 / 404 / 429 / 5xx (giống bộ trợ lý của dự án rubik):
 * danh sách lấy từ GEMINI_MODELS, model chạy tốt được ưu tiên ở lần gọi sau.
 */
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface GeminiResult { text: string; model: string; tokensIn: number; tokensOut: number; finish?: string }

const DEFAULT_MODELS = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];
const models = () => (process.env.GEMINI_MODELS ? process.env.GEMINI_MODELS.split(',').map(s => s.trim()).filter(Boolean) : DEFAULT_MODELS);
const keyOf = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY || '';
export const geminiReady = () => !!keyOf();

let preferred = 0;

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
  for (let k = 0; k < list.length; k++) {
    const i = (preferred + k) % list.length;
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
    const timer = setTimeout(() => ctrl.abort(), req.timeoutMs ?? 90_000);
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
      preferred = i;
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
  }
  throw new ApiError(502, /quota|exhausted|429/i.test(lastError) ? 'Gemini đang hết hạn mức (key miễn phí), thử lại sau.' : lastError);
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

export async function callGeminiChat(req: {
  system: string;
  contents: ChatContent[];
  functions: Record<string, unknown>[];
  timeoutMs?: number;
}): Promise<ChatResult> {
  const key = keyOf();
  if (!key) throw new ApiError(503, 'Máy chủ chưa có key Gemini (GEMINI_API_KEY).');
  const list = models();
  let lastError = 'Gemini không trả lời.';
  for (let k = 0; k < list.length; k++) {
    const i = (preferred + k) % list.length;
    const model = list[i];
    const thinking = model.startsWith('gemini-2.5') ? { thinkingBudget: 1024 } : { thinkingLevel: 'low' };
    const body = {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: req.contents,
      tools: [{ functionDeclarations: req.functions }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 8192, thinkingConfig: thinking },
    };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), req.timeoutMs ?? 90_000);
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
      candidates?: { content?: { parts?: ChatPart[] }; finishReason?: string }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
      error?: { message?: string };
    } | null;
    if (res.ok && data?.candidates?.length) {
      preferred = i;
      const c = data.candidates[0];
      const u = data.usageMetadata ?? {};
      return {
        parts: (c.content?.parts ?? []).filter(p => !p.thought || p.thoughtSignature),
        model,
        finish: c.finishReason,
        tokensIn: u.promptTokenCount ?? 0,
        tokensOut: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
      };
    }
    lastError = data?.error?.message ?? `Gemini lỗi ${res.status}.`;
    // lỗi do chính hội thoại (400) thì đổi model cũng không khỏi, trừ khi model không hỗ trợ
    if (![400, 404, 429, 500, 502, 503, 504].includes(res.status)) break;
  }
  throw new ApiError(502, /quota|exhausted|429/i.test(lastError) ? 'Gemini đang hết hạn mức (key miễn phí), thử lại sau.' : lastError);
}
