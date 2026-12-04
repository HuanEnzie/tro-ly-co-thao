/**
 * Kiểm bộ đọc file Chuẩn KHGD (src/khgd) và hai bảng đánh giá (src/danhgia).
 * Chạy: npx tsx scripts/verify-danhgia.ts
 * Cần tests/fixtures/khgd-chuan.xlsx (file Chuẩn của tổ, không đưa lên GitHub). Tên trẻ trong bài kiểm là tên giả.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseKhgd, chuDeHienTai } from '../src/khgd/parse';
import { excel, openXlsx, txt } from '../src/khgd/xlsx';
import { buildCuoiCd, tieuDeCuoiCd, thoiGianCd } from '../src/danhgia/cuoi-cd';
import { buildBoSung, chuaDat, readKetQua, thoiDiemMacDinh } from '../src/danhgia/bo-sung';
import { parseTre } from '../src/danhgia/tre';

let failed = 0;
const ok = (cond: unknown, msg: string) => { if (!cond) { failed++; console.log(`✘ ${msg}`); } else console.log(`✔ ${msg}`); };
const ab = (f: string) => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const FX = 'tests/fixtures/khgd-chuan.xlsx';
if (!existsSync(FX)) { console.log('Thiếu tests/fixtures/khgd-chuan.xlsx — bỏ qua verify-danhgia.'); process.exit(0); }
mkdirSync('tests/out', { recursive: true });

// ---- đọc file Chuẩn ----
const d = await parseKhgd(ab(FX), 'Chuẩn.xlsx');
ok(d.namHoc === '2026-2027', `năm học ${d.namHoc}`);
ok(d.chuDe.length === 10, `10 chủ đề (${d.chuDe.length})`);
ok(d.tuan.length === 35, `35 tuần (${d.tuan.length})`);
ok(Object.keys(d.nd).length === 100, `100 ND (${Object.keys(d.nd).length})`);
ok(d.chuDe.reduce((s, c) => s + c.nd.length, 0) === 100, 'tổng ND các chủ đề = 100');
const tv = d.chuDe.find(c => c.so === 6)!;
ok(tv.nd.join(',') === '11,14,23,24,25,26,57,83,89,97', `ND chủ đề Thực vật: ${tv.nd.join(',')}`);
ok(d.chuDe[0].nd.length === 9 && !d.chuDe[0].nd.includes(17), 'Trường MN 9 ND, không có ND17 (bản Chuẩn)');
ok(d.chuDe[7].ten === 'Nước & Hiện tượng tự nhiên' && d.chuDe[7].tenGon === 'HTTN', 'tên đầy đủ + tên gọn chủ đề 8');
ok(d.tuan[0].thu[2].startsWith('PTNT: LQVT: Đếm đến 6'), 'tuần 1 thứ 2 = Đếm đến 6 (bản Chuẩn)');
ok(d.nd[13].ten.startsWith('Nhận biết, phân loại') && d.nd[13].linhVuc === 'the-chat', 'ND13 lấy tên từ Thước đo vì Phiếu thiếu');
ok(d.nd[100].linhVuc === 'tham-my' && d.nd[47].linhVuc === 'ngon-ngu', 'lĩnh vực ND');
const lech = d.lech.map(l => l.chiTiet).join('\n');
for (const n of [13, 17, 31, 36, 39, 81]) ok(new RegExp(`ND${n}\\b`).test(lech), `báo lệch ND${n}`);
ok(d.lech.filter(l => l.muc === 'loi').length === 6, `đúng 6 lỗi lệch (${d.lech.filter(l => l.muc === 'loi').length})`);
ok(chuDeHienTai(d, new Date(2026, 11, 4)).so === 4, 'ngày 4/12/2026 → chủ đề 4 Nghề nghiệp');
ok(chuDeHienTai(d, new Date(2026, 11, 14)).so === 5, 'ngày 14/12/2026 → chủ đề 5 Động vật');
ok(JSON.stringify(d).length < 200_000, `dữ liệu gọn để lưu trong trình duyệt (${Math.round(JSON.stringify(d).length / 1024)} KB)`);

if (existsSync('tests/fixtures/khgd-cu.xlsx')) {
  const cu = await parseKhgd(ab('tests/fixtures/khgd-cu.xlsx'), 'cu.xlsx');
  ok(cu.chuDe[0].nd.includes(17), 'file KHGD cũ vẫn đọc được (Trường MN còn ND17)');
}
let sai = '';
try { await parseKhgd(ab('tests/fixtures/dg-thuc-vat-v3.xlsx'), 'x'); } catch (e) { sai = (e as Error).message; }
ok(/không phải file Chuẩn/.test(sai), 'chọn nhầm file → báo rõ');

// ---- bảng cuối chủ đề ----
const tre = parseTre(Array.from({ length: 30 }, (_, i) => `${i + 1}. Cháu Thử ${i + 1}`).join('\n'));
ok(tre.length === 30 && tre[0] === 'Cháu Thử 1', 'tách danh sách trẻ, bỏ số thứ tự');
const out = await buildCuoiCd(d, 6, tre);
writeFileSync('tests/out/dg-cuoi-cd-thuc-vat.xlsx', Buffer.from(out));
const wb = await openXlsx(out);
const ws = wb.worksheets[0];
ok(txt(ws.getCell('A2').value) === 'ĐÁNH GIÁ TRẺ CUỐI CHỦ ĐỀ 6: THỰC VẬT', 'tiêu đề giống bảng Thực vật cô đã dùng');
ok(txt(ws.getCell('A3').value) === 'Thực hiện 5 tuần: Từ tuần 19 đến tuần 23: Từ ngày 18 tháng 1 năm 2027 đến ngày 26 tháng 2 năm 2027', 'dòng thời gian giống bảng Thực vật');
ok(txt(ws.getCell('C6').value) === 'ND11' && txt(ws.getCell('L6').value) === 'ND97', 'cột ND11 → ND97');
ok(txt(ws.getCell('B37').value) === 'Cháu Thử 30' && txt(ws.getCell('A38').value) === 'Tổng số', '30 cháu, hàng Tổng số ở 38');
ok((ws.getCell('M8').value as { formula: string }).formula === 'COUNTIF(C8:L8,"x")', 'công thức Đạt');
ok((ws.getCell('C39').value as { formula: string }).formula === 'ROUND(C38/COUNTA($B$8:$B$37)*100,1)', 'công thức Tỉ lệ %');
ok(ws.getCell('C8').value == null, 'ô đánh giá để trống');
ok(ws.getCell('C7').alignment?.textRotation === 90 && ws.getCell('C7').font?.name === 'Times New Roman', 'câu ND xoay dọc, Times New Roman');
ok(txt(ws.getCell('B41').value).startsWith('Một số lưu ý') && txt(ws.getCell('K53').value) === 'PHÓ HIỆU TRƯỞNG', 'phần lưu ý và chữ ký đúng chỗ như bảng Thực vật');
ok(ws.pageSetup.orientation === 'landscape' && ws.pageSetup.paperSize === 9, 'A4 ngang');

if (existsSync('tests/fixtures/dg-thuc-vat-v3.xlsx')) {
  const v3 = (await openXlsx(ab('tests/fixtures/dg-thuc-vat-v3.xlsx'))).worksheets[0];
  let same = 0;
  for (let c = 3; c <= 12; c++) if (txt(v3.getCell(7, c).value) === txt(ws.getCell(7, c).value)) same++;
  ok(same === 10, `câu ND trùng khớp bảng Thực vật v3: ${same}/10`);
  ok(txt(v3.getCell('A2').value) === txt(ws.getCell('A2').value) && txt(v3.getCell('A3').value) === txt(ws.getCell('A3').value), 'tiêu đề, thời gian khớp v3');
}

// mọi chủ đề đều dựng được
for (const c of d.chuDe) {
  const b = await buildCuoiCd(d, c.so, tre);
  const w = (await openXlsx(b)).worksheets[0];
  ok(txt(w.getCell('A2').value) === tieuDeCuoiCd(c) && txt(w.getCell('A3').value) === thoiGianCd(c) && txt(w.getCell(6, 2 + c.nd.length).value) === `ND${c.nd[c.nd.length - 1]}`, `dựng được CĐ ${c.so} ${c.ten} (${c.nd.length} ND)`);
}

// ---- đánh x/0 rồi làm bảng bổ sung ----
const X = await excel();
const fill = new X.Workbook();
await fill.xlsx.load(out);
const fs0 = fill.worksheets[0];
for (let r = 8; r <= 37; r++) for (let c = 3; c <= 12; c++) fs0.getCell(r, c).value = 'x';
fs0.getCell('E9').value = 0;   // cháu 2 chưa đạt ND23
fs0.getCell('H9').value = 0;   // cháu 2 chưa đạt ND26
fs0.getCell('E20').value = 0;  // cháu 13 chưa đạt ND23
fs0.getCell('L30').value = '0'; // cháu 23 chưa đạt ND97 (gõ dạng chữ)
const filled = (await fill.xlsx.writeBuffer()) as ArrayBuffer;
const kq = await readKetQua(filled);
ok(kq.soCd === 6 && kq.tenCd === 'THỰC VẬT' && kq.tre.length === 30 && kq.nd.length === 10, 'đọc lại bảng đã đánh');
const cd = chuaDat(kq);
ok(cd.tre.map(t => t.ten).join('|') === 'Cháu Thử 2|Cháu Thử 13|Cháu Thử 23', 'tìm đúng 3 cháu chưa đạt');
ok(cd.nd.map(n => n.so).join(',') === '23,26,97', 'đúng 3 ND có cháu chưa đạt');
ok(thoiDiemMacDinh(kq) === 'Tháng 2,3', `thời điểm ĐG mặc định: ${thoiDiemMacDinh(kq)}`);
const bs = await buildBoSung(kq, { lop: 'LỚP 5- 6 TUỔI SỐ 1 - TRƯỜNG CHÍNH', thoiDiem: thoiDiemMacDinh(kq), nguoiThucHien: 'Người Thử', phoHieuTruong: 'Hiệu Phó Thử' });
writeFileSync('tests/out/dg-bo-sung-thuc-vat.xlsx', Buffer.from(bs));
const b0 = (await openXlsx(bs)).worksheets[0];
ok(txt(b0.getCell('A1').value) === 'ĐÁNH GIÁ BỔ SUNG TRẺ CHƯA ĐẠT CHỦ ĐỀ 6: THỰC VẬT - LỚP 5- 6 TUỔI SỐ 1 - TRƯỜNG CHÍNH', 'tiêu đề bổ sung');
ok(txt(b0.getCell('C5').value) === 'ND23' && txt(b0.getCell('E5').value) === 'ND97' && txt(b0.getCell('F4').value) === 'Thời điểm ĐG', 'cột ND chưa đạt + Thời điểm ĐG');
ok(txt(b0.getCell('B7').value) === 'Cháu Thử 2' && b0.getCell('C7').value === 0 && b0.getCell('D7').value === 0 && b0.getCell('E7').value == null, 'cháu 2: ô ND23, ND26 ghi sẵn 0');
ok(txt(b0.getCell('B9').value) === 'Cháu Thử 23' && b0.getCell('E9').value === 0, 'cháu 23: ND97 ghi sẵn 0');
ok(/COUNTIF\(C7:E7,"x"\)/.test((b0.getCell('G7').value as { formula: string }).formula), 'công thức Đạt bổ sung');
ok(txt(b0.getCell('B14').value) === 'NGƯỜI THỰC HIỆN' && txt(b0.getCell('B16').value) === 'Người Thử', 'chữ ký');

let khongCan = '';
try { await buildBoSung(await readKetQua(out), { lop: '', thoiDiem: '', nguoiThucHien: '', phoHieuTruong: '' }); } catch (e) { khongCan = (e as Error).message; }
ok(/Không có cháu nào chưa đạt/.test(khongCan), 'bảng chưa đánh (không có 0) → báo không cần bổ sung');

if (existsSync('tests/fixtures/dg-ban-than-xoay.xlsx')) {
  const xo = await readKetQua(ab('tests/fixtures/dg-ban-than-xoay.xlsx'));
  ok(xo.soCd === 2 && xo.tenCd === 'Bản thân', `bảng kiểu cũ (xoay ngang): ${xo.soCd} ${xo.tenCd}`);
  ok(xo.nd.map(n => n.so).join(',') === '1,2,12,41,48,53,66,67,73,74,91' && xo.tre.length === 30, 'bảng xoay: 11 ND, 30 cháu (2 khối)');
  ok(chuaDat(xo).nd.map(n => n.so).join(',') === '12' && chuaDat(xo).tre.length === 1, 'bảng xoay: 1 cháu chưa đạt ND12');
}
const { doiTenDu } = await import('../src/danhgia/bo-sung');
const dt = doiTenDu({ ...kq, tre: [{ ten: 'Minh Khôi', kq: {} }, { ten: 'Anh', kq: {} }] }, ['Phạm Minh Khôi', 'Đỗ Bảo Anh', 'Vũ Ngọc Anh']);
ok(dt.tre[0].ten === 'Phạm Minh Khôi' && dt.tre[1].ten === 'Anh', 'tên gọi → họ tên đủ khi khớp đúng một cháu');

if (failed) { console.log(`\n${failed} mục SAI`); process.exit(1); }
console.log('\nverify-danhgia: tất cả đạt');
