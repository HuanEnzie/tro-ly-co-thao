/**
 * Kiểm lịch 35 tuần, ngày nghỉ lễ (src/engine/lich-hoc.ts) và các báo sai đã giảm của bộ soát.
 * Chạy: npx tsx scripts/verify-lich-hoc.ts
 */
import nam from '../src/data/khgd-nam.json';
import { fmtUtc, khoangTuan, leTrongTuan, ngayLe, thuHaiTuan } from '../src/engine/lich-hoc';
import { checkPrep } from '../src/engine/rules/prep';
import { checkProgramFile, compareName } from '../src/engine/rules/program';
import type { ParsedDoc, Program, Section } from '../src/engine/types';

let failed = 0;
const ok = (c: unknown, m: string) => { if (!c) { failed++; console.log(`✘ ${m}`); } else console.log(`✔ ${m}`); };

// 1. lịch 35 tuần khớp file Chuẩn
type Ng = { d: number; m: number; y: number };
const tuan = (nam as unknown as { ct: { tuan: { tuan: number; tu?: Ng }[] } }).ct.tuan;
const lech = tuan.filter(t => t.tu && fmtUtc(thuHaiTuan(t.tuan)!) !== fmtUtc(new Date(Date.UTC(t.tu.y, t.tu.m - 1, t.tu.d))));
ok(tuan.length === 35 && !lech.length, `35 tuần thực học khớp file Chuẩn${lech.length ? ': lệch tuần ' + lech.map(t => t.tuan).join(', ') : ''}`);
ok(thuHaiTuan(0) === null && thuHaiTuan(36) === null && thuHaiTuan(1.5) === null, 'ngoài tuần 1–35: không đoán ngày');

// 2. đọc “(từ … đến …)”
const k = (s: string, t: number) => { const x = khoangTuan(s, t); return x ? `${fmtUtc(x.tu)}-${fmtUtc(x.den)}${x.lech ? ' LECH' : ''}` : 'null'; };
ok(k('(từ  23/11 đến 27/11/ 2026)', 12) === '23/11/2026-27/11/2026', 'tuần thường');
ok(k('(từ 28/12 đến 01/01/2027)', 17) === '28/12/2026-01/01/2027', 'tuần vắt qua năm mới');
ok(k('(từ 01/02 đến 03/02/2027)', 21) === '01/02/2027-03/02/2027', 'tuần Tết chỉ học 3 ngày');
ok(k('(từ 18/11 đến 22/11/ 2026)', 19) === '18/01/2027-22/01/2027 LECH', 'gõ nhầm tháng: lấy theo kế hoạch năm, có báo');
ok(k('(từ  26/02 đến 11/02 2027)', 23) === '22/02/2027-26/02/2027 LECH', 'ngày đầu là thứ sáu, ngày cuối trước ngày đầu: có báo');
ok(k('', 5) === '05/10/2026-09/10/2026 LECH' && k('', 99) === 'null', 'chương trình để trống ngày');

// 3. ngày lễ trong các tuần học
const le = Array.from({ length: 35 }, (_, i) => i + 1).flatMap(t => { const h = thuHaiTuan(t)!; return leTrongTuan({ thuHai: h, tu: h, den: new Date(h.getTime() + 4 * 864e5) }).map(x => `${t}:${x.thu}`); });
ok(le.join() === '17:6,21:5,21:6,30:6,32:6,33:2', `các ngày trùng lễ: ${le.join()}`);
ok(ngayLe('16/04/2027').startsWith('Giỗ Tổ') && ngayLe('17/11/2026') === '' && ngayLe('abc') === '', 'tra ngày lễ');

// 4. soát chính file Chương trình
const w = (t: number, khoang: string, chieu3 = ''): Program['weeks'][number] => ({ tuan: t, nhanh: 'x', khoang, days: { 3: { sang: '', chieu: chieu3 } } });
const ct = checkProgramFile({ chuDe: '', weeks: [w(17, '(từ 28/12 đến 01/01/2027)', '- HĐLĐ: Xếp ghế'), w(19, '(từ 18/11 đến 22/11/ 2026)', '- HĐVS: Rửa tay')] });
ok(ct.map(i => i.rule).join() === 'ngay.nghi-le,quy-dinh.tuan-le-chan,chuong-trinh.ngay-sai', `chương trình: bắt ngày sai, ngày lễ, HĐLĐ ở tuần lẻ (${ct.map(i => i.rule).join()})`);

// 5. không báo nhầm cách viết khác của cùng một tên
const cung: [string, string][] = [['- Chơi, hoạt động ở các góc', '- Chơi ở các góc.'], ['Chơi, HĐ ở các góc', '- Chơi ở các góc.'], ['PTNN: LQCC: Làm quen chữ cái u, ư', 'PTNN: LQCC: Làm quen chữ u, ư'], ['Ôn bài hát “Cô giáo miền xuôi”', 'Củng cố kiến thức: Ôn hát: Cô giáo miền xuôi']];
for (const [a, b] of cung) ok(compareName(a, b).level === 'ok', `cùng một tên: “${a}” = “${b}”`);
ok(compareName('Dạy đồng dao “Tay đẹp”', 'Dạy trẻ đọc đồng dao “Tay đẹp”').level === 'xem', '“Dạy đồng dao” chỉ khác chữ mềm so với “Dạy trẻ đọc đồng dao”');
ok(compareName('Dạy trẻ đọc đồng dao “Tay đẹp”', 'Dạy trẻ đọc đồng dao “Kéo cưa”').level === 'nang', 'khác bài đồng dao vẫn là lỗi nặng');

// 6. chuẩn bị: nhạc và tên bài chép nhầm
const sec = (o: Partial<Section>): Section => ({ buoi: 'sáng', tenLines: [], ten: '', loai: '', md: [], cb: [], co: [], tre: [], ...o });
const doc = (s: Section): ParsedDoc => ({ kind: 'kh-ngay', title: [], tuan: 14, week: null, headers: [], allLines: [], footer: [], days: [{ thu: 'Thứ ba', thuSo: 3, ngay: null, sang: s, chieu: sec({ buoi: 'chiều' }), col0: [] }] });
const luat = (s: Section) => checkPrep(doc(s)).map(i => i.rule);
ok(!luat(sec({ ten: 'LQVT: So sánh', cb: ['- Dây'], co: ['- Cho trẻ phát âm: “Dây đỏ dài nhất”'] })).length, '“phát âm: “…”” không bị coi là bài hát');
ok(luat(sec({ ten: 'KPKH: Con gà', cb: ['- Tranh “gà”'], co: ['- Cho trẻ hát bài “Đàn gà con”', '- Trẻ hát “Con gà trống”'] })).join() === 'chuan-bi.nhac', 'nhiều bài hát thiếu nhạc gộp một dòng báo');
ok(luat(sec({ ten: 'PTNN: Văn học: Thơ: Vè nghề nghiệp', cb: ['- Thuộc bài thơ "Nghe lời cô giáo"'], co: ['- Cô đọc'] })).join() === 'noi-dung.chep-nham', 'bắt chuẩn bị còn tên bài thơ của giáo án cũ');
ok(!luat(sec({ ten: 'PTNN: Văn học: Thơ: Vè nghề nghiệp', cb: ['- Thuộc bài thơ “Vè nghề nghiệp”'], co: ['- Cô đọc'] })).length, 'đúng tên bài thơ thì không báo');

console.log(failed ? `\n${failed} kiểm tra chưa đạt.` : '\nTất cả kiểm tra đều đạt.');
process.exit(failed ? 1 : 0);
