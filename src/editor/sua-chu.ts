/**
 * Sửa chữ trong file Word theo lời nhờ: "chỗ ghi A đổi thành B", giữ nguyên định dạng (dùng editParagraph).
 * Tìm được ở mọi đoạn (ngoài bảng và trong ô bảng), không phân biệt khoảng trắng, kiểu ngoặc kép, gạch ngang, dạng gõ dấu.
 * Không đoán: không thấy, hoặc thấy nhiều chỗ mà không nói rõ chỗ nào, thì báo lại chứ không sửa.
 * Thuần chuỗi, chạy được cả Node lẫn trình duyệt.
 */
import { editParagraph, findClose, listCells, newParagraph, paragraphText } from './cell-edit';

export interface SuaChu {
  /** chữ đang có trong file */
  tim: string;
  /** chữ thay vào; nhiều dòng = nhiều đoạn; rỗng = xoá */
  thay: string;
  /** chỉ sửa ở chỗ có tên này, vd "Thứ ba", "Hoạt động của cô" */
  o?: string;
  /** sửa hết mọi chỗ giống nhau */
  tatCa?: boolean;
}
export interface KetQuaSua { tim: string; soCho: number; cho: string[]; loi?: string; ganNhat?: string }

interface Doan { s: number; e: number; text: string; cell: number; idx: number; where: string }

const khongDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** chuẩn hoá để so khớp, kèm bảng vị trí về chữ gốc: map[i] = vị trí gốc của ký tự chuẩn hoá thứ i */
function chuan(s: string): { n: string; map: number[] } {
  let n = '';
  const map: number[] = [];
  const re = /\s+|[^\s\u0300-\u036f][\u0300-\u036f]*|[\u0300-\u036f]+/gu;
  for (const m of s.matchAll(re)) {
    let c = m[0];
    if (/^\s/.test(c)) c = ' ';
    else if (/[“”„]/.test(c)) c = '"';
    else if (/[‘’]/.test(c)) c = "'";
    else if (/[–—‑]/.test(c)) c = '-';
    else c = c.normalize('NFC');
    for (let k = 0; k < c.length; k++) map.push(m.index!);
    n += c;
  }
  map.push(s.length);
  return { n, map };
}
const cz = (s: string) => chuan(s).n.trim();

function docDoan(xml: string, coTen = true): Doan[] {
  const cells: { s: number; e: number }[] = [];
  const reC = /<w:tc(?=[\s>])[^>]*>/g;
  let m: RegExpExecArray | null;
  while ((m = reC.exec(xml))) { const c = findClose(xml, 'w:tc', reC.lastIndex); if (c) cells.push({ s: m.index, e: c.after }); }
  const where = new Map<number, string>();
  if (coTen) try { for (const c of listCells(xml)) for (const p of c.paras) where.set(p.docPara, p.where); } catch { /* file không có bảng chuẩn */ }
  const out: Doan[] = [];
  const re = /<w:p(?=[\s>/])[^>]*?(\/?)>/g;
  let idx = -1, het = -1;
  while ((m = re.exec(xml))) {
    idx++;
    if (m.index < het) continue; // đoạn trong hộp văn bản: không sửa
    let e = re.lastIndex;
    if (m[1] !== '/') { const c = findClose(xml, 'w:p', re.lastIndex); if (!c) continue; e = c.after; het = e; }
    let cell = -1; // ô trong cùng chứa đoạn này
    for (let k = 0; k < cells.length && cells[k].s < m.index; k++) if (cells[k].e > m.index) cell = k;
    out.push({ s: m.index, e, text: paragraphText(xml.slice(m.index, e)), cell, idx, where: where.get(idx) ?? (cell < 0 ? 'phần ngoài bảng' : 'trong bảng') });
  }
  return out;
}

interface Khop { a: number; b: number; tu: number; den: number } // đoạn a..b, ký tự bắt đầu trong a, ký tự kết thúc trong b

function timMotDong(ds: Doan[], tim: string, thuong: boolean): Khop[] {
  const q = thuong ? cz(tim).toLowerCase() : cz(tim);
  if (!q) return [];
  const out: Khop[] = [];
  ds.forEach((d, i) => {
    const { n, map } = chuan(d.text);
    const h = thuong ? n.toLowerCase() : n;
    if (h.length !== n.length) return;
    const chuSo = /[\p{L}\p{N}]/u;
    for (let k = h.indexOf(q); k >= 0; k = h.indexOf(q, k + q.length)) {
      // không cắt giữa một từ ("an" trong "bạn", "8" trong "18")
      const truoc = h[k - 1], sau = h[k + q.length];
      if (truoc && chuSo.test(truoc) && chuSo.test(q[0])) continue;
      if (sau && chuSo.test(sau) && chuSo.test(q[q.length - 1])) continue;
      out.push({ a: i, b: i, tu: map[k], den: map[k + q.length] });
    }
  });
  return out;
}

function timNhieuDong(ds: Doan[], dong: string[], thuong: boolean): Khop[] {
  const f = (s: string) => (thuong ? cz(s).toLowerCase() : cz(s));
  const q = dong.map(f);
  const co = ds.map((d, i) => ({ i, t: f(d.text), cell: d.cell })).filter(x => x.t);
  const out: Khop[] = [];
  for (let k = 0; k + q.length <= co.length; k++) {
    const seg = co.slice(k, k + q.length);
    if (seg.some(x => x.cell !== seg[0].cell)) continue;
    if (!seg[0].t.endsWith(q[0]) || !seg[seg.length - 1].t.startsWith(q[q.length - 1])) continue;
    if (!seg.slice(1, -1).every((x, j) => x.t === q[j + 1])) continue;
    const a = seg[0].i, b = seg[seg.length - 1].i;
    const ca = chuan(ds[a].text), cb = chuan(ds[b].text);
    const la = ca.n.trimEnd().length;
    const lb = cb.n.length - cb.n.trimStart().length;
    out.push({ a, b, tu: ca.map[la - q[0].length], den: cb.map[lb + q[q.length - 1].length] });
  }
  return out;
}

/** đoạn giống nhất, để báo lại khi không thấy */
function ganNhat(ds: Doan[], tim: string): string | undefined {
  const tu = new Set(khongDau(tim).match(/[\p{L}\p{N}]+/gu) ?? []);
  if (!tu.size) return undefined;
  let best = 0, kq: string | undefined;
  for (const d of ds) {
    const w = new Set(khongDau(d.text).match(/[\p{L}\p{N}]+/gu) ?? []);
    let c = 0; for (const x of tu) if (w.has(x)) c++;
    const diem = c / tu.size - w.size / 4000;
    if (diem > best) { best = diem; kq = d.text.trim(); }
  }
  return best >= 0.5 ? kq?.slice(0, 300) : undefined;
}

/** thay các dòng cũ (đoạn a..b) bằng dòng mới; dòng đầu/cuối giống nhau thì giữ nguyên đoạn */
function thayDoan(xml: string, ds: Doan[], k: Khop, moi: string[], highlight: boolean): string {
  // dòng trống xen giữa (để căn hàng cô – trẻ) được giữ nguyên tại chỗ
  const cu = ds.slice(k.a, k.b + 1).filter((d, i, l) => i === 0 || i === l.length - 1 || d.text.trim());
  const dau = cu[0].text.slice(0, k.tu), cuoi = cu[cu.length - 1].text.slice(k.den);
  const xoaHet = !dau.trim() && !cuoi.trim() && moi.every(x => !x.trim());
  const dich = xoaHet ? [] : [...moi];
  if (dich.length) { dich[0] = dau + dich[0]; dich[dich.length - 1] += cuoi; }
  const cuTxt = cu.map(d => d.text);
  let p = 0; while (p < cuTxt.length && p < dich.length && cz(cuTxt[p]) === cz(dich[p])) p++;
  let q = 0; while (q < cuTxt.length - p && q < dich.length - p && cz(cuTxt[cuTxt.length - 1 - q]) === cz(dich[dich.length - 1 - q])) q++;
  const giuaCu = cu.slice(p, cu.length - q), giuaMoi = dich.slice(p, dich.length - q);
  const conTrongO = ds.filter(d => d.cell === cu[0].cell).length;
  let boDuoc = cu[0].cell < 0 ? Infinity : conTrongO - 1; // ô phải còn ít nhất 1 đoạn
  const repl: { s: number; e: number; x: string }[] = [];
  giuaCu.forEach((d, i) => {
    const goc = xml.slice(d.s, d.e);
    if (i < giuaMoi.length) { repl.push({ s: d.s, e: d.e, x: editParagraph(goc, giuaMoi[i], { highlight }) }); return; }
    if (boDuoc > 0 && !/<w:sectPr|<w:drawing|<w:pict|<w:object/.test(goc)) { boDuoc--; repl.push({ s: d.s, e: d.e, x: '' }); }
    else repl.push({ s: d.s, e: d.e, x: editParagraph(goc, '', { highlight }) });
  });
  if (giuaMoi.length > giuaCu.length) {
    const neo = giuaCu[giuaCu.length - 1] ?? cu[p - 1] ?? cu[0];
    const goc = xml.slice(neo.s, neo.e);
    const them = giuaMoi.slice(giuaCu.length).map(t => newParagraph(goc, t, highlight)).join('');
    const o = repl.find(r => r.s === neo.s);
    if (o) o.x += them;
    else if (p === 0 && !giuaCu.length) repl.push({ s: neo.s, e: neo.s, x: them });
    else repl.push({ s: neo.e, e: neo.e, x: them });
  }
  for (const r of repl.sort((x, y) => y.s - x.s)) xml = xml.slice(0, r.s) + r.x + xml.slice(r.e);
  return xml;
}

const tach = (s: string, re: RegExp) => s.split(re).map(x => x.replace(/\s+$/, '')).filter(x => x.trim());

export function suaChuXml(xml: string, sua: SuaChu[], opt: { highlight?: boolean } = {}): { xml: string; kq: KetQuaSua[] } {
  const kq: KetQuaSua[] = [];
  let goc: Doan[] | null = null; // đọc lại chỉ khi file vừa đổi
  for (const s of sua) {
    const ds: Doan[] = (goc ??= docDoan(xml));
    const rut = s.tim.length > 80 ? `${s.tim.slice(0, 80)}…` : s.tim;
    if (!s.tim.trim()) { kq.push({ tim: rut, soCho: 0, cho: [], loi: 'Thiếu chữ cần tìm.' }); continue; }
    if (s.tim === s.thay) { kq.push({ tim: rut, soCho: 0, cho: [], loi: 'Chữ mới giống hệt chữ cũ.' }); continue; }
    let hits: Khop[] = [];
    let moi = tach(s.thay, /\r?\n/);
    for (const thuong of [false, true]) {
      if (!s.tim.trim().includes('\n')) hits = timMotDong(ds, s.tim, thuong);
      if (!hits.length) for (const re of [/\r?\n/, /\r?\n|\s+\/\s+/]) { // " / " là dấu nối dòng khi trợ lý đọc ô bảng
        const dong = tach(s.tim, re);
        if (dong.length < 2) continue;
        hits = timNhieuDong(ds, dong, thuong);
        if (hits.length) { moi = tach(s.thay, re); break; }
      }
      if (hits.length) break;
    }
    if (s.o && hits.length) {
      const o = khongDau(s.o).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      const loc = hits.filter(h => khongDau(ds[h.a].where).replace(/[^\p{L}\p{N}]+/gu, ' ').includes(o));
      if (!loc.length) { kq.push({ tim: rut, soCho: 0, cho: [...new Set(hits.map(h => ds[h.a].where))], loi: `Có chữ này nhưng không nằm ở "${s.o}".` }); continue; }
      hits = loc;
    }
    if (!hits.length) { kq.push({ tim: rut, soCho: 0, cho: [], loi: 'Không thấy chữ này trong file.', ganNhat: ganNhat(ds, s.tim) }); continue; }
    const cho = hits.map(h => ds[h.a].where);
    if (hits.length > 1 && !s.tatCa) {
      kq.push({ tim: rut, soCho: 0, cho, loi: `Chữ này có ở ${hits.length} chỗ, cần nói rõ chỗ nào (ghi thêm chữ đứng cạnh, hoặc "o"), hoặc sửa tất cả.` });
      continue;
    }
    if (!moi.length) moi = [''];
    // từ dưới lên để vị trí các chỗ phía trên không đổi; cùng đoạn nhiều chỗ thì đọc lại đoạn
    [...hits].reverse().forEach((h, i) => { xml = thayDoan(xml, i ? docDoan(xml, false) : ds, h, moi, !!opt.highlight); });
    goc = null;
    kq.push({ tim: rut, soCho: hits.length, cho });
  }
  return { xml, kq };
}

/** sửa chữ trong file .docx, trả file mới; không đụng dữ liệu gốc */
export async function suaChuDocx(data: ArrayBuffer | Uint8Array, sua: SuaChu[], opt: { highlight?: boolean } = {}): Promise<{ data: ArrayBuffer; kq: KetQuaSua[]; xmlCu: string; xmlMoi: string }> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(data);
  const f = zip.file('word/document.xml');
  if (!f) throw new Error('Không phải file Word (.docx)');
  const xmlCu = await f.async('string');
  const { xml, kq } = suaChuXml(xmlCu, sua, opt);
  zip.file('word/document.xml', xml);
  const out = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  return { data: out, kq, xmlCu, xmlMoi: xml };
}
