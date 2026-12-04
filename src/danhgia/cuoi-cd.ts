import { ChuDe, KhgdData } from '../khgd/types';
import { excel } from '../khgd/xlsx';
import { col, merge, put, safeName } from './xlsx-style';

export const tieuDeCuoiCd = (c: ChuDe) => `ĐÁNH GIÁ TRẺ CUỐI CHỦ ĐỀ ${c.so}: ${c.ten.toLocaleUpperCase('vi')}`;
export const thoiGianCd = (c: ChuDe) =>
  `Thực hiện ${c.soTuan} tuần: Từ tuần ${c.tuanTu} đến tuần ${c.tuanDen}: Từ ngày ${c.tu.d} tháng ${c.tu.m} năm ${c.tu.y} đến ngày ${c.den.d} tháng ${c.den.m} năm ${c.den.y}`;
export const tenFileCuoiCd = (c: ChuDe) => safeName(`BẢNG TỔNG HỢP ĐÁNH GIÁ CUỐI CHỦ ĐỀ - CĐ ${c.ten.toLocaleUpperCase('vi')}.xlsx`);

/** câu ND đưa vào bảng: chép nguyên văn sheet Phiếu (thiếu thì sheet Thước đo) */
export const cauNd = (d: KhgdData, n: number) => d.nd[n]?.ten ?? '';

/**
 * Bảng đánh giá cuối chủ đề, cùng cấu trúc bảng cô đã dùng (Nghề nghiệp, Thực vật):
 * hàng là trẻ, cột là ND, ô đánh giá để trống (x = đạt, 0 = chưa đạt), có công thức Đạt / Chưa đạt / Tổng số / Tỉ lệ %.
 */
export async function buildCuoiCd(d: KhgdData, soCd: number, tre: string[]): Promise<ArrayBuffer> {
  const c = d.chuDe.find(x => x.so === soCd);
  if (!c) throw new Error(`Không có chủ đề ${soCd} trong file Chuẩn.`);
  if (!c.nd.length) throw new Error(`Chủ đề ${c.ten} chưa có ND đánh giá ở sheet “TH ND vào các chủ đề”.`);
  if (!tre.length) throw new Error('Chưa có danh sách trẻ.');

  const X = await excel();
  const wb = new X.Workbook();
  const ws = wb.addWorksheet('ĐG cuối chủ đề', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.71, right: 0.28, top: 0.35, bottom: 0.35, header: 0.3, footer: 0.3 }, printTitlesRow: '5:7' },
  });

  const n = c.nd.length;
  const C0 = 3, CL = C0 + n - 1, CD = CL + 1, CC = CL + 2; // cột ND đầu, ND cuối, Đạt, Chưa đạt
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 24;
  for (let k = C0; k <= CL; k++) ws.getColumn(k).width = 12;
  ws.getColumn(CD).width = 9;
  ws.getColumn(CC).width = 9;

  put(ws, 2, 1, tieuDeCuoiCd(c), { size: 14, bold: true, h: 'center' }); merge(ws, 2, 1, 2, CC);
  put(ws, 3, 1, thoiGianCd(c), { size: 12, bold: true, h: 'center' }); merge(ws, 3, 1, 3, CC);
  ws.getRow(2).height = 18.75;
  ws.getRow(3).height = 15.75;

  // đầu bảng: 3 hàng 5–7
  put(ws, 5, 1, 'Stt', { size: 10, bold: true, h: 'center', box: true }); merge(ws, 5, 1, 7, 1, true);
  put(ws, 5, 2, 'Tên trẻ', { bold: true, h: 'center', box: true }); merge(ws, 5, 2, 7, 2, true);
  put(ws, 5, C0, 'Nội dung', { bold: true, h: 'center', box: true }); merge(ws, 5, C0, 5, CL, true);
  put(ws, 5, CD, 'Kết quả đánh giá', { bold: true, h: 'center', wrap: true, box: true }); merge(ws, 5, CD, 5, CC, true);
  c.nd.forEach((nd, i) => {
    put(ws, 6, C0 + i, `ND${nd}`, { h: 'center', box: true });
    put(ws, 7, C0 + i, cauNd(d, nd), { size: 10, h: 'center', wrap: true, rot: 90, box: true });
  });
  put(ws, 6, CD, 'Đạt', { bold: true, h: 'center', wrap: true, box: true }); merge(ws, 6, CD, 7, CD, true);
  put(ws, 6, CC, 'Chưa đạt', { bold: true, h: 'center', wrap: true, box: true }); merge(ws, 6, CC, 7, CC, true);
  ws.getRow(5).height = 27.75;
  ws.getRow(6).height = 48;
  ws.getRow(7).height = 330;

  // hàng trẻ
  const R0 = 8, RL = R0 + tre.length - 1;
  const L0 = col(C0), LL = col(CL);
  tre.forEach((ten, i) => {
    const r = R0 + i;
    put(ws, r, 1, i + 1, { size: 10, h: 'center', box: true });
    put(ws, r, 2, ten, { box: true });
    for (let k = C0; k <= CL; k++) put(ws, r, k, undefined, { h: 'center', box: true });
    put(ws, r, CD, { formula: `COUNTIF(${L0}${r}:${LL}${r},"x")` }, { h: 'center', box: true });
    put(ws, r, CC, { formula: `COUNTIF(${L0}${r}:${LL}${r},0)` }, { h: 'center', box: true });
    ws.getRow(r).height = 19.5;
  });

  // Tổng số, Tỉ lệ %
  const RT = RL + 1, RP = RL + 2;
  put(ws, RT, 1, 'Tổng số', { bold: true, h: 'center', box: true }); merge(ws, RT, 1, RT, 2, true);
  put(ws, RP, 1, 'Tỉ lệ %', { bold: true, h: 'center', box: true }); merge(ws, RP, 1, RP, 2, true);
  for (let k = C0; k <= CL; k++) {
    const L = col(k);
    put(ws, RT, k, { formula: `COUNTIF(${L}${R0}:${L}${RL},"x")` }, { h: 'center', box: true });
    put(ws, RP, k, { formula: `ROUND(${L}${RT}/COUNTA($B$${R0}:$B$${RL})*100,1)` }, { h: 'center', box: true });
  }
  for (const k of [CD, CC]) { put(ws, RT, k, undefined, { box: true }); put(ws, RP, k, undefined, { box: true }); }
  ws.getRow(RT).height = 19.5;
  ws.getRow(RP).height = 19.5;

  // phần dưới bảng, giữ đúng chữ của mẫu
  let r = RP + 2;
  put(ws, r, 2, 'Một số lưu ý cần bổ sung vào chủ đề sau:', { size: 12, bold: true });
  r += 7;
  put(ws, r, 2, 'Võ Cường, ngày… tháng… năm……', { italic: true });
  put(ws, ++r, 2, 'Nhận xét, đánh giá của ban giám hiệu:', { bold: true });
  for (const dots of ['……………………………………………………………………………………………………………………………………………………………………………………',
    '……………………………………………………………………………………………………………………………………………………………………………………..',
    '…………………………………………………………………………………………………………………………………………………………………………………….']) {
    put(ws, ++r, 2, dots); merge(ws, r, 2, r, CC);
  }
  r++;
  const sigC = Math.max(3, CC - 3);
  put(ws, r, sigC, 'PHÓ HIỆU TRƯỞNG', { bold: true, h: 'center' }); merge(ws, r, sigC, r, CC);

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
