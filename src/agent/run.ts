/**
 * Vòng chạy của trợ lý: gửi hội thoại → model trả chữ hoặc lệnh gọi công cụ → trình duyệt chạy công cụ → gửi kết quả → lặp.
 * Phần model trả về được giữ nguyên (kể cả thoughtSignature) để gửi lại đúng như Gemini yêu cầu.
 */
import type { ChatContent, ChatPart } from '../kho/db';
import { goiChat } from './api';
import { chayCongCu, nhanCongCu, ToolCtx } from './tools';

const MAX_VONG = 12;

export interface RunHooks {
  /** hội thoại vừa đổi (thêm lượt model / kết quả công cụ) */
  onUpdate: (c: ChatContent[]) => void;
  onStatus: (s: string) => void;
  onQuota?: (used: number, limit: number) => void;
  /** trả true nếu cô bấm Dừng */
  stopped?: () => boolean;
}

export async function chayTroLy(start: ChatContent[], ctx: Omit<ToolCtx, 'onStatus'>, h: RunHooks): Promise<ChatContent[]> {
  let contents = start;
  for (let vong = 0; vong < MAX_VONG; vong++) {
    if (h.stopped?.()) break;
    h.onStatus(vong ? 'Đang xem kết quả…' : 'Đang nghĩ…');
    const r = await goiChat(contents, ctx.passcode);
    h.onQuota?.(r.used, r.limit);
    let parts = r.parts.filter(p => p.text || p.functionCall || p.thoughtSignature);
    // model trả rỗng sau khi đã nói xong ở lượt trước (thường sau mo_trang): kết thúc êm, không báo lỗi
    const daNoi = contents.slice(start.length).some(c => c.role === 'model' && c.parts.some(p => p.text?.trim()));
    if (!parts.some(p => p.text?.trim() || p.functionCall) && daNoi && r.finish !== 'MAX_TOKENS' && r.finish !== 'SAFETY') break;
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
      const response = h.stopped?.() ? { loi: 'Cô đã bấm dừng.' } : await chayCongCu(fc.name, fc.args ?? {}, { ...ctx, onStatus: h.onStatus });
      out.push({ functionResponse: { name: fc.name, response, ...(fc.id ? { id: fc.id } : {}) } as ChatPart['functionResponse'] });
    }
    contents = [...contents, { role: 'user', parts: out }];
    h.onUpdate(contents);
  }
  // nếu vòng cuối dừng ở kết quả công cụ (hết vòng / bấm dừng) thì thêm câu báo để lượt sau hợp lệ
  if (contents[contents.length - 1]?.role === 'user' && contents[contents.length - 1].parts.some(p => p.functionResponse)) {
    contents = [...contents, { role: 'model', parts: [{ text: 'Em dừng ở đây. Cô xem các bước bên trên, cần làm tiếp thì nhắn em.' }] }];
    h.onUpdate(contents);
  }
  return contents;
}
