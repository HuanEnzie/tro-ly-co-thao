/**
 * POST /api/review — gửi giáo án (đã chuyển thành chữ ở trình duyệt) cho Gemini soát nội dung.
 * Body: { system?: never, user: string, passcode?: string }  ->  { text, model, tokensIn, tokensOut, used, limit }
 * Mỗi lần gọi tốn 1 lượt của key miễn phí; máy chủ đếm lượt/ngày (best effort, trong bộ nhớ).
 * Lọc kết quả (guard) chạy ở trình duyệt vì trình duyệt có bản phân tích đầy đủ của file.
 */
import { callGemini, geminiReady } from './_lib/gemini.js';
import { ngayVN, traLoi } from './_lib/may-chu.js';
import { RESPONSE_SCHEMA, SYSTEM } from '../src/ai/system.js';

const counter = { day: ngayVN(), used: 0 };
const limit = () => +(process.env.AI_DAILY_LIMIT ?? 60);
export const OPTIONS = (request: Request): Response => traLoi(request).options();

export async function POST(request: Request): Promise<Response> {
  const { json, docThan, loi } = traLoi(request);
  try {
    const { body, tu } = await docThan<{ user?: string; passcode?: string }>(300_000, 'Giáo án quá dài để gửi một lần.');
    if (!body) return tu;
    if (!body.user || typeof body.user !== 'string') return json(400, { error: 'Thiếu nội dung giáo án.' });
    if (body.user.length > 200_000) return json(413, { error: 'Giáo án quá dài để gửi một lần.' });
    if (!geminiReady()) return json(503, { error: 'Máy chủ chưa cài key Gemini.' });
    if (counter.day !== ngayVN()) { counter.day = ngayVN(); counter.used = 0; }
    if (counter.used >= limit()) return json(429, { error: `Hôm nay đã dùng hết ${limit()} lượt soát bằng AI. Phần soát bằng luật vẫn dùng bình thường.` });
    counter.used++;
    const r = await callGemini({ system: SYSTEM, user: body.user, schema: RESPONSE_SCHEMA });
    return json(200, { ...r, used: counter.used, limit: limit() });
  } catch (e) {
    const { status, ...l } = loi(e);
    return json(status, l);
  }
}

export async function GET(request: Request): Promise<Response> {
  if (counter.day !== ngayVN()) { counter.day = ngayVN(); counter.used = 0; }
  return traLoi(request).json(200, { ready: geminiReady(), used: counter.used, limit: limit(), passcode: !!process.env.APP_PASSCODE });
}
