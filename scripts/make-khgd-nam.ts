/**
 * Dựng src/data/khgd-nam.json từ file Chuẩn KHGD của tổ, để trợ lý có sẵn kế hoạch năm học trên mọi máy
 * (cô không cần nạp file mới làm được việc). Chỉ giữ lịch tuần, chủ đề, đề tài, ND, mục tiêu — không có tên người.
 *   npx tsx scripts/make-khgd-nam.ts "<file Chuẩn.xlsx>" ["Tên A,Tên B" — tên cần chắc chắn không có trong JSON]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseKhgd } from '../src/khgd/parse';
import { docChiTiet } from '../src/khgd/chi-tiet';

const [src, ten = ''] = process.argv.slice(2);
const b = readFileSync(src);
const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const d = await parseKhgd(ab, 'Chuẩn KHGD của tổ (cài sẵn)');
const ct = await docChiTiet(ab);
const out = { d: { ...d, docLuc: '' }, ct };
const s = JSON.stringify(out);
const lo = ten.split(',').map(x => x.trim()).filter(Boolean).filter(x => s.includes(x));
if (lo.length) { console.error('✘ JSON còn tên người:', lo.join(' | ')); process.exit(1); }
writeFileSync('src/data/khgd-nam.json', s);
console.log(`✔ ${d.chuDe.length} chủ đề, ${d.tuan.length} tuần, ${Object.keys(d.nd).length} ND, ${ct.dong.length} dòng mục tiêu, ${(s.length / 1024).toFixed(0)} KB`);
