import { cellTxt, openXlsx } from '../khgd/xlsx';

/**
 * Lấy tên trẻ từ file danh sách lớp (cột “Họ tên” / “Họ và tên” / “Tên trẻ”).
 * Chỉ đọc cột tên; các cột khác (ngày sinh, SĐT, CCCD…) không đọc, không lưu.
 */
export async function readDanhSach(buf: ArrayBuffer): Promise<string[]> {
  const wb = await openXlsx(buf);
  for (const ws of wb.worksheets) {
    for (let r = 1; r <= Math.min(ws.rowCount, 30); r++) {
      for (let c = 1; c <= Math.min(ws.columnCount, 10); c++) {
        if (!/^(họ (và )?tên|tên trẻ|họ tên trẻ)$/i.test(cellTxt(ws, r, c))) continue;
        const out: string[] = [];
        for (let rr = r + 1; rr <= ws.rowCount; rr++) {
          const t = cellTxt(ws, rr, c);
          if (!t) { if (out.length) break; continue; }
          if (/^\d+$/.test(t)) continue;
          out.push(t);
        }
        if (out.length) return out;
      }
    }
  }
  throw new Error('Không tìm thấy cột “Họ tên” trong file danh sách.');
}

export const parseTre = (s: string) => s.split(/\r?\n/).map(x => x.replace(/^\s*\d+[.)\s-]*\s*/, '').trim()).filter(Boolean);
