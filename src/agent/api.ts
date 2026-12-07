/** gọi máy chủ /api/chat (cùng máy chủ khi dev / Vercel; trên GitHub Pages dùng VITE_API_BASE) */
import type { ChatContent, ChatPart } from '../kho/db';

export const CHAT_URL = `${String(import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')}/api/chat`;

export interface ChatStatus { ready: boolean; passcode: boolean; used: number; limit: number }
export class SaiMa extends Error {}

async function post(body: unknown): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(CHAT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('Không kết nối được máy chủ trợ lý. Cô kiểm tra mạng rồi thử lại.');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 401) throw new SaiMa(String(data.error ?? 'Sai mã truy cập.'));
  if (!res.ok) throw new Error(String(data.error ?? `Máy chủ lỗi ${res.status}.`));
  return data;
}

export async function trangThai(): Promise<ChatStatus | null> {
  try { const r = await fetch(CHAT_URL); return r.ok ? ((await r.json()) as ChatStatus) : null; } catch { return null; }
}

export async function goiChat(contents: ChatContent[], passcode: string): Promise<{ parts: ChatPart[]; used: number; limit: number; finish?: string }> {
  const d = await post({ passcode, contents });
  return { parts: (d.parts as ChatPart[]) ?? [], used: d.used as number, limit: d.limit as number, finish: d.finish as string | undefined };
}

export async function goiSoanBai(user: string, passcode: string): Promise<string> {
  const d = await post({ passcode, task: 'soan-bai', user });
  return String(d.text ?? '');
}
