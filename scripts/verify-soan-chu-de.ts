/**
 * Kiểm engine soạn Chương trình học + KHGD chủ đề và bộ đăng ký công cụ.
 * Cần tests/fixtures/khgd-chuan.xlsx (file Chuẩn, không đưa lên GitHub). Ghi file ra tests/out để mở bằng Word.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import JSZip from 'jszip';
import { AGENT_FUNCTIONS } from '../src/agent/spec';
import { readDocx } from '../src/engine/docx';
import { parseProgram } from '../src/engine/parse';
import { docChiTiet, mucTieuCuaChuDe } from '../src/khgd/chi-tiet';
import { parseKhgd } from '../src/khgd/parse';
import { tachDeTai } from '../src/soan/chung';
import { taoChuongTrinhHoc } from '../src/soan/chuong-trinh-hoc';
import { taoKhgdChuDe } from '../src/soan/khgd-chu-de';

let bad = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) bad++; };

const ten = AGENT_FUNCTIONS.map(f => f.name);
ok(new Set(ten).size === ten.length, `${ten.length} công cụ, không trùng tên`);
ok(AGENT_FUNCTIONS.every(f => f.description.length > 20), 'công cụ nào cũng có mô tả');

ok(tachDeTai('PTNN: VH: Thơ: Họ rau/ Cây dừa…').ten === 'Văn học', 'tách mã môn VH');
ok(tachDeTai('KPXH: Trường MN của bé').linhVuc === 'PTNT', 'thiếu lĩnh vực thì tự thêm PTNT');
ok(tachDeTai('PTTM: Âm nhạc: Dạy vận động: Em yêu cây xanh\n- Loại tiết: CCKT').deTai === 'Dạy vận động: Em yêu cây xanh', 'đọc ô chương trình đã soạn');

const FX = 'tests/fixtures/khgd-chuan.xlsx';
if (!existsSync(FX)) { console.log('Thiếu file Chuẩn — bỏ qua phần dựng file.'); process.exit(bad ? 1 : 0); }
const buf = readFileSync(FX).buffer as ArrayBuffer;
const d = await parseKhgd(buf, 'khgd-chuan.xlsx');
const ct = await docChiTiet(buf);
const c = d.chuDe.find(x => x.ten.includes('Thực vật'))!;
const tuan = Array.from({ length: c.tuanDen - c.tuanTu + 1 }, (_, i) => c.tuanTu + i);
const lich = tuan.map(t => ct.tuan.find(x => x.tuan === t)!);
ok(lich.every(Boolean) && lich[0].nhanh === 'Cây xanh và môi trường sống', 'đọc nhánh tuần 19');
ok(ct.tuan.find(t => t.tuan === 24)?.tu?.d === 1, 'tuần 24 gõ thiếu năm vẫn ra ngày 01/03');

const r = await taoChuongTrinhHoc({
  truong: 'TRƯỜNG MẦM NON VÕ CƯỜNG - TRƯỜNG CHÍNH', lop: 'LỚP 5-6 TUỔI SỐ 1', tenChuDe: 'Thế giới thực vật – Tết và mùa xuân', namHoc: '2026-2027',
  tuan: lich.map(l => ({ lich: l, hoc: d.tuan.find(t => t.tuan === l.tuan)! })),
  amNhac: { 19: 'Dạy vận động' }, sua: [{ tuan: 19, thu: 3, buoi: 'sang', noiDung: 'Truyện: Cây tre trăm đốt' }, { tuan: 19, thu: 3, buoi: 'chieu', noiDung: 'Rửa tay' }],
  coA: ['Cô Một', 'Cô Hai'], coB: ['Cô Hai', 'Cô Một'], ngayKy: lich[0].tu!, nguoiXayDung: 'Cô Một', hieuTruong: 'Người Ký',
});
mkdirSync('tests/out', { recursive: true });
writeFileSync('tests/out/ct-thuc-vat-may.docx', Buffer.from(r.docx));
const doc = await readDocx(r.docx);
ok(doc.page?.w === 16838, 'chương trình khổ ngang');
const p = parseProgram(doc);
ok(!!p && p.weeks.length === 5, `đọc lại được bằng bộ đọc chương trình (${p?.weeks.length} tuần)`);
const w19 = p?.weeks.find(w => w.tuan === 19);
ok(!!w19?.days[2]?.sang.includes('Bật chụm tách chân'), 'thứ 2 tuần 19: Thể dục bật chụm tách chân');
ok(!!w19?.days[3]?.sang.includes('Cây tre trăm đốt') && !w19.days[3].sang.includes('vú sữa'), 'ô cô đã chọn thay đúng');
ok(!!w19?.days[4]?.sang.includes('Dạy vận động'), 'âm nhạc ghi rõ Dạy vận động');
ok(!!w19?.days[3]?.chieu.includes('HĐVS: Rửa tay'), 'tuần 19 (lẻ) chiều thứ 3 là HĐVS');
ok(!!p?.weeks.find(w => w.tuan === 20)?.days[3]?.chieu.includes('HĐLĐ'), 'tuần 20 (chẵn) chiều thứ 3 là HĐLĐ');
ok(w19?.coA === 'Cô Một' && p?.weeks.find(w => w.tuan === 20)?.coA === 'Cô Hai', 'phân công cô A đổi lượt');
ok(r.canQuyet.some(x => x.includes('Tuần 21') && x.includes('3 ngày')), 'nhắc tuần 21 nghỉ Tết');
ok(r.canQuyet.some(x => x.includes('Tuần 20') && x.includes('Âm nhạc')), 'nhắc tuần chưa chọn Dạy hát / Dạy vận động');

const mt = mucTieuCuaChuDe(ct, c.so);
ok(mt.some(m => m.cau.startsWith('Kể lại truyện đã được nghe theo trình tự: Chú đỗ con')), 'ghép ý cha có dấu ":"');
ok(mt.some(m => m.cau === 'Trèo lên xuống 7 gióng thang'), 'ý cha không ":" thì để ý con riêng');
ok(!mt.some(m => m.nd.includes(49)), 'không lấy ND của ý cha thuộc chủ đề khác');
const k = await taoKhgdChuDe({
  so: c.so, tenChuDe: 'Thế giới thực vật – Tết và mùa xuân', soTuan: c.soTuan, tuanTu: c.tuanTu, tuanDen: c.tuanDen, tu: lich[0].tu!, den: lich[4].den!,
  mucTieu: mt, nhanh: lich.map(l => ({ ten: l.nhanh, soTuan: 1, noiDung: ['- Tên gọi, đặc điểm', '+ ý con'] })),
  gioHoc: p!.weeks.flatMap(w => [2, 3, 4, 5, 6].map(t => tachDeTai(w.days[t].sang))),
  hoatDongKhac: { 'the-chat': ['2. Hoạt động trò chuyện', '- Trò chuyện về cây xanh'] }, ngayKy: lich[0].tu!, nguoiThucHien: 'Cô Một', phoHieuTruong: 'Người Ký',
});
writeFileSync('tests/out/khgd-thuc-vat-may.docx', Buffer.from(k));
const kd = await readDocx(k);
const all = [...kd.paras, ...kd.tables.flatMap(t => t.rows.flatMap(r => r.cells.flatMap(c => c.lines)))].join('\n');
ok(kd.page?.w === 16838 && kd.tables.length === 3, 'KHGD khổ ngang, 3 bảng');
ok(/I\. MỤC TIÊU/.test(all) && /\(ND 11\)/.test(all), 'có mục tiêu kèm ND');
ok(all.includes('+ Dạy vận động: Em yêu cây xanh'), 'mạng hoạt động lấy đúng đề tài của chương trình');
ok(kd.tables[0].rows[0].cells.length === 5, 'mạng nội dung 5 nhánh');
for (const [ten, b, hang] of [['chương trình', r.docx, 2], ['KHGD', k, 2]] as const) {
  const x = await (await JSZip.loadAsync(b)).file('word/document.xml')!.async('string');
  ok((x.match(/<w:tblHeader\/>/g) ?? []).length === hang, `${ten}: tiêu đề bảng lặp lại ở mỗi trang`);
  const trong = (x.match(/<w:t [^>]*>[^<]*\[Cô điền[^<]*</g) ?? []).length, vang = (x.match(/<w:highlight w:val="yellow"\/><\/w:rPr><w:t [^>]*>\[Cô điền/g) ?? []).length;
  ok(trong > 0 && trong === vang, `${ten}: ${trong} chỗ “[Cô điền]” đều tô vàng`);
  ok(/w:line="20" w:lineRule="exact"\/><w:jc w:val="both"\/><w:rPr><w:sz w:val="2"\/><\/w:rPr><\/w:pPr><\/w:p><w:sectPr>/.test(x), `${ten}: không đẻ trang trắng ở cuối`);
}
process.exit(bad ? 1 : 0);
