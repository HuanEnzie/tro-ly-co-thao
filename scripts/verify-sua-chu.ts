/** Kiểm sửa chữ trong file Word theo lời nhờ (src/editor/sua-chu.ts). Cần tests/fixtures/*.docx. Ghi file ra tests/out để mở bằng Word. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { listAllParagraphTexts, readDocumentXml } from '../src/editor/cell-edit';
import { suaChuDocx, suaChuXml } from '../src/editor/sua-chu';
import { trichChu } from '../src/kho/db';

let bad = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) bad++; };
/** thẻ đóng mở khớp nhau */
function canThe(xml: string): boolean {
  const st: string[] = [];
  for (const m of xml.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
    if (m[0].startsWith('<?') || m[3]) continue;
    if (!m[1]) st.push(m[2]); else if (st.pop() !== m[2]) return false;
  }
  return !st.length;
}
const p = (t: string, b = false) => `<w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r>${b ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const tc = (...x: string[]) => `<w:tc><w:tcPr/>${x.join('')}</w:tc>`;
const doc = (b: string) => `<w:document><w:body>${b}<w:sectPr/></w:body></w:document>`;
const txt = (x: string) => listAllParagraphTexts(x);

{ // mẫu nhỏ
  const x = doc(p('KẾ HOẠCH TUẦN 16') + `<w:tbl><w:tr>${tc(p('Thời gian'))}${tc(p('Hoạt động của cô'))}${tc(p('Hoạt động của trẻ'))}</w:tr><w:tr>${tc(p('Thứ ba'))}${tc(p('- Cô đọc “thơ” lần 1'), p('- Cô hỏi trẻ'), p('- Trò chơi 8 bạn'))}${tc(p('- Trẻ nghe'), p(''), p('- Trẻ chơi'))}</w:tr><w:tr>${tc(p('Thứ tư'))}${tc(p('- Cô hỏi trẻ'), p('- Trò chơi 18 bạn'))}${tc(p('- Trẻ trả lời'))}</w:tr></w:tbl>`);
  let r = suaChuXml(x, [{ tim: 'TUẦN 16', thay: 'TUẦN 17' }]);
  ok(r.kq[0].soCho === 1 && txt(r.xml)[0] === 'KẾ HOẠCH TUẦN 17', 'sửa đoạn ngoài bảng');
  r = suaChuXml(x, [{ tim: 'cô đọc "thơ" lần 1', thay: 'Cô đọc thơ 2 lần' }]);
  ok(r.kq[0].soCho === 1 && txt(r.xml).includes('- Cô đọc thơ 2 lần'), 'không phân biệt ngoặc kép, hoa thường');
  r = suaChuXml(x, [{ tim: 'Cô hỏi trẻ', thay: 'Cô đàm thoại' }]);
  ok(r.kq[0].soCho === 0 && /2 chỗ/.test(r.kq[0].loi ?? '') && r.xml === x, 'có 2 chỗ mà không nói rõ: không sửa, báo lại');
  r = suaChuXml(x, [{ tim: 'Cô hỏi trẻ', thay: 'Cô đàm thoại', o: 'Thứ tư' }]);
  ok(r.kq[0].soCho === 1 && txt(r.xml).filter(t => t === '- Cô hỏi trẻ').length === 1 && txt(r.xml).lastIndexOf('- Cô đàm thoại') > txt(r.xml).indexOf('Thứ tư'), 'nói rõ thứ tư: chỉ sửa thứ tư');
  r = suaChuXml(x, [{ tim: 'Cô hỏi trẻ', thay: 'Cô đàm thoại', tatCa: true }]);
  ok(r.kq[0].soCho === 2 && !txt(r.xml).includes('- Cô hỏi trẻ'), 'sửa tất cả các chỗ');
  r = suaChuXml(x, [{ tim: 'Trò chơi 8 bạn', thay: 'Trò chơi 9 bạn' }]);
  ok(r.kq[0].soCho === 1 && txt(r.xml).includes('- Trò chơi 18 bạn'), '"8 bạn" không ăn nhầm "18 bạn"');
  r = suaChuXml(x, [{ tim: '- Cô hỏi trẻ\n- Trò chơi 8 bạn', thay: '- Cô hỏi trẻ\n- Cô khen trẻ\n- Trò chơi 8 bạn' }], { highlight: true });
  ok(r.kq[0].soCho === 1 && txt(r.xml).join('|').includes('- Cô hỏi trẻ|- Cô khen trẻ|- Trò chơi 8 bạn') && canThe(r.xml) && (r.xml.match(/highlight/g) ?? []).length === 1, 'chèn một dòng vào giữa, chỉ dòng mới tô vàng');
  r = suaChuXml(x, [{ tim: '- Cô hỏi trẻ / - Trò chơi 8 bạn', thay: '- Cô hỏi trẻ / - Trò chơi mới' }]);
  ok(r.kq[0].soCho === 1 && txt(r.xml).includes('- Trò chơi mới') && !txt(r.xml).includes('- Trò chơi 8 bạn'), 'nhận " / " là dấu nối dòng');
  r = suaChuXml(x, [{ tim: '- Trẻ nghe\n- Trẻ chơi', thay: '- Trẻ nghe, đọc cùng cô\n- Trẻ chơi vui' }]);
  ok(txt(r.xml).join('|').includes('- Trẻ nghe, đọc cùng cô||- Trẻ chơi vui'), 'dòng trống xen giữa giữ nguyên chỗ');
  r = suaChuXml(x, [{ tim: '- Cô hỏi trẻ', thay: '', o: 'Thứ ba' }]);
  ok(txt(r.xml).length === txt(x).length - 1 && canThe(r.xml), 'xoá cả dòng thì bỏ đoạn');
  r = suaChuXml(x, [{ tim: '- Trẻ trả lời', thay: '' }]);
  ok(txt(r.xml).length === txt(x).length && canThe(r.xml), 'ô chỉ có 1 dòng: giữ đoạn trống');
  r = suaChuXml(x, [{ tim: 'Cô hỏi trẻ về con cá vàng', thay: 'x' }]);
  ok(r.kq[0].soCho === 0 && !!r.kq[0].loi && r.xml === x, 'không thấy thì không đụng file');
}
mkdirSync('tests/out', { recursive: true });
for (const f of ['kh-ngay-t12-chinh', 'kh-tuan-t19', 'kh-ngay-t14', 'chuong-trinh-nghe-nghiep']) { // file thật: lấy ngẫu nhiên các đoạn dài, sửa một từ, chỉ đoạn đó đổi
  const data = readFileSync(`tests/fixtures/${f}.docx`);
  const x = await readDocumentXml(data), T = txt(x);
  const duy = [...new Set(T.filter(t => t.trim().length > 25 && T.filter(u => u.includes(t.trim())).length === 1))];
  const lay = [0.1, 0.35, 0.6, 0.9].map(k => duy[Math.floor(k * (duy.length - 1))]);
  let dat = 0;
  for (const t of lay) {
    const r = suaChuXml(x, [{ tim: t.trim(), thay: `${t.trim()} (thử)` }], { highlight: true });
    const T2 = txt(r.xml);
    if (r.kq[0].soCho === 1 && T2.length === T.length && T2.filter((u, i) => u !== T[i]).length === 1 && canThe(r.xml)) dat++;
    else console.log('   hỏng:', t.slice(0, 80), r.kq[0]);
  }
  ok(dat === lay.length, `${f}: sửa ${dat}/${lay.length} đoạn thật, các đoạn khác y nguyên`);
  // trợ lý đọc chữ bằng trichChu rồi trích lại: phải tìm được đúng chỗ
  const { text } = await trichChu(`${f}.docx`, new Uint8Array(data).buffer as ArrayBuffer);
  const o = text.split('\n').filter(l => l.startsWith('| ')).flatMap(l => l.slice(2, -2).split(' | ')).filter(c => c.split(' / ').length >= 4);
  let d2 = 0, n2 = 0;
  for (const c of o.slice(0, 12)) { const l = c.split(' / '); n2++; const r = suaChuXml(x, [{ tim: l.slice(0, 3).join(' / '), thay: [...l.slice(0, 2), 'DÒNG THỬ'].join(' / ') }]); if (r.kq[0].soCho === 1 || /chỗ/.test(r.kq[0].loi ?? '')) d2++; else console.log('   không thấy:', l.slice(0, 3).join(' / ').slice(0, 160)); }
  ok(d2 === n2, `${f}: tìm lại được ${d2}/${n2} khối chữ do trợ lý đọc`);
  const rr = await suaChuDocx(data, [{ tim: lay[1].trim(), thay: `${lay[1].trim()}\n- Dòng thêm thử` }], { highlight: true });
  writeFileSync(`tests/out/sua-chu-${f}.docx`, Buffer.from(rr.data));
}
console.log(bad ? `\n${bad} chỗ hỏng` : '\nSửa chữ: đạt hết');
process.exit(bad ? 1 : 0);
