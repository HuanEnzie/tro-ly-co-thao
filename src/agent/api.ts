/** gọi máy chủ /api/chat (cùng máy chủ khi dev / Vercel; trên GitHub Pages dùng VITE_API_BASE) */
import type { ChatContent, ChatPart } from '../kho/db';
import { load } from '../ui/storage';
import { cheSo, cheTen, doiChu } from './rieng-tu';

// viết đủ “import.meta.env.VITE_API_BASE” để lúc đóng gói thay được giá trị; chạy ngoài trình duyệt (bộ kiểm) thì không có env
export const CHAT_URL = `${String((typeof window === 'undefined' ? '' : import.meta.env.VITE_API_BASE) ?? '').replace(/\/$/, '')}/api/chat`;

export interface ChatStatus { ready: boolean; passcode: boolean; used: number; limit: number }
export class SaiMa extends Error {}
/** lỗi tạm thời (rớt mạng, máy AI bận): gọi lại là được */
export class LoiTam extends Error {}

/** chờ được, và dừng chờ ngay khi cô bấm Dừng */
const cho = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, hong) => {
  const t = setTimeout(() => { signal?.removeEventListener('abort', dung); ok(); }, ms);
  const dung = () => { clearTimeout(t); hong(new DOMException('Đã dừng.', 'AbortError')); };
  if (signal?.aborted) dung(); else signal?.addEventListener('abort', dung, { once: true });
});
export const CHO_LAI = { ms: [2_000, 6_000] };
/** gặp lỗi tạm thời thì tự gọi lại, tối đa CHO_LAI.ms.length lần */
export async function goiLai<T>(viec: () => Promise<T>, signal?: AbortSignal, onCho?: (e: LoiTam) => void): Promise<T> {
  for (let lan = 0; ; lan++) {
    try { return await viec(); } catch (e) {
      if (!(e instanceof LoiTam) || lan >= CHO_LAI.ms.length) throw e;
      onCho?.(e);
      await cho(CHO_LAI.ms[lan], signal);
    }
  }
}

async function gui(body: unknown, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(CHAT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new LoiTam('Không kết nối được trợ lý. Cô kiểm tra mạng rồi bấm Thử lại, việc đã làm vẫn còn.');
  }
  if (res.ok) return res;
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.status === 401) throw new SaiMa(String(data?.error ?? 'Sai mã truy cập.'));
  const cau = String(data?.error ?? (res.status === 413 ? 'Nội dung gửi đi dài quá. Cô mở cuộc trò chuyện mới nhé.' : 'Trợ lý đang bận. Cô đợi một chút rồi bấm Thử lại, việc đã làm vẫn còn.'));
  throw data?.thu_lai || (!data?.error && res.status >= 500) ? new LoiTam(cau) : new Error(cau);
}
const post = async (body: unknown, signal?: AbortSignal) => (await (await gui(body, signal)).json()) as Record<string, unknown>;

export async function trangThai(): Promise<ChatStatus | null> {
  try { const r = await fetch(CHAT_URL); return r.ok ? ((await r.json()) as ChatStatus) : null; } catch { return null; }
}

export interface TraLoi { parts: ChatPart[]; used: number; limit: number; finish?: string }
export interface GoiOpt {
  /** tuần đang học, file đang mở… (máy chủ thêm vào lời dặn) */
  nguCanh?: string;
  /** chữ đang chạy ra (cả đoạn tới lúc này) */
  onText?: (s: string) => void;
  signal?: AbortSignal;
}

const dsTre = () => load<string[]>('tlct.dsTre') ?? [];

const DAI_TOI_DA = 260_000, LUOT_TOI_DA = 150;
/**
 * Hội thoại dài: bản GỬI ĐI được rút gọn (bản lưu của cô giữ nguyên). Bỏ chữ của các file đã đọc từ lâu trước,
 * vẫn dài thì bỏ các lượt cũ nhất; luôn bắt đầu bằng câu của cô để lệnh gọi và kết quả đi đủ đôi.
 */
export function gonHoiThoai(c: ChatContent[], max = DAI_TOI_DA): ChatContent[] {
  const dai = (x: ChatContent[]) => JSON.stringify(x).length;
  if (dai(c) <= max && c.length <= LUOT_TOI_DA) return c;
  const gon = c.map((x, i) => (i >= c.length - 6 ? x : { ...x, parts: x.parts.map(p => {
    if (!p.functionResponse || JSON.stringify(p.functionResponse.response).length < 1500) return p;
    const { ten, file, tuan } = p.functionResponse.response;
    return { ...p, functionResponse: { ...p.functionResponse, response: { ...(ten ? { ten } : {}), ...(file ? { file } : {}), ...(tuan ? { tuan } : {}), ghi_chu: 'Kết quả cũ đã rút gọn, cần thì gọi lại công cụ.' } } };
  }) }));
  const dauLuot = gon.map((x, i) => (x.role === 'user' && x.parts.some(p => p.text) ? i : -1)).filter(i => i >= 0);
  let tu = 0;
  for (const i of dauLuot) { tu = i; if (dai(gon.slice(i)) <= max && gon.length - i <= LUOT_TOI_DA) break; }
  return gon.slice(tu);
}

/** một lượt của model; máy chủ mới trả chữ chạy dần (NDJSON), máy chủ cũ trả JSON một lần */
export async function goiChat(contents: ChatContent[], passcode: string, o: GoiOpt = {}): Promise<TraLoi> {
  const ten = cheTen(dsTre());
  const che = (s: string) => cheSo(ten.che(s));
  const di = gonHoiThoai(contents).map(c => ({ ...c, parts: c.parts.map(p => ({
    ...p,
    ...(p.text ? { text: che(p.text) } : {}),
    ...(p.functionCall ? { functionCall: { ...p.functionCall, args: doiChu(p.functionCall.args, che) } } : {}),
    ...(p.functionResponse ? { functionResponse: { ...p.functionResponse, response: doiChu(p.functionResponse.response, che) } } : {}),
  })) }));
  const nhan = (r: TraLoi): TraLoi => ({ ...r, parts: (r.parts ?? []).map(p => ({ ...p, ...(p.text ? { text: ten.mo(p.text) } : {}), ...(p.functionCall ? { functionCall: { ...p.functionCall, args: doiChu(p.functionCall.args, ten.mo) } } : {}) })) });
  const res = await gui({ passcode, contents: di, stream: true, ngu_canh: o.nguCanh && che(o.nguCanh) }, o.signal);
  if (!res.body || !/ndjson/.test(res.headers.get('content-type') ?? '')) {
    const d = (await res.json()) as Record<string, unknown>;
    return nhan({ parts: d.parts as ChatPart[], used: d.used as number, limit: d.limit as number, finish: d.finish as string | undefined });
  }
  const rd = res.body.getReader(), dec = new TextDecoder();
  let buf = '', chu = '', xong: TraLoi | null = null;
  const dong = (l: string) => {
    if (!l.trim()) return;
    const x = JSON.parse(l) as { d?: string; xong?: TraLoi; loi?: string; thu_lai?: boolean };
    if (x.loi) throw x.thu_lai ? new LoiTam(x.loi) : new Error(x.loi);
    if (x.d) { chu += x.d; o.onText?.(ten.mo(chu)); }
    if (x.xong) xong = x.xong;
  };
  try {
    for (;;) {
      const { done, value } = await rd.read();
      buf += dec.decode(value, { stream: !done });
      const ls = buf.split('\n');
      buf = ls.pop() ?? '';
      ls.forEach(dong);
      if (done) break;
    }
    dong(buf);
  } catch (e) {
    // TypeError: rớt mạng; SyntaxError: dòng cuối bị cắt cụt
    if (o.signal?.aborted || !['TypeError', 'SyntaxError'].includes((e as Error).name)) throw e;
    throw new LoiTam('Mạng bị ngắt giữa chừng. Cô bấm Thử lại nhé, việc đã làm vẫn còn.');
  }
  if (!xong) throw new LoiTam('Trợ lý bị ngắt giữa chừng. Cô bấm Thử lại nhé, việc đã làm vẫn còn.');
  return nhan(xong);
}

export async function goiSoanBai(user: string, passcode: string, signal?: AbortSignal): Promise<string> {
  const d = await goiLai(() => post({ passcode, task: 'soan-bai', user: cheSo(user) }, signal), signal);
  return String(d.text ?? '');
}
