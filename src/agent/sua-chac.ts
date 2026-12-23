/** Sửa chữ trong Word từng chỗ một rồi ĐỌC LẠI file: câu mới phải có đúng nguyên văn thì mới giao cho cô. */
import { suaChuDocx, type KetQuaSua, type SuaChu } from '../editor/sua-chu';
import { readDocx } from '../engine/docx';

const gon = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

/** các câu không có nguyên văn trong file (chữ bị đặt sai chỗ) */
export async function cauHong(data: ArrayBuffer | Uint8Array, cau: string[]): Promise<string[]> {
  const doc = await readDocx(data), chu: string[] = [];
  for (const b of doc.blocks) if (b.t === 'p') chu.push(b.text); else for (const r of b.tbl.rows) for (const c of r.cells) chu.push(...c.lines);
  const het = chu.map(gon).join('\n');
  return cau.filter(d => !het.includes(gon(d)));
}

async function suaMot(data: ArrayBuffer, s: SuaChu): Promise<{ data: ArrayBuffer; kq: KetQuaSua }> {
  let x = s;
  let r = await suaChuDocx(data, [x], { highlight: true });
  // "o" ghi sai tên chỗ nhưng chữ cần sửa chỉ có ở đúng một chỗ: sửa chỗ đó luôn
  if (!r.kq[0].soCho && x.o && r.kq[0].cho.length === 1) { x = { ...x, o: undefined, tatCa: false }; r = await suaChuDocx(data, [x], { highlight: true }); }
  if (!r.kq[0].soCho) return { data, kq: r.kq[0] };
  // tim ghi các dòng cách nhau bằng " / " thì thay cũng vậy
  const cau = x.thay.split(x.tim.includes(' / ') ? /\r?\n|\s+\/\s+/ : /\r?\n/).filter(d => d.trim());
  if (!(await cauHong(r.data, cau)).length) return { data: r.data, kq: r.kq[0] };
  // chữ chèn vào bị đặt sai chỗ: thay câu cũ bằng chữ đánh dấu, rồi thay chữ đánh dấu bằng câu mới
  const ma = cau.map((_, j) => `zqx${j}xqz`);
  const b1 = await suaChuDocx(data, [{ ...x, thay: ma.join('\n') }]);
  const b2 = await suaChuDocx(b1.data, cau.map((c, j) => ({ tim: ma[j], thay: c, tatCa: true })), { highlight: true });
  if ((await cauHong(b2.data, cau)).length) return { data, kq: { ...r.kq[0], soCho: 0, loi: 'Chưa sửa được đúng câu này, cần cô sửa tay.' } };
  return { data: b2.data, kq: r.kq[0] };
}

export async function suaChac(data: ArrayBuffer, sua: SuaChu[]): Promise<{ data: ArrayBuffer; kq: KetQuaSua[] }> {
  const kq: KetQuaSua[] = [];
  for (const s of sua) {
    // trợ lý đọc ô bảng thấy các dòng nối bằng " / " nên hay chép lại y vậy: đổi về xuống dòng
    const thay = s.tim.includes(' / ') ? s.thay : s.thay.replace(/\s+\/\s+(?=[-+*•]\s?\S|\d[.)]\s)/g, '\n');
    const r = await suaMot(data, { ...s, thay });
    data = r.data; kq.push(r.kq);
  }
  return { data, kq };
}
