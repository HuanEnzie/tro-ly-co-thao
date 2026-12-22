/** Soát một file Word theo đúng chương trình của TUẦN ghi trong file (không chỉ chương trình đang nạp). */
import { checkDoc } from '../engine/checker';
import { readDocx } from '../engine/docx';
import type { Program } from '../engine/types';

export async function soatFile(name: string, data: ArrayBuffer | Uint8Array, program: Program) {
  const doc = await readDocx(data);
  const r = checkDoc(name, doc, program);
  const tuan = r.parsed.tuan;
  if (!tuan || (r.parsed.kind !== 'kh-ngay' && r.parsed.kind !== 'kh-tuan') || program.weeks.some(w => w.tuan === tuan)) return r;
  try {
    const { chuongTrinhChoTuan } = await import('./engines/soan-chu-de');
    return checkDoc(name, doc, (await chuongTrinhChoTuan(tuan, program)).p);
  } catch { return r; } // không có file Chuẩn: giữ kết quả cũ (có dòng nhắc nạp chương trình)
}
