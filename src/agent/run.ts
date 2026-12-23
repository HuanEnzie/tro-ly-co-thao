/**
 * Vòng chạy của trợ lý: gửi hội thoại → model trả chữ hoặc lệnh gọi công cụ → trình duyệt chạy công cụ → gửi kết quả → lặp.
 * Phần model trả về được giữ nguyên (kể cả thoughtSignature) để gửi lại đúng như Gemini yêu cầu.
 */
import type { ChatContent, ChatPart } from '../kho/db';
import { goiChat, goiLai } from './api';
import { chayCongCu, nhanCongCu, ToolCtx } from './tools';

const MAX_VONG = 12;
/** cùng một công cụ, cùng tham số: sau từng này lần thì không chạy nữa */
const MAX_LAP = 2;

export interface RunHooks {
  /** hội thoại vừa đổi (thêm lượt model / kết quả công cụ) */
  onUpdate: (c: ChatContent[]) => void;
  onStatus: (s: string) => void;
  onQuota?: (used: number, limit: number) => void;
  /** chữ trợ lý đang viết (rỗng = hết) */
  onText?: (s: string) => void;
  /** cô bấm Dừng */
  signal?: AbortSignal;
  nguCanh?: string;
}

export async function chayTroLy(start: ChatContent[], ctx: Omit<ToolCtx, 'onStatus'>, h: RunHooks): Promise<ChatContent[]> {
  let contents = start;
  const dung = () => !!h.signal?.aborted;
  const daGoi = new Map<string, { lan: number; kq: Record<string, unknown> }>();
  let rong = 0;
  const hongLien = new Map<string, number>(); // số lần hỏng liền nhau của từng công cụ
  for (let vong = 0; vong < MAX_VONG; vong++) {
    if (dung()) break;
    h.onStatus(vong ? 'Đang xem kết quả…' : 'Đang nghĩ…');
    let viet = '';
    let r;
    try {
      r = await goiLai(
        () => goiChat(contents, ctx.passcode, { nguCanh: h.nguCanh, signal: h.signal, onText: s => { viet = s; h.onText?.(s); } }),
        h.signal, () => { viet = ''; h.onText?.(''); h.onStatus('Trợ lý đang bận, em thử lại…'); },
      );
    } catch (e) {
      if (!dung()) throw e;
      if (viet.trim()) { contents = [...contents, { role: 'model', parts: [{ text: viet }] }]; h.onUpdate(contents); }
      break;
    } finally { h.onText?.(''); }
    h.onQuota?.(r.used, r.limit);
    let parts = r.parts.filter(p => p.text || p.functionCall || p.thoughtSignature);
    // model trả rỗng sau khi đã nói xong ở lượt trước (thường sau mo_trang): kết thúc êm, không báo lỗi
    const daNoi = contents.slice(start.length).some(c => c.role === 'model' && c.parts.some(p => p.text?.trim()));
    if (!parts.some(p => p.text?.trim() || p.functionCall) && daNoi && r.finish !== 'MAX_TOKENS' && r.finish !== 'SAFETY') break;
    // thỉnh thoảng model trả rỗng hoặc gọi công cụ hỏng: hỏi lại một lần trước khi báo cô
    if (!parts.some(p => p.text?.trim() || p.functionCall) && r.finish !== 'MAX_TOKENS' && r.finish !== 'SAFETY' && !rong++) continue;
    if (!parts.some(p => p.text?.trim() || p.functionCall)) {
      const why = r.finish === 'MAX_TOKENS' ? 'câu trả lời quá dài' : r.finish === 'SAFETY' ? 'bị bộ lọc an toàn chặn' : 'không có nội dung';
      parts = [...parts, { text: `(Em chưa trả lời được: ${why}. Cô thử hỏi lại ngắn hơn nhé.)` }];
    }
    contents = [...contents, { role: 'model', parts }];
    h.onUpdate(contents);
    const calls = parts.filter(p => p.functionCall);
    if (!calls.length) break;
    const out: ChatPart[] = [];
    for (const c of calls) {
      const fc = c.functionCall as { name: string; args?: Record<string, unknown>; id?: string };
      h.onStatus(`${nhanCongCu(fc.name, fc.args)}…`);
      const khoa = `${fc.name} ${JSON.stringify(fc.args ?? {})}`, truoc = daGoi.get(khoa);
      let response: Record<string, unknown>;
      if (dung()) response = { loi: 'Cô đã bấm dừng.' };
      else if (truoc?.kq.file) response = { ...truoc.kq, ghi_chu: 'File này vừa làm xong ở bước trước, không làm lại. Trả lời cô luôn.' };
      else if (truoc && truoc.lan >= MAX_LAP) response = { loi: 'Bước này đã thử rồi, kết quả vẫn vậy. Đừng gọi lại y hệt: đổi cách khác hoặc nói cho cô biết đang vướng gì.' };
      else if ((hongLien.get(fc.name) ?? 0) >= 4) response = { loi: 'Cách này không được. Dừng lại, nói ngắn cho cô biết đang vướng gì và cần cô làm gì.' };
      else response = await chayCongCu(fc.name, fc.args ?? {}, { ...ctx, signal: h.signal, onStatus: h.onStatus });
      hongLien.set(fc.name, response.loi ? (hongLien.get(fc.name) ?? 0) + 1 : 0);
      daGoi.set(khoa, { lan: (truoc?.lan ?? 0) + 1, kq: response });
      out.push({ functionResponse: { name: fc.name, response, ...(fc.id ? { id: fc.id } : {}) } as ChatPart['functionResponse'] });
    }
    contents = [...contents, { role: 'user', parts: out }];
    h.onUpdate(contents);
  }
  // dừng giữa chừng (hết vòng / bấm Dừng) thì thêm câu báo để lượt sau hợp lệ
  if (contents[contents.length - 1]?.role === 'user') {
    contents = [...contents, { role: 'model', parts: [{ text: dung() ? 'Em đã dừng. Cô nhắn tiếp khi cần.' : 'Em làm tới đây. Cô xem kết quả bên trên, cần làm tiếp thì nhắn em.' }] }];
    h.onUpdate(contents);
  }
  return contents;
}
