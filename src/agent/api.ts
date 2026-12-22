/** gọi máy chủ /api/chat (cùng máy chủ khi dev / Vercel; trên GitHub Pages dùng VITE_API_BASE) */
import type { ChatContent, ChatPart } from '../kho/db';

export const CHAT_URL = `${String(import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')}/api/chat`;

export interface ChatStatus { ready: boolean; passcode: boolean; used: number; limit: number }
export class SaiMa extends Error {}

async function gui(body: unknown, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(CHAT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error('Không kết nối được máy chủ trợ lý. Cô kiểm tra mạng rồi thử lại.');
  }
  if (res.ok) return res;
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 401) throw new SaiMa(String(data.error ?? 'Sai mã truy cập.'));
  throw new Error(String(data.error ?? `Máy chủ lỗi ${res.status}.`));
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

/** một lượt của model; máy chủ mới trả chữ chạy dần (NDJSON), máy chủ cũ trả JSON một lần */
export async function goiChat(contents: ChatContent[], passcode: string, o: GoiOpt = {}): Promise<TraLoi> {
  const res = await gui({ passcode, contents, stream: true, ngu_canh: o.nguCanh }, o.signal);
  if (!res.body || !/ndjson/.test(res.headers.get('content-type') ?? '')) {
    const d = (await res.json()) as Record<string, unknown>;
    return { parts: (d.parts as ChatPart[]) ?? [], used: d.used as number, limit: d.limit as number, finish: d.finish as string | undefined };
  }
  const rd = res.body.getReader(), dec = new TextDecoder();
  let buf = '', chu = '', xong: TraLoi | null = null;
  const dong = (l: string) => {
    if (!l.trim()) return;
    const x = JSON.parse(l) as { d?: string; xong?: TraLoi; loi?: string };
    if (x.loi) throw new Error(x.loi);
    if (x.d) { chu += x.d; o.onText?.(chu); }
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
    if (o.signal?.aborted || (e as Error).name !== 'TypeError') throw e;
    throw new Error('Mạng bị ngắt giữa chừng. Cô bấm Thử lại nhé.');
  }
  if (!xong) throw new Error('Trợ lý bị ngắt giữa chừng. Cô bấm Thử lại nhé.');
  return xong;
}

export async function goiSoanBai(user: string, passcode: string, signal?: AbortSignal): Promise<string> {
  const d = await post({ passcode, task: 'soan-bai', user }, signal);
  return String(d.text ?? '');
}
