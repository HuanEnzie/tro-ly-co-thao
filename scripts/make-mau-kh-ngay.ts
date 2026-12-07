/**
 * Tạo mẫu KH ngày dựng sẵn (public/mau/kh-ngay.docx) từ một KH ngày thật của cô:
 * giữ khuôn bảng / phông / lề, thay nội dung các ngày bằng khung của tổ (không AI), xoá tên người ký,
 * tên tác giả trong thuộc tính file, chú thích. Mẫu này đưa lên GitHub public nên KHÔNG được còn tên người.
 * Chạy: npx tsx scripts/make-mau-kh-ngay.ts "<KH ngày của cô.docx>" "<tên cần kiểm không còn>,..."
 */
import { readFileSync, writeFileSync } from 'node:fs';
import JSZip from 'jszip';
import bundled from '../src/data/chuong-trinh.json';
import type { Program } from '../src/engine/types';
import { compose } from '../src/compose/compose';
import { readDocx } from '../src/engine/docx';
import { els, mk, paraText, parseXml, serialize, esc, isEl, type XEl } from '../src/compose/xml';

const [src, cam = ''] = process.argv.slice(2);
const prog = bundled as Program;
const tuan = prog.weeks[prog.weeks.length - 1].tuan;
const r = await compose({ tuan, loai: 'kh-ngay', mau: readFileSync(src).buffer as ArrayBuffer, thamKhao: [] }, prog, {});

const zip = await JSZip.loadAsync(r.docx);
const { head, root } = parseXml(await zip.file('word/document.xml')!.async('string'));
const body = els(root, 'w:body')[0];
const setText = (p: XEl, s: string) => {
  const runs = els(p, 'w:r').filter(x => els(x).some(k => k.tag === 'w:t'));
  const first = runs[0] ?? mk('w:r');
  first.kids = first.kids.filter(k => !(isEl(k) && ['w:t', 'w:tab', 'w:br'].includes(k.tag)));
  first.kids.push(mk('w:t', [['xml:space', 'preserve']], [esc(s)]));
  p.kids = p.kids.filter(k => !(isEl(k) && k.tag === 'w:r' && runs.includes(k) && k !== first));
  if (!runs.length) p.kids.push(first);
};
// các đoạn sau bảng: giữ "Nhận xét…", dòng chấm; dòng ngày và tên người ký thì thay
const ps = els(body, 'w:p');
let sauKy = false;
for (const p of ps) {
  const t = paraText(p).trim();
  if (/^Võ Cường, ngày/i.test(t)) { setText(p, paraText(p).replace(/Võ Cường, ngày.*$/i, 'Võ Cường, ngày …… tháng …… năm ……')); continue; }
  if (/NGƯỜI THỰC HIỆN|TỔ TRƯỞNG/.test(t)) { sauKy = true; continue; }
  if (sauKy && t) { setText(p, paraText(p).replace(/\S.*\S|\S/, '[Cô điền: người thực hiện]                                                                        [Cô điền: tổ trưởng]')); sauKy = false; }
}
zip.file('word/document.xml', head + serialize(root));
// thuộc tính file, chú thích, danh sách người sửa
const core = zip.file('docProps/core.xml');
if (core) zip.file('docProps/core.xml', (await core.async('string')).replace(/<dc:creator>[^<]*<\/dc:creator>/, '<dc:creator></dc:creator>').replace(/<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/, '<cp:lastModifiedBy></cp:lastModifiedBy>'));
const app = zip.file('docProps/app.xml');
if (app) zip.file('docProps/app.xml', (await app.async('string')).replace(/<Company>[^<]*<\/Company>/, '<Company></Company>'));
for (const f of ['word/comments.xml', 'word/people.xml', 'word/commentsExtended.xml', 'word/commentsIds.xml']) zip.remove(f);
const out = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });

// kiểm: không còn tên nào trong danh sách cấm ở bất kỳ phần nào của file
const z2 = await JSZip.loadAsync(out);
const all = (await Promise.all(Object.values(z2.files).filter(f => !f.dir && /\.(xml|rels)$/.test(f.name)).map(f => f.async('string')))).join('\n');
const con = cam.split(',').map(s => s.trim()).filter(Boolean).filter(n => all.includes(n) || all.includes(n.split(' ').pop()!));
if (con.length) throw new Error(`Mẫu còn tên: ${con.join(', ')}`);
const d = await readDocx(out);
writeFileSync('public/mau/kh-ngay.docx', out);
console.log(`Đã ghi public/mau/kh-ngay.docx (${out.length} byte, ${d.tables[0].rows.length} hàng bảng), từ ${src}`);
