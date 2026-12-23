/**
 * POST /api/chat — một lượt của trợ lý chat.
 *   { passcode, contents, ngu_canh? } → { parts, model, used, limit }   (parts có thể là chữ hoặc lệnh gọi công cụ)
 *   { …, stream: true }               → NDJSON: { d: "chữ" }… rồi { xong: { parts, … } } hoặc { loi }
 *   { passcode, task: 'soan-bai', user } → { text, model, used, limit } (máy soạn nhờ AI soạn một hoạt động, trả JSON)
 * GET /api/chat → { ready, passcode, used, limit }
 * Công cụ chạy ở trình duyệt (tài liệu của cô nằm ở máy cô); máy chủ chỉ giữ key Gemini và đếm lượt.
 */
import { callGemini, callGeminiChat, geminiReady } from './_lib/gemini.js';
import { ngayVN, traLoi, validContents } from './_lib/may-chu.js';
import { AGENT_FUNCTIONS, AGENT_SYSTEM } from '../src/agent/spec.js';
import { COMPOSE_SCHEMA, COMPOSE_SYSTEM } from '../src/compose/ai-prompt.js';

const counter = { day: ngayVN(), used: 0 };
const limit = () => +(process.env.CHAT_DAILY_LIMIT ?? 300);

export const OPTIONS = (request: Request): Response => traLoi(request).options();

export async function POST(request: Request): Promise<Response> {
  const { json, headers, docThan, loi } = traLoi(request);
  try {
    const { body, tu } = await docThan<{ passcode?: string; contents?: unknown; task?: string; user?: string; stream?: boolean; ngu_canh?: string }>(900_000, 'Cuộc trò chuyện quá dài. Cô mở cuộc trò chuyện mới nhé.');
    if (!body) return tu;
    if (!geminiReady()) return json(503, { error: 'Máy chủ chưa cài key Gemini.' });
    if (counter.day !== ngayVN()) { counter.day = ngayVN(); counter.used = 0; }
    if (counter.used >= limit()) return json(429, { error: `Hôm nay trợ lý đã dùng hết ${limit()} lượt. Mai cô dùng tiếp nhé.` });

    if (body.task === 'soan-bai') {
      if (typeof body.user !== 'string' || body.user.length > 20_000) return json(400, { error: 'Thiếu đầu vào soạn bài.' });
      counter.used++;
      const r = await callGemini({ system: COMPOSE_SYSTEM, user: body.user, schema: COMPOSE_SCHEMA });
      return json(200, { text: r.text, model: r.model, used: counter.used, limit: limit() });
    }

    if (!validContents(body.contents)) return json(400, { error: 'Nội dung trò chuyện không hợp lệ.' });
    counter.used++;
    const homNay = ngayVN().split('-').reverse().join('/');
    const nguCanh = typeof body.ngu_canh === 'string' ? body.ngu_canh.slice(0, 1500) : '';
    const req = {
      system: `${AGENT_SYSTEM}\n\nHôm nay là ${homNay}.${nguCanh ? `\n\nLúc này:\n${nguCanh}` : ''}`,
      contents: body.contents,
      functions: AGENT_FUNCTIONS as unknown as Record<string, unknown>[],
    };
    const used = counter.used;
    if (body.stream) {
      const ctrl = new AbortController();
      const enc = new TextEncoder();
      const st = new ReadableStream<Uint8Array>({
        async start(c) {
          const ghi = (x: unknown) => { try { c.enqueue(enc.encode(`${JSON.stringify(x)}\n`)); } catch { /* cô đã đóng trang */ } };
          try {
            const r = await callGeminiChat({ ...req, signal: ctrl.signal, onText: d => ghi({ d }) });
            ghi({ xong: { parts: r.parts, model: r.model, finish: r.finish, used, limit: limit() } });
          } catch (e) { const l = loi(e); ghi({ loi: l.error, ...(l.thu_lai ? { thu_lai: true } : {}) }); }
          try { c.close(); } catch { /* đã đóng */ }
        },
        cancel() { ctrl.abort(); },
      });
      return new Response(st, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', ...headers } });
    }
    const r = await callGeminiChat(req);
    return json(200, { parts: r.parts, model: r.model, finish: r.finish, used, limit: limit() });
  } catch (e) {
    const { status, ...l } = loi(e);
    return json(status, l);
  }
}

export async function GET(request: Request): Promise<Response> {
  if (counter.day !== ngayVN()) { counter.day = ngayVN(); counter.used = 0; }
  return traLoi(request).json(200, { ready: geminiReady(), used: counter.used, limit: limit(), passcode: !!process.env.APP_PASSCODE });
}
