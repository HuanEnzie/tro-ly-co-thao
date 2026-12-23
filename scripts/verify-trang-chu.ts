/** Trang chủ: lịch rút gọn phải khớp file Chuẩn cài sẵn; hôm nay, tuần kế, vòng năm học tính đúng ở các ngày mép. */
import { readFileSync } from 'node:fs';
import { homNay, TUAN, viTri, vongNam } from '../src/home/nam-hoc';
import { rutGon } from './nam-hoc-trang-chu';

let hong = 0;
const la = (ten: string, a: unknown, b: unknown) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) { hong++; console.log(`✘ ${ten}: ${x} ≠ ${y}`); } else console.log(`✔ ${ten}`); };
la('nam-hoc.json khớp khgd-nam.json (sai thì chạy scripts/nam-hoc-trang-chu.ts)', JSON.parse(readFileSync('src/home/nam-hoc.json', 'utf8')), rutGon());
const so = TUAN.flatMap(t => t.h).filter(Boolean).length, html = readFileSync('index.html', 'utf8');
la('173 ngày học, 35 tuần, ngày nào cũng có đề tài', [so, TUAN.length, TUAN.flatMap(t => t.h).filter(x => x && !x[2]).length], [173, 35, 0]);
la('chữ trên trang ghi đúng số tuần, số chủ đề', html.includes('35 tuần, 10 chủ đề'), true);
la('số chấm trên vòng = số ngày học', vongNam().tuan.reduce((n, t) => n + t.ngay.length, 0), so);
const d = (y: number, m: number, n: number) => new Date(y, m - 1, n, 21, 30);
const h = (x: Date, them = 0) => { const r = homNay(x, them); return [r.tuan, r.thu, r.ngay, r.laHomNay]; };
la('thứ Năm 24/12/2026', h(d(2026, 12, 24)), [16, 'Thứ Năm', '24/12', true]);
la('tuần kế của 24/12', h(d(2026, 12, 24), 1), [17, 'Thứ Hai', '28/12', false]);
la('Chủ nhật 27/12 thì sang tuần 17', h(d(2026, 12, 27)), [17, 'Thứ Hai', '28/12', false]);
la('thứ Năm nghỉ Tết 4/2/2027 thì không hiện ngày nghỉ', h(d(2027, 2, 4))[3], false);
la('trước khai giảng', h(d(2026, 8, 20)), [1, 'Thứ Hai', '7/9', false]);
la('sau khi bế giảng đứng ở tuần cuối', [viTri(d(2027, 7, 1)), homNay(d(2027, 7, 1), 1).tuan], [34, 35]);
process.exit(hong ? 1 : 0);
