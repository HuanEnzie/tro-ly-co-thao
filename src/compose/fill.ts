/**
 * Ghi nội dung đã soạn vào file MẪU (.docx), giữ nguyên bảng/phông/lề của mẫu, trả ArrayBuffer mới (không đụng file mẫu).
 *
 * Căn hàng theo SỐ DÒNG đo được (bộ đo của engine/align: độ rộng chữ Times New Roman, bề rộng ô), không theo số đoạn:
 *  - câu của trẻ đứng ngang dòng đầu câu của cô: trước mỗi câu trẻ chèn đủ đoạn rỗng;
 *  - buổi chiều bắt đầu ngang nhau ở cả 5 cột, sau buổi sáng của cột cao nhất một dòng; “Nêu gương – Vệ sinh – Trả trẻ” nằm cuối buổi chiều.
 *  - định dạng (pPr, rPr) sao chép từ đoạn mẫu cùng loại trong chính file mẫu (tiêu đề phần đậm, gạch đầu dòng…).
 *  - chỗ "[Cô điền: …]" / "[Cô đối chiếu: …]" được tô vàng.
 */
import JSZip from 'jszip';
import { measureInCell, oDo } from '../engine/align';
import { thuSo, norm } from '../engine/text';
import { RE_CHO_DIEN } from './rules';
import type { DayContent, LessonDraft, SlotFrame, WeekFrame } from './types';
import { XEl, attr, clone, el1, els, esc, isEl, mk, paraText, parseXml, serialize, setAttr } from './xml';

// ---------- đoạn văn
const hasT = (r: XEl) => els(r).some(k => k.tag === 'w:t');
const isBold = (p: XEl) => {
  const r = els(p, 'w:r').find(hasT);
  const rpr = r && el1(r, 'w:rPr');
  return !!rpr && els(rpr, 'w:b').some(b => attr(b, 'w:val') !== '0');
};
const text = (p: XEl) => paraText(p).trim();

const AFTER_SZ = ['w:u', 'w:effect', 'w:bdr', 'w:shd', 'w:fitText', 'w:vertAlign', 'w:rtl', 'w:cs', 'w:em', 'w:lang', 'w:eastAsianLayout', 'w:specVanish', 'w:oMath'];
function highlight(run: XEl) {
  let rpr = el1(run, 'w:rPr');
  if (!rpr) { rpr = mk('w:rPr'); run.kids.unshift(rpr); }
  const hl = mk('w:highlight', [['w:val', 'yellow']]);
  const at = rpr.kids.findIndex(k => isEl(k) && AFTER_SZ.includes(k.tag));
  if (at >= 0) rpr.kids.splice(at, 0, hl); else rpr.kids.push(hl);
}

const textEl = (s: string) => mk('w:t', [['xml:space', 'preserve']], [esc(s)]);

/** đoạn mới: sao chép định dạng từ đoạn mẫu `proto`, chữ = s (rỗng → đoạn trống) */
function para(proto: XEl, s: string): XEl {
  const p = clone(proto);
  p.attrs = p.attrs.filter(([k]) => k !== 'w14:paraId' && k !== 'w14:textId');
  const runs = els(p, 'w:r');
  const base = runs.find(hasT) ?? runs[0];
  const ppr = el1(p, 'w:pPr');
  const rprProto = base ? el1(base, 'w:rPr') : ppr && el1(ppr, 'w:rPr') ? clone(el1(ppr, 'w:rPr')!) : undefined;
  p.kids = p.kids.filter(k => isEl(k) && k.tag === 'w:pPr');
  // cuối trang Word hay giữ cả đoạn 2 dòng sang trang sau, làm cột cô và cột trẻ lệch nhau từ đó: tắt đi, dòng nào hết chỗ thì sang trang
  if (ppr) {
    ppr.kids = ppr.kids.filter(k => !(isEl(k) && ['w:keepNext', 'w:keepLines', 'w:widowControl'].includes(k.tag)));
    ppr.kids.splice(el1(ppr, 'w:pStyle') ? ppr.kids.indexOf(el1(ppr, 'w:pStyle')) + 1 : 0, 0, mk('w:widowControl', [['w:val', '0']]));
  }
  // dấu cuối đoạn cùng cỡ với chữ, không thì dòng của hai cột cao thấp khác nhau
  if (ppr && rprProto) { const cu = el1(ppr, 'w:rPr'); if (cu) ppr.kids[ppr.kids.indexOf(cu)] = clone(rprProto); else ppr.kids.push(clone(rprProto)); }
  if (!s) return p;
  const parts: { t: string; hl: boolean }[] = [];
  let last = 0;
  for (const m of s.matchAll(RE_CHO_DIEN)) {
    if (m.index! > last) parts.push({ t: s.slice(last, m.index), hl: false });
    parts.push({ t: m[0], hl: true });
    last = m.index! + m[0].length;
  }
  if (last < s.length) parts.push({ t: s.slice(last), hl: false });
  for (const part of parts) {
    const run = mk('w:r', [], rprProto ? [clone(rprProto), textEl(part.t)] : [textEl(part.t)]);
    if (part.hl) highlight(run);
    p.kids.push(run);
  }
  return p;
}

/** đặt lại chữ cho đoạn đang có (giữ định dạng của run đầu) */
function setText(p: XEl, s: string) {
  const runs = els(p, 'w:r').filter(hasT);
  if (!runs.length) { p.kids.push(mk('w:r', [], [textEl(s)])); return; }
  const first = runs[0];
  first.kids = first.kids.filter(k => !(isEl(k) && (k.tag === 'w:t' || k.tag === 'w:tab' || k.tag === 'w:br')));
  first.kids.push(textEl(s));
  for (const r of runs.slice(1)) p.kids.splice(p.kids.indexOf(r), 1);
}

/** đoạn mẫu tự dựng khi mẫu thiếu loại đoạn cần */
function synth(bold: boolean, center = false, sz = 26): XEl {
  const rpr = mk('w:rPr', [], [...(bold ? [mk('w:b')] : []), mk('w:sz', [['w:val', String(sz)]]), mk('w:szCs', [['w:val', String(sz)]])]);
  const ppr = mk('w:pPr', [], [mk('w:spacing', [['w:line', '276'], ['w:lineRule', 'auto']]), ...(center ? [mk('w:jc', [['w:val', 'center']])] : [])]);
  return mk('w:p', [], [ppr, mk('w:r', [], [rpr, textEl('')])]);
}

const cellsOf = (tr: XEl) => els(tr, 'w:tc');
const parasOf = (tc: XEl) => els(tc, 'w:p');
const firstText = (tr: XEl) => text(parasOf(cellsOf(tr)[0])[0] ?? mk('w:p'));

function setCell(tc: XEl, paras: XEl[]) {
  const keep = tc.kids.filter(k => isEl(k) && k.tag !== 'w:p');
  tc.kids = [...keep, ...(paras.length ? paras : [mk('w:p')])];
}

// ---------- đọc file mẫu
async function openDoc(mau: ArrayBuffer) {
  const zip = await JSZip.loadAsync(mau);
  const f = zip.file('word/document.xml');
  if (!f) throw new Error('File mẫu không phải .docx');
  const { head, root } = parseXml(await f.async('string'));
  const body = el1(root, 'w:body');
  if (!body) throw new Error('File mẫu không có phần thân (w:body)');
  return { zip, head, root, body };
}
/** đặt khổ giấy / lề cho mọi phần của file; thuộc tính nào không nêu thì giữ như mẫu */
function datTrang(e: XEl, trang: { sz?: Record<string, string>; mar: Record<string, string> }) {
  for (const k of e.kids) {
    if (!isEl(k)) continue;
    if (k.tag === 'w:sectPr') {
      const sz = el1(k, 'w:pgSz'), mar = el1(k, 'w:pgMar');
      if (sz) for (const [a, v] of Object.entries(trang.sz ?? {})) setAttr(sz, `w:${a}`, v);
      if (mar) for (const [a, v] of Object.entries(trang.mar)) setAttr(mar, `w:${a}`, v);
    } else if (k.tag !== 'w:tbl') datTrang(k, trang);
  }
}
/** mẫu có thể bật “lề đối xứng” (Mirror margins) làm trang chẵn lẻ lệch lề nhau: tắt để mọi trang như nhau */
async function boLeDoiXung(zip: JSZip) {
  const f = zip.file('word/settings.xml');
  if (!f) return;
  const s = await f.async('string');
  const moi = s.replace(/<w:mirrorMargins\b[^>]*?(?:\/>|>\s*<\/w:mirrorMargins>)/g, '');
  if (moi !== s) zip.file('word/settings.xml', moi);
}
/** co bảng cho vừa vùng chữ (rộng `rong` twip): mọi cột cùng một tỉ lệ */
function coBang(tbl: XEl, rong: number) {
  const luoi = els(el1(tbl, 'w:tblGrid') ?? mk('w:tblGrid'), 'w:gridCol');
  const tong = luoi.reduce((s, c) => s + +(attr(c, 'w:w') ?? 0), 0);
  if (!tong) return;
  const lech = 108, k = Math.min(1, (rong + lech) / tong); // lề trong của ô nhô ra trái 108 twip để chữ thẳng với tiêu đề
  const co = (e: XEl | undefined, a = 'w:w') => { const v = e && attr(e, a); if (e && v && attr(e, 'w:type') !== 'pct') setAttr(e, a, String(Math.round(+v * k))); };
  luoi.forEach(c => co(c));
  const pr = el1(tbl, 'w:tblPr');
  if (pr) {
    co(el1(pr, 'w:tblW'));
    const ind = el1(pr, 'w:tblInd');
    if (ind) setAttr(ind, 'w:w', String(-lech));
  }
  for (const tr of els(tbl, 'w:tr')) for (const tc of cellsOf(tr)) co(el1(el1(tc, 'w:tcPr') ?? mk('w:tcPr'), 'w:tcW'));
}
/** KH ngày cô đã chốt: A4 ngang, trái 3 cm, phải 2 cm, trang nào cũng vậy */
const TRANG_NGAY = { sz: { w: '16840', h: '11907', orient: 'landscape' }, mar: { left: '1701', right: '1134', gutter: '0' } };
/** KH tuần: mẫu là giấy Letter, đổi sang A4 ngang và giữ nguyên bề rộng vùng chữ */
const TRANG_TUAN = { sz: { w: '16840', h: '11907', orient: 'landscape', code: '9' }, mar: { left: '1220', right: '1220', gutter: '0' } };

async function saveDoc(d: Awaited<ReturnType<typeof openDoc>>): Promise<ArrayBuffer> {
  await boLeDoiXung(d.zip);
  d.zip.file('word/document.xml', d.head + serialize(d.root));
  return d.zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}

const isDayRow = (tr: XEl) => /^Thứ\s*(hai|ba|tư|năm|sáu|[2-6])(?![\p{L}\p{N}])/iu.test(firstText(tr));
function mainTable(body: XEl): XEl {
  const t = els(body, 'w:tbl').find(tb => els(tb, 'w:tr').some(isDayRow));
  if (!t) throw new Error('Không tìm thấy bảng có các hàng “Thứ …” trong file mẫu.');
  return t;
}

// ---------- KH ngày
interface Protos {
  c0: { thu: XEl; ngay: XEl; head: XEl; nameB: XEl; nameP: XEl; loai: XEl; headC: XEl; nameC: XEl; ng: XEl; blank: XEl };
  md: { p: XEl; blank: XEl };
  cb: { head: XEl; p: XEl; blank: XEl };
  co: { head: XEl; p: XEl; blank: XEl };
  tre: { p: XEl; blank: XEl };
}
function protosOf(row: XEl): Protos {
  const [c0, c1, c2, c3, c4] = cellsOf(row);
  const P = (tc: XEl) => parasOf(tc);
  const ne = (tc: XEl) => P(tc).filter(p => text(p));
  const find = (tc: XEl, re: RegExp) => P(tc).find(p => re.test(text(p)));
  const head0 = find(c0, /HOẠT\s*ĐỘNG\s*HỌC/i) ?? synth(true, true, 20);
  const iHead = P(c0).indexOf(head0);
  const afterHead = P(c0).slice(iHead + 1).filter(p => text(p));
  const headC = find(c0, /HOẠT\s*ĐỘNG\s*CHIỀU/i) ?? head0;
  const afterC = P(c0).slice(P(c0).indexOf(headC) + 1).filter(p => text(p));
  const plain = (tc: XEl) => ne(tc).find(p => !isBold(p)) ?? synth(false);
  const nameP = afterHead.find(p => !isBold(p) && !/^Loại tiết/i.test(text(p))) ?? synth(false, true);
  return {
    c0: {
      thu: ne(c0)[0] ?? synth(true, true), ngay: ne(c0)[1] ?? synth(true, true), head: head0,
      nameB: afterHead.find(isBold) ?? synth(true, true), nameP,
      loai: nameP, // cùng phông với tên hoạt động (có mẫu để dòng “Loại tiết” phông khác)
      headC, nameC: afterC[0] ?? synth(false, true),
      ng: find(c0, /^-?\s*Nêu gương/i) ?? synth(false, true), blank: nameP,
    },
    md: { p: plain(c1), blank: plain(c1) },
    cb: { head: ne(c2).find(isBold) ?? synth(true), p: plain(c2), blank: plain(c2) },
    co: { head: ne(c3).find(isBold) ?? synth(true), p: plain(c3), blank: plain(c3) },
    tre: { p: plain(c4), blank: plain(c4) },
  };
}

/** co[i] ↔ tre[i]: các câu trẻ (hoặc không có) ngang đoạn thứ i của cô */
interface Cols { c0: XEl[]; md: XEl[]; cb: XEl[]; co: XEl[]; tre: XEl[][] }
/** chiều cao một đoạn khi nằm ở cột thứ ci (điểm) */
type Do = (ci: number, p: XEl) => number;

/** một buổi → các cột (chưa đệm) */
function slotCols(pr: Protos, frame: SlotFrame, bai: LessonDraft | null): Cols {
  const c0: XEl[] = [];
  if (frame.buoi === 'sáng') {
    c0.push(para(pr.c0.head, '1. HOẠT ĐỘNG HỌC'));
    for (const l of frame.tenLines) c0.push(para(l.bold ? pr.c0.nameB : pr.c0.nameP, l.text));
    if (frame.loaiTiet) c0.push(para(pr.c0.loai, frame.loaiTiet));
  } else {
    c0.push(para(pr.c0.headC, '2. HOẠT ĐỘNG CHIỀU'));
    for (const l of frame.tenLines) c0.push(para(pr.c0.nameC, l.text));
    if (frame.loaiTiet) c0.push(para(pr.c0.loai, frame.loaiTiet));
  }
  const md = (bai?.md ?? []).map(l => para(pr.md.p, l));
  const cb = (bai?.cb ?? []).map(l => para(/^\*/.test(l) ? pr.cb.head : pr.cb.p, l));
  const co: XEl[] = [], tre: XEl[][] = [];
  for (const s of bai?.steps ?? []) {
    if (s.phan) { co.push(para(pr.co.head, s.phan)); tre.push([]); }
    const n = Math.max(s.co.length, s.tre.length);
    for (let i = 0; i < n; i++) {
      co.push(s.co[i] ? para(pr.co.p, s.co[i]) : para(pr.co.blank, ''));
      tre.push((s.tre[i] ?? '').split('\n').filter(l => l.trim()).map(l => para(pr.tre.p, l)));
    }
  }
  return { c0, md, cb, co, tre };
}

/** ngày nghỉ (tuần Tết): giữ hàng thứ – ngày, gộp các ô còn lại và ghi “Nghỉ …” như bản đã duyệt */
function fillNghi(row: XEl, pr: Protos, day: DayContent) {
  const f = day.frame, [c0, c1, ...conLai] = cellsOf(row);
  setCell(c0, [para(pr.c0.thu, f.thuTen), para(pr.c0.ngay, `Ngày ${f.ngay}`)]);
  const w = (tc: XEl) => +(attr(el1(el1(tc, 'w:tcPr') ?? mk('w:tcPr'), 'w:tcW') ?? mk('w:tcW'), 'w:w') ?? 0);
  const rong = [c1, ...conLai].reduce((s, tc) => s + w(tc), 0);
  const trPr = mk('w:tcPr', [], [mk('w:tcW', [['w:w', String(rong)], ['w:type', 'dxa']]), mk('w:gridSpan', [['w:val', String(1 + conLai.length)]]), mk('w:vAlign', [['w:val', 'center']])]);
  c1.kids = [trPr, para(pr.c0.thu, f.nghi!)];
  row.kids = row.kids.filter(k => !conLai.includes(k as XEl));
  let pr0 = el1(row, 'w:trPr');
  if (!pr0) { pr0 = mk('w:trPr'); row.kids.unshift(pr0); }
  if (!el1(pr0, 'w:cantSplit')) pr0.kids.unshift(mk('w:cantSplit')); // thứ và ngày không bị tách sang hai trang
}

function fillDayRow(row: XEl, pr: Protos, day: DayContent, cao: Do): void {
  const f = day.frame;
  if (f.nghi) { fillNghi(row, pr, day); return; }
  const S = slotCols(pr, day.sang.frame, day.sang.bai), C = slotCols(pr, day.chieu.frame, day.chieu.bai);
  S.c0.unshift(para(pr.c0.thu, f.thuTen), para(pr.c0.ngay, `Ngày ${f.ngay}`));
  const tail = f.cuoiNgay.map(l => para(pr.c0.ng, l));
  const blanks = [pr.c0.blank, pr.md.blank, pr.cb.blank, pr.co.blank, pr.tre.blank];
  const out: XEl[][] = [[], [], [], [], []], y = [0, 0, 0, 0, 0];
  const them = (ci: number, p: XEl) => { out[ci].push(p); y[ci] += cao(ci, p); };
  /** chèn đoạn rỗng tới khi cột ci xuống ngang mức `den` (làm tròn theo dòng) */
  const xuong = (ci: number, den: number) => {
    const b = para(blanks[ci], ''), h = cao(ci, b);
    for (let n = Math.round((den - y[ci]) / h); n > 0; n--) them(ci, clone(b));
  };
  const khoi = (c: Cols) => {
    const muc: number[] = []; // mức của từng đoạn cô
    c.co.forEach(p => { muc.push(y[3]); them(3, p); });
    c.tre.forEach((ps, i) => { if (ps.length) { xuong(4, muc[i]); ps.forEach(p => them(4, p)); } });
    [c.c0, c.md, c.cb].forEach((ps, ci) => ps.forEach(p => them(ci, p)));
  };
  khoi(S);
  const coBai = !!day.chieu.bai && C.co.length > 0;
  const dau = Math.max(...y) + cao(3, para(blanks[3], '')); // buổi chiều cách buổi sáng một dòng, mọi cột bắt đầu ngang nhau
  for (const ci of coBai ? [0, 1, 2, 3, 4] : [0]) xuong(ci, dau);
  khoi(C);
  if (coBai) xuong(0, Math.max(...y) - tail.reduce((s, p) => s + cao(0, p), 0));
  tail.forEach(p => them(0, p));
  const tcs = cellsOf(row);
  out.forEach((paras, i) => setCell(tcs[i], paras));
}

function tiaDong(p: XEl, soDong: (xml: string) => number) {
  const t = paraText(p), cham = /^[….\s]{20,}$/.test(t) && /[….]{10}/.test(t), ky = /\S\s{20,}\S/.test(t) && !cham;
  if (!cham && !ky) return;
  let n = soDong(serialize(p));
  if (n < 2 && !(ky && t.includes('\t'))) return;
  if (ky) {
    let s = t.replace(/\t/g, '');
    setText(p, s);
    while (soDong(serialize(p)) > 1 && /\s{12,}/.test(s)) { const dai = [...s.matchAll(/\s{12,}/g)].reduce((a, b) => (b[0].length > a[0].length ? b : a)); s = s.slice(0, dai.index) + s.slice(dai.index! + 2); setText(p, s); }
    return;
  }
  // dòng chấm: bỏ phần thừa rớt xuống dòng cuối, chỉ giữ các dòng đầy
  let s = t.trimEnd();
  const day = (k: number) => { setText(p, s.slice(0, k)); return soDong(serialize(p)); };
  let lo = 1, hi = s.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (day(m) < n) lo = m; else hi = m - 1; }
  if ((s.length - lo) * (n - 1) < lo * 0.6) s = s.slice(0, Math.floor(lo * 0.985)); // dòng cuối đầy trên 60% là chủ ý của mẫu
  setText(p, s);
}

export interface FillResult { docx: ArrayBuffer; warnings: string[] }

/** dòng “Võ Cường, ngày … tháng … năm …”: các bản đã duyệt đều ghi đúng 7 ngày trước thứ Hai của tuần. Mẫu để trống ngày thì giữ trống. */
function dongKyMoi(t: string, frame: WeekFrame): string | null {
  if (!/^Võ Cường\s*,\s*ngày\s*\d+\s*tháng\s*\d+\s*năm\s*\d+/i.test(t)) return null;
  const [d, m, y] = frame.thuHai.split('/').map(Number);
  const k = new Date(y, m - 1, d - 7), hai = (n: number) => String(n).padStart(2, '0');
  return `Võ Cường, ngày ${hai(k.getDate())} tháng ${hai(k.getMonth() + 1)} năm ${k.getFullYear()}`;
}

/** sửa ngày ký ở mọi chỗ, kể cả khi phần ký nằm trong bảng */
function suaNgayKy(e: XEl, frame: WeekFrame) {
  for (const k of e.kids) {
    if (!isEl(k)) continue;
    if (k.tag !== 'w:p') { suaNgayKy(k, frame); continue; }
    const s = dongKyMoi(text(k), frame);
    if (s) setText(k, s);
  }
}

export async function fillKhNgay(mau: ArrayBuffer, frame: WeekFrame, days: DayContent[]): Promise<FillResult> {
  const doc = await openDoc(mau);
  const warnings: string[] = [];
  const tbl = mainTable(doc.body);
  const rows = els(tbl, 'w:tr');
  const dayRows = rows.filter(isDayRow);
  const pr = protosOf(dayRows[0]);
  // tiêu đề
  for (const p of els(doc.body, 'w:p')) {
    const t = text(p);
    if (/^KẾ HOẠCH HOẠT ĐỘNG HỌC NGÀY/i.test(t)) setText(p, t.replace(/TUẦN\s*\d+/i, `TUẦN ${frame.tuan}`));
    else if (/^Chủ đề nhánh/i.test(t)) setText(p, `Chủ đề nhánh: ${frame.nhanh}: Từ ${frame.tuNgay}-${frame.denNgay}`);
  }
  suaNgayKy(doc.body, frame);
  datTrang(doc.body, TRANG_NGAY);
  coBang(tbl, 16840 - 1701 - 1134);
  // mẫu cũ ghi “Tổ chức thực hiện”; mẫu chuẩn của tổ là “Cách tiến hành”
  for (const tr of rows.slice(0, rows.indexOf(dayRows[0]))) for (const tc of cellsOf(tr)) for (const p of parasOf(tc)) if (/^tổ chức thực hiện$/i.test(text(p))) setText(p, 'Cách tiến hành');
  const tblPr = el1(tbl, 'w:tblPr'), rongCot = els(el1(tbl, 'w:tblGrid') ?? mk('w:tblGrid'), 'w:gridCol').map(c => +(attr(c, 'w:w') ?? 0));
  const styles = await doc.zip.file('word/styles.xml')?.async('string');
  // đổi lề làm dòng chấm “……” và dòng họ tên người ký dài quá một chút, rớt chữ xuống dòng: tỉa lại cho vừa
  const vua = (p: XEl, rong: number) => tiaDong(p, x => measureInCell(oDo(tblPr ? serialize(tblPr) : '', styles, rong), x).lines);
  const rongBang = rongCot.reduce((s, w) => s + w, 0);
  for (const tr of rows.filter(t => !isDayRow(t))) for (const tc of cellsOf(tr)) if (cellsOf(tr).length === 1) parasOf(tc).forEach(p => vua(p, rongBang));
  for (const p of els(doc.body, 'w:p')) {
    vua(p, 16840 - 1701 - 1134 + 216);
    // nền trắng của đoạn ngay sau bảng che mất đường kẻ cuối bảng khi in
    const ppr = el1(p, 'w:pPr');
    if (ppr) ppr.kids = ppr.kids.filter(k => !(isEl(k) && k.tag === 'w:shd' && /^(FFFFFF|auto)$/i.test(attr(k, 'w:fill') ?? '')));
  }
  const o = rongCot.map(w => oDo(tblPr ? serialize(tblPr) : '', styles, w)), nho = new Map<string, number>();
  const cao: Do = (ci, p) => {
    const x = serialize(p), k = `${ci}|${x}`;
    let h = nho.get(k);
    if (h === undefined) { const g = measureInCell(o[ci], x); nho.set(k, h = g.y1 - g.y0); }
    return h;
  };
  for (const tr of dayRows) {
    const idx = rows.indexOf(tr);
    const d = days.find(x => x.frame.thu === thuSo(firstText(tr)));
    if (!d) {
      // ngày không soạn: bỏ hàng ngày và hàng "Đánh giá cuối ngày" đi kèm
      const next = rows[idx + 1];
      tbl.kids = tbl.kids.filter(k => k !== tr && !(next && k === next && !isDayRow(next)));
      continue;
    }
    fillDayRow(tr, pr, d, cao);
    const sau = rows[idx + 1];
    if (d.frame.nghi && sau && !isDayRow(sau)) tbl.kids = tbl.kids.filter(k => k !== sau); // ngày nghỉ không có “Đánh giá cuối ngày”
  }
  if (days.length < dayRows.length) warnings.push(`File chỉ gồm ${days.length} ngày đã chọn; các ngày còn lại đã bỏ khỏi bảng.`);
  return { docx: await saveDoc(doc), warnings };
}

// ---------- KH tuần
export interface WeekBlocks { donTre?: string[]; theDucSang?: string[]; ngoaiTroi?: string[]; goc?: string[] }

const BLOCK_KHUNG = (extra: string[] = [], tienHanh: string[] = []): string[] => [
  '1. Nội dung', ...(extra.length ? extra : [`- ${'[Cô điền: nội dung của tuần]'}`]),
  '2. Mục đích yêu cầu', '- [Cô điền: mục đích yêu cầu]',
  '3. Chuẩn bị', '- [Cô điền: chuẩn bị]',
  '4. Cách tiến hành', ...(tienHanh.length ? tienHanh : ['- [Cô điền: cách tiến hành]']),
];
export const WEEK_BLOCKS_KHUNG: Required<WeekBlocks> = {
  donTre: BLOCK_KHUNG(),
  theDucSang: BLOCK_KHUNG([], ['a. Khởi động: [Cô điền]', 'b. Trọng động: [Cô điền]', 'c. Hồi tĩnh: [Cô điền]']),
  ngoaiTroi: BLOCK_KHUNG(['- Quan sát có mục đích (thứ 3, thứ 5):', '+ Thứ 3: [Cô điền: nội dung quan sát]', '+ Thứ 5: [Cô điền: nội dung quan sát]', '- Dạo chơi sân trường (thứ 2, thứ 4, thứ 6): [Cô điền]', '- TCVĐ: [Cô điền]', '- Chơi tự do'],
    ['a. HĐ1: Gây hứng thú', '- [Cô điền]', 'b. HĐ2: Bài mới', '- Quan sát có mục đích: [Cô điền]', 'c. HĐ3: Kết thúc', '- Cô kiểm tra sĩ số trẻ, nhận xét buổi chơi.']),
  goc: BLOCK_KHUNG(['- Góc phân vai: [Cô điền]', '- Góc xây dựng: [Cô điền]', '- Góc nghệ thuật: [Cô điền]', '- Góc học tập: [Cô điền]', '- Góc thư viện: [Cô điền]'],
    ['1. Ổn định, thỏa thuận chơi', '- [Cô điền]', '2. Tiến hành chơi', '- Cô nhập vai chơi cùng trẻ, bao quát, giúp đỡ trẻ (nếu cần).', '3. Kết thúc: [Cô điền]']),
};

export async function fillKhTuan(mau: ArrayBuffer, frame: WeekFrame, days: DayContent[], blocks?: WeekBlocks): Promise<FillResult> {
  const doc = await openDoc(mau);
  const warnings: string[] = [];
  const tbl = mainTable(doc.body);
  const rows = els(tbl, 'w:tr');
  const head = cellsOf(rows[0]).map(tc => norm(parasOf(tc).map(text).join(' ')));
  const col = (re: RegExp) => head.findIndex(h => re.test(h));
  const ci = { don: col(/đón trẻ/), td: col(/thể dục/), hoc: col(/hoạt động học/), nt: col(/ngoài trời/), goc: col(/góc/), chieu: col(/chiều/) };
  const [y, m, d1] = [frame.tuNgay.slice(6), frame.tuNgay.slice(3, 5), frame.tuNgay.slice(0, 2)];
  const [, m2, d2] = [frame.denNgay.slice(6), frame.denNgay.slice(3, 5), frame.denNgay.slice(0, 2)];
  for (const p of els(doc.body, 'w:p')) {
    const t = text(p);
    if (/^KẾ HOẠCH TUẦN/i.test(t)) setText(p, `KẾ HOẠCH TUẦN ${frame.tuan}: Chủ đề nhánh “${frame.nhanh.toUpperCase()}”`);
    else if (/^\(Từ ngày/i.test(t)) setText(p, `(Từ ngày ${+d1} tháng ${+m} năm ${y} đến ngày ${+d2} tháng ${+m2} năm ${frame.denNgay.slice(6)})`);
  }
  suaNgayKy(doc.body, frame);
  datTrang(doc.body, TRANG_TUAN);
  const dayRows = rows.filter(isDayRow);
  const mauNgay = clone(parasOf(cellsOf(dayRows[1] ?? dayRows[0])[0])[1] ?? parasOf(cellsOf(dayRows[0])[0])[0]); // dòng ngày của mọi hàng cùng một kiểu chữ
  let first = true;
  for (const tr of dayRows) {
    const d = days.find(x => x.frame.thu === thuSo(firstText(tr)));
    const tcs = cellsOf(tr);
    if (!d) { tbl.kids = tbl.kids.filter(k => k !== tr); continue; }
    const p0 = parasOf(tcs[0]);
    const digit = /Thứ\s*\d/i.test(text(p0[0]));
    setText(p0[0], digit ? `Thứ ${d.frame.thu}` : d.frame.thuTen);
    setCell(tcs[0], [p0[0], para(mauNgay, d.frame.ngay)]);
    // hoạt động học
    const hp = parasOf(tcs[ci.hoc]);
    if (d.frame.nghi) { setCell(tcs[ci.hoc], [para(hp[0], d.frame.nghi)]); setCell(tcs[ci.chieu], [para(parasOf(tcs[ci.chieu])[0], '')]); }
    else {
    const hocLines = [para(hp[0], d.sang.frame.ten), ...(d.sang.frame.loaiTiet ? [para(hp[1] ?? hp[0], d.sang.frame.loaiTiet)] : [])];
    setCell(tcs[ci.hoc], hocLines);
    // hoạt động chiều
    const cp = parasOf(tcs[ci.chieu]).filter(p => p);
    const plainC = cp.find(p => !isBold(p)) ?? cp[0];
    const fc = d.chieu.frame;
    const dash = fc.kind === 'goc' || fc.kind === 'van-nghe';
    const lines = [
      ...fc.tenLines.map((l, i) => para(i === 0 && !dash ? cp[0] : plainC, dash && !/^-/.test(l.text) ? `- ${l.text}` : l.text)),
      ...(fc.loaiTiet ? [para(plainC, fc.loaiTiet)] : []),
      para(plainC, d.frame.thu === 6 ? '- Vệ sinh - Trả trẻ' : '- Nêu gương - Vệ sinh - Trả trẻ'),
    ];
    setCell(tcs[ci.chieu], lines);
    }
    // khối cả tuần (ô gộp ở hàng đầu)
    if (first) {
      first = false;
      // ngày nghỉ lễ không có quan sát / dạo chơi: bỏ khỏi khung
      const nghi = new Set(frame.days.filter(d => d.nghi).map(d => String(d.thu)));
      const khungNt = WEEK_BLOCKS_KHUNG.ngoaiTroi.filter(l => !nghi.has(l.match(/^\+ Thứ (\d):/)?.[1] ?? ''))
        .map(l => l.replace(/\((thứ \d(?:, thứ \d)*)\)/, (_, ds: string) => `(${ds.split(', ').filter(x => !nghi.has(x.slice(-1))).join(', ')})`));
      const B = { ...WEEK_BLOCKS_KHUNG, ngoaiTroi: khungNt, ...blocks };
      const set = (i: number, lines: string[]) => {
        if (i < 0) return;
        const ps = parasOf(tcs[i]);
        const bold = ps.find(p => isBold(p)) ?? ps[0], plain = ps.find(p => text(p) && !isBold(p)) ?? ps[0];
        setCell(tcs[i], lines.map(l => para(/^\d\.\s/.test(l) ? bold : plain, l)));
      };
      set(ci.don, B.donTre); set(ci.td, B.theDucSang); set(ci.nt, B.ngoaiTroi); set(ci.goc, B.goc);
      if (!blocks) warnings.push('KH tuần: 4 khối cả tuần (Đón trẻ, Thể dục sáng, Ngoài trời, Góc) mới có khung 4 mục, cô điền các chỗ tô vàng.');
    }
  }
  return { docx: await saveDoc(doc), warnings };
}
