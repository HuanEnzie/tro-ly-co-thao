/**
 * Tạo mẫu KH tuần dựng sẵn (public/mau/kh-tuan.docx) từ một KH tuần thật của lớp:
 * giữ khuôn bảng / phông / lề, nội dung các ngày thay bằng khung của tổ, xoá tên giáo viên, tên người ký,
 * thuộc tính file, chú thích. Mẫu này đưa lên GitHub public nên KHÔNG được còn tên người.
 * Chạy: npx tsx scripts/make-mau-kh-tuan.ts "<KH tuần.docx>" "<tên cần kiểm không còn>,..."
 */
import { readFileSync, writeFileSync } from 'node:fs';
import JSZip from 'jszip';
import bundled from '../src/data/chuong-trinh.json';
import type { Program } from '../src/engine/types';
import { compose } from '../src/compose/compose';
import { readDocx } from '../src/engine/docx';
import { descendants, els, mk, paraText, parseXml, serialize, esc, isEl, type XEl } from '../src/compose/xml';

const [src, cam = ''] = process.argv.slice(2);
const prog = bundled as Program;
const tuan = prog.weeks[prog.weeks.length - 1].tuan;
const b = readFileSync(src);
const r = await compose({ tuan, loai: 'kh-tuan', mau: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, thamKhao: [] }, prog, {});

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
let sau = '';
for (const p of descendants(body, 'w:p')) {
  const t = paraText(p).trim();
  if (/^.{3,40}[–-]\s*Lớp\s*5/i.test(t)) { setText(p, t.replace(/^.*?(?=[–-]\s*Lớp)/i, '[Cô điền: họ tên giáo viên] ')); continue; }
  if (/Võ Cường, ngày/i.test(t)) { setText(p, t.replace(/Võ Cường, ngày.*$/i, 'Võ Cường, ngày …… tháng …… năm ……')); continue; }
  if (/^NGƯỜI THỰC HIỆN$/.test(t)) { sau = '[Cô điền: người thực hiện]'; continue; }
  if (/^PHÓ HIỆU TRƯỞNG$/.test(t)) { sau = '[Cô điền: phó hiệu trưởng]'; continue; }
  if (sau && t) { setText(p, sau); sau = ''; }
}
zip.file('word/document.xml', head + serialize(root));
const core = zip.file('docProps/core.xml');
if (core) zip.file('docProps/core.xml', (await core.async('string')).replace(/<dc:creator>[^<]*<\/dc:creator>/, '<dc:creator></dc:creator>').replace(/<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/, '<cp:lastModifiedBy></cp:lastModifiedBy>'));
const app = zip.file('docProps/app.xml');
if (app) zip.file('docProps/app.xml', (await app.async('string')).replace(/<Company>[^<]*<\/Company>/, '<Company></Company>'));
for (const f of ['word/comments.xml', 'word/people.xml', 'word/commentsExtended.xml', 'word/commentsIds.xml']) zip.remove(f);
const out = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });

const z2 = await JSZip.loadAsync(out);
const all = (await Promise.all(Object.values(z2.files).filter(f => !f.dir && /\.(xml|rels)$/.test(f.name)).map(f => f.async('string')))).join('\n');
const con = cam.split(',').map(s => s.trim()).filter(Boolean).filter(n => all.includes(n));
if (con.length) throw new Error(`Mẫu còn ${con.length} tên người`);
const d = await readDocx(out);
writeFileSync('public/mau/kh-tuan.docx', out);
console.log(`Đã ghi public/mau/kh-tuan.docx (${out.length} byte, ${d.tables[0].rows.length} hàng bảng)`);
