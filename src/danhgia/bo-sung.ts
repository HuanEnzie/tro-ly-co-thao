import { cellTxt, excel, findSheet, openXlsx } from '../khgd/xlsx';
import { col, merge, put, safeName } from './xlsx-style';

export type Kq = 'x' | '0' | '';

export interface KetQuaCd {
  soCd: number;
  tenCd: string;
  thoiGian: string;
  /** tháng/năm kết thúc chủ đề, đọc từ dòng “Thực hiện …” */
  den: { m: number; y: number } | null;
  nd: { so: number; ten: string }[];
  tre: { ten: string; kq: Record<number, Kq> }[];
}

const kqOf = (s: string): Kq => {
  const t = s.trim().toLowerCase();
  if (t === 'x' || t === '×') return 'x';
  if (t === '0' || t === 'o') return '0';
  return '';
};

/** “Chủ đề "Bản thân"”, “"BẢN THÂN" - LỚP 5-6 TUỔI SỐ 1…” → tên chủ đề */
const cleanTen = (s: string) => s.split(/\s+-\s+LỚP\b/i)[0].replace(/^chủ đề\s*/i, '').replace(/["“”]/g, '').replace(/[.…]+$/, '').trim();

/** đọc bảng đánh giá cuối chủ đề cô đã đánh x/0 (file do trang này tạo, hoặc file cô làm theo cùng mẫu) */
export async function readKetQua(buf: ArrayBuffer): Promise<KetQuaCd> {
  const wb = await openXlsx(buf);
  const ws = findSheet(wb, 'cuối chủ đề') ?? wb.worksheets[0];
  if (!ws) throw new Error('File không có sheet nào.');
  let soCd = 0, tenCd = '', thoiGian = '', hdr = 0;
  const ndCols: { c: number; so: number }[] = [];
  for (let r = 1; r <= Math.min(ws.rowCount, 20); r++) {
    const a = cellTxt(ws, r, 1);
    const m = a.match(/CHỦ ĐỀ\s*(\d+)\s*:\s*(.+)$/i);
    if (m && !soCd) { soCd = +m[1]; tenCd = cleanTen(m[2]); }
    if (/^Thực hiện/i.test(a) && !thoiGian) thoiGian = a;
    if (hdr) continue;
    for (let c = 2; c <= ws.columnCount; c++) {
      const v = cellTxt(ws, r, c).match(/^ND\s*(\d+)$/i);
      if (v) ndCols.push({ c, so: +v[1] });
    }
    if (ndCols.length) hdr = r;
  }
  if (!tenCd || /^…*$/.test(tenCd)) throw new Error('Bảng chưa có tên chủ đề ở dòng tiêu đề.');
  const dm = thoiGian.match(/đến ngày\s*\d+\s*tháng\s*(\d+)\s*năm\s*(\d{4})/i);
  const den = dm ? { m: +dm[1], y: +dm[2] } : null;
  if (!hdr) {
    const xoay = readXoay(ws);
    if (!xoay) throw new Error('Không tìm thấy các cột hoặc hàng “ND…” trong bảng. Cô chọn đúng file bảng đánh giá cuối chủ đề nhé.');
    return { soCd, tenCd, thoiGian, den, ...xoay };
  }

  const nd = ndCols.map(x => ({ so: x.so, ten: cellTxt(ws, hdr + 1, x.c) }));
  const tre: KetQuaCd['tre'] = [];
  for (let r = hdr + 2; r <= ws.rowCount; r++) {
    const a = cellTxt(ws, r, 1);
    if (/^Tổng/i.test(a)) break;
    const ten = cellTxt(ws, r, 2);
    if (!/^\d+$/.test(a) || !ten) continue;
    const kq: Record<number, Kq> = {};
    for (const x of ndCols) kq[x.so] = kqOf(cellTxt(ws, r, x.c));
    tre.push({ ten, kq });
  }
  return { soCd, tenCd, thoiGian, den, nd, tre };
}

/**
 * Bảng kiểu cũ “xoay ngang”: hàng là ND (“ND 12: …” ở cột B), cột là trẻ (tên gọi ở một hàng phía trên).
 * Có thể chia nhiều khối (khối 1: cháu 1–20, khối 2: cháu 21–30).
 */
function readXoay(ws: Parameters<typeof cellTxt>[0]): Pick<KetQuaCd, 'nd' | 'tre'> | null {
  const isName = (s: string) => !!s && !/^\d+([.,]\d+)?$/.test(s) && !/^(x|0|ND\b|TS\b|Tỉ lệ|Tên trẻ)/i.test(s);
  const nd: KetQuaCd['nd'] = [];
  const tre = new Map<string, Record<number, Kq>>();
  for (let r = 1; r <= ws.rowCount; r++) {
    const m = cellTxt(ws, r, 2).match(/^ND\s*(\d+)\s*[:.]?\s*(.*)$/i);
    if (!m) continue;
    const so = +m[1];
    if (!nd.some(x => x.so === so)) nd.push({ so, ten: m[2].trim() });
    // hàng tên trẻ gần nhất phía trên
    let nameRow = 0;
    for (let k = r - 1; k >= Math.max(1, r - 15) && !nameRow; k--) {
      let n = 0;
      for (let c = 3; c <= ws.columnCount; c++) if (isName(cellTxt(ws, k, c))) n++;
      if (n >= 3) nameRow = k;
    }
    if (!nameRow) continue;
    for (let c = 3; c <= ws.columnCount; c++) {
      const ten = cellTxt(ws, nameRow, c);
      if (!isName(ten)) continue;
      const kq = tre.get(ten) ?? {};
      kq[so] = kqOf(cellTxt(ws, r, c));
      tre.set(ten, kq);
    }
  }
  if (!nd.length || !tre.size) return null;
  return { nd, tre: [...tre].map(([ten, kq]) => ({ ten, kq })) };
}

/** bảng kiểu cũ chỉ có tên gọi (“Minh Khôi”): đổi sang họ tên đủ theo danh sách lớp nếu khớp đúng một cháu */
export function doiTenDu(kq: KetQuaCd, ds: string[]): KetQuaCd {
  const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  return {
    ...kq,
    tre: kq.tre.map(t => {
      const k = norm(t.ten);
      const hit = ds.filter(n => norm(n) === k || norm(n).endsWith(' ' + k));
      return hit.length === 1 ? { ...t, ten: hit[0] } : t;
    }),
  };
}

/** trẻ có ít nhất một ô 0, và các ND có trẻ chưa đạt */
export function chuaDat(kq: KetQuaCd) {
  const tre = kq.tre.filter(t => Object.values(t.kq).includes('0'));
  const nd = kq.nd.filter(n => tre.some(t => t.kq[n.so] === '0'));
  const trong = kq.tre.filter(t => Object.values(t.kq).every(v => v === '')).length;
  return { tre, nd, trong };
}

export const thoiDiemMacDinh = (kq: KetQuaCd) => (kq.den ? `Tháng ${kq.den.m},${(kq.den.m % 12) + 1}` : '');
export const tenFileBoSung = (kq: KetQuaCd) => safeName(`ĐÁNH GIÁ BỔ SUNG - CĐ ${kq.tenCd.toLocaleUpperCase('vi')}.xlsx`);

export interface BoSungOpts {
  /** phần sau tên chủ đề trong tiêu đề, ví dụ “LỚP 5- 6 TUỔI SỐ 1 - TRƯỜNG CHÍNH” */
  lop: string;
  thoiDiem: string;
  nguoiThucHien: string;
  phoHieuTruong: string;
}

/**
 * Bảng đánh giá bổ sung trẻ chưa đạt, theo bảng cô đã nộp (chủ đề Bản thân):
 * chỉ các cháu có ND chưa đạt; ô ND chưa đạt ghi sẵn 0 để cô đánh lại (đạt thì sửa thành x).
 */
export async function buildBoSung(kq: KetQuaCd, o: BoSungOpts): Promise<ArrayBuffer> {
  const { tre, nd } = chuaDat(kq);
  if (!tre.length) throw new Error('Không có cháu nào chưa đạt (không có ô 0) nên không cần đánh giá bổ sung.');

  const X = await excel();
  const wb = new X.Workbook();
  const ws = wb.addWorksheet('ĐG bổ sung sau CĐ', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1,
      margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.3, footer: 0.3 } },
  });
  const n = nd.length;
  const C0 = 3, CL = C0 + n - 1, CT = CL + 1, CD = CL + 2, CC = CL + 3, CLD = CL + 4;
  ws.getColumn(1).width = 4;
  ws.getColumn(2).width = 22;
  for (let k = C0; k <= CL; k++) ws.getColumn(k).width = 14;
  ws.getColumn(CT).width = 15;
  ws.getColumn(CD).width = 8;
  ws.getColumn(CC).width = 9;
  ws.getColumn(CLD).width = 30;

  const tieuDe = `ĐÁNH GIÁ BỔ SUNG TRẺ CHƯA ĐẠT CHỦ ĐỀ ${kq.soCd}: ${kq.tenCd.toLocaleUpperCase('vi')}${o.lop.trim() ? ' - ' + o.lop.trim() : ''}`;
  put(ws, 1, 1, tieuDe, { size: 12, bold: true, h: 'center', wrap: true }); merge(ws, 1, 1, 1, CLD);
  put(ws, 2, 1, kq.thoiGian, { size: 12, bold: true, h: 'center', wrap: true }); merge(ws, 2, 1, 2, CLD);
  ws.getRow(1).height = 36;
  ws.getRow(2).height = 20;

  const hd = { bold: true, h: 'center' as const, wrap: true, box: true };
  put(ws, 4, 1, 'Stt', { ...hd, size: 10 }); merge(ws, 4, 1, 6, 1, true);
  put(ws, 4, 2, 'Tên trẻ', hd); merge(ws, 4, 2, 6, 2, true);
  put(ws, 4, C0, 'Nội dung', hd); merge(ws, 4, C0, 4, CL, true);
  put(ws, 4, CT, 'Thời điểm ĐG', hd); merge(ws, 4, CT, 6, CT, true);
  put(ws, 4, CD, 'Kết quả đánh giá', hd); merge(ws, 4, CD, 4, CC, true);
  put(ws, 5, CD, 'Đạt', hd); merge(ws, 5, CD, 6, CD, true);
  put(ws, 5, CC, 'Chưa đạt', hd); merge(ws, 5, CC, 6, CC, true);
  put(ws, 4, CLD, 'Lý do chưa đạt', hd); merge(ws, 4, CLD, 6, CLD, true);
  nd.forEach((x, i) => {
    put(ws, 5, C0 + i, `ND${x.so}`, { h: 'center', wrap: true, box: true });
    put(ws, 6, C0 + i, x.ten, { size: 10, h: 'center', wrap: true, rot: 90, box: true });
  });
  ws.getRow(4).height = 25.5;
  ws.getRow(5).height = 29.25;
  ws.getRow(6).height = 250;

  const L0 = col(C0), LL = col(CL);
  tre.forEach((t, i) => {
    const r = 7 + i;
    const rg = `${L0}${r}:${LL}${r}`;
    const tong = `(COUNTIF(${rg},"x")+COUNTIF(${rg},0))`;
    put(ws, r, 1, i + 1, { size: 10, h: 'center', wrap: true, box: true });
    put(ws, r, 2, t.ten, { h: 'left', box: true });
    nd.forEach((x, k) => put(ws, r, C0 + k, t.kq[x.so] === '0' ? 0 : undefined, { h: 'center', wrap: true, box: true }));
    put(ws, r, CT, o.thoiDiem, { h: 'center', wrap: true, box: true });
    put(ws, r, CD, { formula: `COUNTIF(${rg},"x")&"/"&${tong}` }, { h: 'center', wrap: true, box: true });
    put(ws, r, CC, { formula: `IF(COUNTIF(${rg},0)=0,0,COUNTIF(${rg},0)&"/"&${tong})` }, { h: 'center', wrap: true, box: true });
    put(ws, r, CLD, undefined, { wrap: true, box: true });
    ws.getRow(r).height = 19.5;
  });

  let r = 7 + tre.length + 1;
  put(ws, r, 1, 'Ghi chú: Ghi x (đạt) hoặc 0 (chưa đạt) vào ô nội dung đánh giá lại.', { size: 10, italic: true, h: 'left' }); merge(ws, r, 1, r, CLD);
  r += 2;
  const R1 = Math.max(C0, CT - 1); // cột bắt đầu khối chữ ký bên phải
  put(ws, r, R1, 'Võ Cường, ngày … tháng … năm ……', { italic: true, h: 'center' }); merge(ws, r, R1, r, CLD);
  r++;
  put(ws, r, 2, 'NGƯỜI THỰC HIỆN', { bold: true, h: 'center' }); merge(ws, r, 2, r, Math.max(2, R1 - 1));
  put(ws, r, R1, 'PHÓ HIỆU TRƯỞNG', { bold: true, h: 'center' }); merge(ws, r, R1, r, CLD);
  r += 2;
  put(ws, r, 2, o.nguoiThucHien, { bold: true, h: 'center' }); merge(ws, r, 2, r, Math.max(2, R1 - 1));
  put(ws, r, R1, o.phoHieuTruong, { bold: true, h: 'center' }); merge(ws, r, R1, r, CLD);

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
