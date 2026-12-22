/**
 * POST /api/chat — một lượt của trợ lý chat.
 *   { passcode, contents, ngu_canh? } → { parts, model, used, limit }   (parts có thể là chữ hoặc lệnh gọi công cụ)
 *   { …, stream: true }               → NDJSON: { d: "chữ" }… rồi { xong: { parts, … } } hoặc { loi }
 *   { passcode, task: 'soan-bai', user } → { text, model, used, limit } (máy soạn nhờ AI soạn một hoạt động, trả JSON)
 * GET /api/chat → { ready, passcode, used, limit }
 * Công cụ chạy ở trình duyệt (tài liệu của cô nằm ở máy cô); máy chủ chỉ giữ key Gemini và đếm lượt.
 */
import { ApiError, callGemini, callGeminiChat, ChatContent, geminiReady } from './_lib/gemini.js';
import { AGENT_FUNCTIONS, AGENT_SYSTEM } from '../src/agent/spec.js';
import { COMPOSE_SCHEMA, COMPOSE_SYSTEM } from '../src/compose/ai-prompt.js';

const day = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // giờ Việt Nam
const counter = { day: day(), used: 0 };
const limit = () => +(process.env.CHAT_DAILY_LIMIT ?? 300);

let origin = '';
function cors(): Record<string, string> {
  const allowed = (process.env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const ok = !allowed.length ? '*' : allowed.includes(origin) ? origin : '';
  return ok ? { 'Access-Control-Allow-Origin': ok, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : {};
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors() } });

export async function OPTIONS(request: Request): Promise<Response> {
  origin = request.headers.get('origin') ?? '';
  return new Response(null, { status: 204, headers: cors() });
}

function validContents(c: unknown): c is ChatContent[] {
  return Array.isArray(c) && c.length > 0 && c.length <= 200 &&
    c.every(x => x && (x.role === 'user' || x.role === 'model') && Array.isArray(x.parts) && x.parts.length > 0);
}

export async function POST(request: Request): Promise<Response> {
  origin = request.headers.get('origin') ?? '';
  try {
    const raw = await request.text();
    if (raw.length > 900_000) return json(413, { error: 'Cuộc trò chuyện quá dài. Cô mở cuộc trò chuyện mới nhé.' });
    const body = JSON.parse(raw || 'null') as { passcode?: string; contents?: unknown; task?: string; user?: string; stream?: boolean; ngu_canh?: string } | null;
    if (!body) return json(400, { error: 'Thiếu nội dung.' });
    if (process.env.APP_PASSCODE && body.passcode !== process.env.APP_PASSCODE) return json(401, { error: 'Sai mã truy cập.' });
    if (!geminiReady()) return json(503, { error: 'Máy chủ chưa cài key Gemini.' });
    if (counter.day !== day()) { counter.day = day(); counter.used = 0; }
    if (counter.used >= limit()) return json(429, { error: `Hôm nay trợ lý đã dùng hết ${limit()} lượt. Mai cô dùng tiếp nhé.` });

    if (body.task === 'soan-bai') {
      if (typeof body.user !== 'string' || body.user.length > 20_000) return json(400, { error: 'Thiếu đầu vào soạn bài.' });
      counter.used++;
      const r = await callGemini({ system: COMPOSE_SYSTEM, user: body.user, schema: COMPOSE_SCHEMA });
      return json(200, { text: r.text, model: r.model, used: counter.used, limit: limit() });
    }

    if (!validContents(body.contents)) return json(400, { error: 'Nội dung trò chuyện không hợp lệ.' });
    counter.used++;
    const homNay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10).split('-').reverse().join('/');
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
          } catch (e) { ghi({ loi: (e as Error).message || 'Lỗi máy chủ.' }); }
          try { c.close(); } catch { /* đã đóng */ }
        },
        cancel() { ctrl.abort(); },
      });
      return new Response(st, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', ...cors() } });
    }
    const r = await callGeminiChat(req);
    return json(200, { parts: r.parts, model: r.model, finish: r.finish, used, limit: limit() });
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 500;
    return json(status, { error: (e as Error).message || 'Lỗi máy chủ.' });
  }
}

export async function GET(request: Request): Promise<Response> {
  origin = request.headers.get('origin') ?? '';
  if (counter.day !== day()) { counter.day = day(); counter.used = 0; }
  return json(200, { ready: geminiReady(), used: counter.used, limit: limit(), passcode: !!process.env.APP_PASSCODE });
}
