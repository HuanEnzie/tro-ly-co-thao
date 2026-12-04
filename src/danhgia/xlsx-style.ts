import type { Worksheet } from '../khgd/xlsx';

/** kiểu chữ, viền dùng chung cho các bảng đánh giá (theo mẫu “BẢNG TỔNG HỢP ĐÁNH GIÁ CUỐI CHỦ ĐỀ”) */
export const FONT = 'Times New Roman';
export const thin = { style: 'thin' as const };
export const BOX = { top: thin, left: thin, bottom: thin, right: thin };

export const col = (n: number) => {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};

interface Fmt { size?: number; bold?: boolean; italic?: boolean; h?: 'left' | 'center' | 'right'; v?: 'top' | 'middle' | 'bottom'; wrap?: boolean; rot?: number; box?: boolean }

export function put(ws: Worksheet, r: number, c: number, value: unknown, f: Fmt = {}) {
  const cell = ws.getCell(r, c);
  if (value !== undefined) cell.value = value as never;
  cell.font = { name: FONT, size: f.size ?? 11, bold: f.bold, italic: f.italic };
  cell.alignment = { horizontal: f.h, vertical: f.v ?? 'middle', wrapText: f.wrap, textRotation: f.rot };
  if (f.box) cell.border = BOX;
  return cell;
}

/** gộp ô và kẻ viền cho cả vùng (Excel chỉ giữ viền của từng ô con) */
export function merge(ws: Worksheet, r1: number, c1: number, r2: number, c2: number, box = false) {
  if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2);
  if (box) for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) ws.getCell(r, c).border = BOX;
}

export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
