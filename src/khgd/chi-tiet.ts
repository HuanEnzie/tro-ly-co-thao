/**
 * Đọc thêm từ file Chuẩn KHGD những phần cần cho Chương trình học và Kế hoạch giáo dục chủ đề:
 *  - bảng "DỰ KIẾN KẾ HOẠCH CHỦ ĐỀ" cuối sheet KHGD năm học: tên chủ đề lớn, nhánh, ngày của từng tuần;
 *  - các dòng mục tiêu / nội dung của sheet KHGD năm học có cột Chủ đề chứa chủ đề cần soạn.
 * Chỉ chép chữ, không sửa câu.
 */
import type { LinhVuc, Ngay } from './types';
import { cdSet, linhVucOf } from './parse';
import { cellTxt, findSheet, openXlsx, Worksheet } from './xlsx';

export interface TuanNhanh {
  tuan: number;
  chuDe: number;
  /** tên chủ đề lớn, bỏ phần "(n tuần)" */
  chuDeLon: string;
  /** tên nhánh, bỏ gạch đầu dòng */
  nhanh: string;
  tu: Ngay | null;
  den: Ngay | null;
}

export interface MucTieu {
  linhVuc: LinhVuc;
  /** câu đã ghép (ý cha có dấu ":" + các ý con của chủ đề) */
  cau: string;
  nd: number[];
  /** dòng trong sheet KHGD năm học, để cô đối chiếu */
  dong: number[];
}

export interface ChiTiet {
  tuan: TuanNhanh[];
  /** ghi chú trong bảng lịch, vd "Nghỉ tết nguyên đán từ ngày …" (theo chủ đề) */
  ghiChu: { chuDe: number; text: string }[];
  /** mọi dòng có số ND hoặc có chủ đề ở cột I — lọc theo chủ đề bằng mucTieuCuaChuDe */
  dong: { row: number; lv: LinhVuc | null; c: string; i: string; j: string }[];
}

const ngayRe = /(\d{1,2})\/(\d{1,2})\/(\d{4})\s*-+>\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/;

function docLich(ws: Worksheet): Pick<ChiTiet, 'tuan' | 'ghiChu'> {
  const tuan: TuanNhanh[] = [], ghiChu: ChiTiet['ghiChu'] = [];
  let start = 0;
  for (let r = 1; r <= ws.rowCount; r++) if (/DỰ KIẾN KẾ HOẠCH CHỦ ĐỀ/i.test(cellTxt(ws, r, 1))) { start = r; break; }
  if (!start) return { tuan, ghiChu };
  let cd = 0;
  for (let r = start + 1; r <= ws.rowCount; r++) {
    const a = cellTxt(ws, r, 1), b = cellTxt(ws, r, 2), c = cellTxt(ws, r, 3), e = cellTxt(ws, r, 5);
    if (/^Tổng số tuần/i.test(b)) break;
    if (/^\d+$/.test(a)) cd = +a;
    else if (b && !a && cd && !/^\d+$/.test(a)) { /* TT trống: vẫn là chủ đề đang đọc (vd chủ đề 1) */ }
    if (/^KỲ/i.test(a)) continue;
    const m = e.match(/^Tuần\s*(\d+)(?:\s*\+\s*(\d+))?/i);
    if (!m) {
      if (c && c === e && /nghỉ/i.test(c)) ghiChu.push({ chuDe: cd || 1, text: c });
      continue;
    }
    const soCd = cd || 1;
    const t1 = +m[1], t2 = m[2] ? +m[2] : t1;
    // lấy ô ngày đầu tiên đọc được (có file gõ thiếu số năm ở cột F)
    let d: RegExpMatchArray | null = null;
    for (const col of [6, 7, 8]) { d = cellTxt(ws, r, col).match(ngayRe); if (d) break; }
    const tu = d ? new Date(+d[3], +d[2] - 1, +d[1]) : null;
    const den = d ? new Date(+d[6], +d[5] - 1, +d[4]) : null;
    for (let t = t1; t <= t2; t++) {
      if (tuan.some(x => x.tuan === t)) continue; // dòng lặp (vd tuần 24 ghi hai lần)
      let ngTu: Ngay | null = null, ngDen: Ngay | null = null;
      if (tu && den) {
        const s = new Date(tu); s.setDate(s.getDate() + 7 * (t - t1));
        const f = new Date(s); f.setDate(f.getDate() + 4);
        const ff = f > den ? den : f;
        ngTu = { d: s.getDate(), m: s.getMonth() + 1, y: s.getFullYear() };
        ngDen = { d: ff.getDate(), m: ff.getMonth() + 1, y: ff.getFullYear() };
      }
      tuan.push({ tuan: t, chuDe: soCd, chuDeLon: b.replace(/\(\s*\d+\s*tuần\s*\)/i, '').trim(), nhanh: c.replace(/^[-–+]\s*/, '').replace(/\.$/, '').trim(), tu: ngTu, den: ngDen });
    }
  }
  // tuần gõ sai ngày (vd thiếu số năm): lấy tuần liền trước cộng 7 ngày
  tuan.sort((x, y) => x.tuan - y.tuan);
  const cong = (n: Ngay, k: number): Ngay => { const t = new Date(n.y, n.m - 1, n.d + k); return { d: t.getDate(), m: t.getMonth() + 1, y: t.getFullYear() }; };
  for (let k = 1; k < tuan.length; k++) {
    const t = tuan[k], tr = tuan[k - 1];
    if (!t.tu && tr.tu && t.tuan === tr.tuan + 1) { t.tu = cong(tr.tu, 7); t.den = cong(tr.tu, 11); }
  }
  return { tuan, ghiChu };
}

function docDong(ws: Worksheet): ChiTiet['dong'] {
  const out: ChiTiet['dong'] = [];
  let lv: LinhVuc | null = null;
  for (let r = 1; r <= ws.rowCount; r++) {
    const a = cellTxt(ws, r, 1);
    if (/^TỔNG SỐ GIỜ HỌC|DỰ KIẾN KẾ HOẠCH CHỦ ĐỀ/i.test(a)) break;
    if (/^[IVX]+$/.test(a)) { lv = linhVucOf(cellTxt(ws, r, 2)) ?? lv; continue; }
    const c = cellTxt(ws, r, 3);
    if (!c) continue;
    out.push({ row: r, lv, c, i: cellTxt(ws, r, 9), j: cellTxt(ws, r, 10) });
  }
  return out;
}

export async function docChiTiet(buf: ArrayBuffer): Promise<ChiTiet> {
  const wb = await openXlsx(buf);
  const ws = findSheet(wb, 'KHGD năm học', 'KHGD');
  if (!ws) throw new Error('File Chuẩn không có sheet "KHGD năm học".');
  return { ...docLich(ws), dong: docDong(ws) };
}

const coChuDe = (i: string, so: number) => { const s = cdSet(i); return !!s && s !== 'tat-ca' && s.has(so); };
const bo = (s: string) => s.replace(/^[-–+•]+\s*/, '').trim();

/**
 * Mục tiêu của chủ đề theo 5 lĩnh vực, theo cách cô vẫn làm:
 * dòng "+" con của ý cha kết thúc bằng ":" thì ghép "Ý cha: con1; con2"; ý cha không có ":" thì mỗi con một dòng.
 */
export function mucTieuCuaChuDe(ct: ChiTiet, so: number): MucTieu[] {
  type D = ChiTiet['dong'][number];
  // gom dòng "+" vào ý cha gần nhất phía trên (dòng "-" hoặc dòng kết thúc bằng ":"); dòng không dấu khác đứng riêng
  const muc: { cha: D; con: D[] }[] = [];
  let cha: { cha: D; con: D[] } | null = null;
  for (const d of ct.dong) {
    if (!d.lv) continue;
    if (/^\+/.test(d.c)) { if (cha && cha.cha.lv === d.lv) cha.con.push(d); else muc.push({ cha: d, con: [] }); continue; }
    const m = { cha: d, con: [] as D[] };
    muc.push(m);
    if (/^[-–]/.test(d.c) || /:\s*$/.test(d.c)) cha = m;
  }
  const nd = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
  const out: MucTieu[] = [];
  for (const { cha: d, con } of muc) {
    const conCd = con.filter(x => coChuDe(x.i, so));
    const chaCd = coChuDe(d.i, so);
    if (!chaCd && !conCd.length) continue;
    const ten = bo(d.c);
    const ndCha = chaCd ? nd(d.j) : [];
    if (conCd.length && /:\s*$/.test(ten)) {
      out.push({ linhVuc: d.lv!, cau: `${ten} ${conCd.map(x => bo(x.c).replace(/[.;]\s*$/, '')).join('; ')}`, nd: [...ndCha, ...conCd.flatMap(x => nd(x.j))], dong: [d.row, ...conCd.map(x => x.row)] });
    } else {
      if (chaCd) out.push({ linhVuc: d.lv!, cau: ten.replace(/:\s*$/, ''), nd: ndCha, dong: [d.row] });
      for (const x of conCd) out.push({ linhVuc: d.lv!, cau: bo(x.c), nd: nd(x.j), dong: [x.row] });
    }
  }
  return out;
}
