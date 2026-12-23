/** Phần dùng chung của các hàm /api: nguồn được gọi, đọc yêu cầu có giới hạn, kiểm mã truy cập, câu báo lỗi. */
import { createHash, timingSafeEqual } from 'node:crypto';
import { ApiError, type ChatContent } from './gemini.js';

/** ngày theo giờ Việt Nam, dạng 2026-12-24 */
export const ngayVN = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

const bam = (s: string) => createHash('sha256').update(s).digest();
const dungMa = (gui: unknown, ma: string) => typeof gui === 'string' && timingSafeEqual(bam(gui), bam(ma));

/** đếm lần nhập sai theo địa chỉ máy: quá SAI_TOI_DA lần trong 10 phút thì khoá tới hết 10 phút (chống dò mã) */
const SAI_TOI_DA = 10, KHOA_MS = 600_000;
const sai = new Map<string, { n: number; tu: number }>();
const mayGoi = (r: Request) => (r.headers.get('x-real-ip') ?? r.headers.get('x-forwarded-for')?.split(',')[0] ?? '').trim();

function kiemMa(r: Request, gui: unknown): ApiError | null {
  const ma = process.env.APP_PASSCODE;
  if (!ma) return null;
  const may = mayGoi(r), luc = Date.now();
  for (const [k, v] of sai) if (luc - v.tu > KHOA_MS) sai.delete(k);
  const s = sai.get(may);
  if (s && s.n >= SAI_TOI_DA) return new ApiError(429, 'Nhập sai mã nhiều lần quá. Cô đợi 10 phút rồi thử lại.');
  if (dungMa(gui, ma)) { sai.delete(may); return null; }
  if (gui) sai.set(may, { n: (s?.n ?? 0) + 1, tu: s?.tu ?? luc }); // chưa nhập mã thì không tính là nhập sai
  return new ApiError(401, 'Sai mã truy cập.');
}

export function traLoi(request: Request) {
  // trang chạy ở tên miền khác gọi sang: chỉ các nguồn trong ALLOWED_ORIGINS (bỏ trống = mọi nguồn, vẫn phải có mã)
  const origin = request.headers.get('origin') ?? '';
  const allowed = (process.env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const ok = !allowed.length ? '*' : allowed.includes(origin) ? origin : '';
  const headers: Record<string, string> = ok ? { 'Access-Control-Allow-Origin': ok, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : {};
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
  const loi = (e: unknown): { status: number; error: string; thu_lai?: boolean } => {
    if (e instanceof ApiError) return { status: e.status, error: e.message, ...(e.thuLai ? { thu_lai: true } : {}) };
    console.error('[api]', e); // lỗi lạ: không đưa chi tiết ra ngoài
    return { status: 500, error: 'Trợ lý gặp trục trặc. Cô đợi một chút rồi bấm Thử lại.' };
  };
  return {
    headers, json, loi,
    options: () => new Response(null, { status: 204, headers }),
    /** đọc JSON có giới hạn độ dài rồi kiểm mã truy cập; hỏng thì tu là câu trả lời sẵn */
    async docThan<T extends { passcode?: string }>(toiDa: number, cauDai: string): Promise<{ body: T; tu: null } | { body: null; tu: Response }> {
      const hong = (e: ApiError) => { const { status, ...l } = loi(e); return { body: null, tu: json(status, l) }; };
      if (+(request.headers.get('content-length') ?? 0) > toiDa * 4) return hong(new ApiError(413, cauDai)); // chữ có dấu dài tối đa 4 byte
      const raw = await request.text();
      if (raw.length > toiDa) return hong(new ApiError(413, cauDai));
      let body: T | null = null;
      try { body = JSON.parse(raw) as T; } catch { /* không phải JSON: báo ở dưới */ }
      if (!body || typeof body !== 'object') return hong(new ApiError(400, 'Thiếu nội dung.'));
      const m = kiemMa(request, body.passcode);
      return m ? hong(m) : { body, tu: null };
    },
  };
}

const laObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** chỉ nhận chữ, lệnh gọi công cụ và kết quả công cụ (không nhận ảnh, đường dẫn file… gửi lậu qua khoá AI) */
const PHAN = new Set(['text', 'thought', 'thoughtSignature', 'functionCall', 'functionResponse']);
export function validContents(c: unknown): c is ChatContent[] {
  return Array.isArray(c) && c.length > 0 && c.length <= 200 && c[0]?.role === 'user' &&
    c.every(x => laObj(x) && (x.role === 'user' || x.role === 'model') && Array.isArray(x.parts) && x.parts.length > 0 && x.parts.every(p =>
      laObj(p) && Object.keys(p).length > 0 && Object.keys(p).every(k => PHAN.has(k)) &&
      (p.text === undefined || typeof p.text === 'string') &&
      (p.functionCall === undefined || (laObj(p.functionCall) && typeof p.functionCall.name === 'string')) &&
      (p.functionResponse === undefined || (laObj(p.functionResponse) && typeof p.functionResponse.name === 'string' && laObj(p.functionResponse.response)))));
}
