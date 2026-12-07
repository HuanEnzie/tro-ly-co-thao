import { ChuDe, KhgdData, Lech, LinhVuc, NoiDung, TuanHoc } from './types';
import { cellTxt, findSheet, nums, openXlsx, Worksheet } from './xlsx';

/** mã chủ đề viết gọn trong file → số chủ đề */
const MA: Record<string, number> = {
  'MN': 1, 'TRƯỜNG MN': 1, 'BT': 2, 'BẢN THÂN': 2, 'GĐ': 3, 'GIA ĐÌNH': 3, 'NN': 4, 'NGHỀ NGHIỆP': 4,
  'ĐV': 5, 'ĐỘNG VẬT': 5, 'TV': 6, 'THỰC VẬT': 6, 'PTGT': 7, 'HTTN': 8, 'BH-QH': 9, 'BHQH': 9, 'TRTH': 10, 'TR TH': 10,
};
const up = (s: string) => s.normalize('NFC').toUpperCase().replace(/\s+/g, ' ').trim();
const maCd = (s: string) => MA[up(s)] ?? MA[up(s).replace(/\s/g, '')];

/** “Các chủ đề (ĐV)” → {5}; “MN, GĐ” → {1,3}; “Các chủ đề” → 'tat-ca' */
export function cdSet(raw: string): Set<number> | 'tat-ca' | null {
  if (!raw) return null;
  const p = raw.match(/\(([^)]+)\)/);
  const s = p ? p[1] : raw;
  const out = new Set<number>();
  for (const part of s.split(/[,;/]/)) { const n = maCd(part); if (n) out.add(n); }
  if (out.size) return out;
  return /CÁC (CHỦ ĐỀ|CĐ)/.test(up(raw)) ? 'tat-ca' : null;
}

export function linhVucOf(heading: string): LinhVuc | null {
  const h = up(heading);
  if (h.includes('THỂ CHẤT')) return 'the-chat';
  if (h.includes('NHẬN THỨC')) return 'nhan-thuc';
  if (h.includes('NGÔN NGỮ')) return 'ngon-ngu';
  if (h.includes('TÌNH CẢM') || h.includes('KNXH') || h.includes('XÃ HỘI')) return 'tc-xh';
  if (h.includes('THẨM M')) return 'tham-my';
  return null;
}

const isNum = (s: string) => /^\d+$/.test(s);

function readDuKien(ws: Worksheet, lech: Lech[]) {
  const cds: Omit<ChuDe, 'nd' | 'tenGon'>[] = [];
  const tuan: TuanHoc[] = [];
  let cur = 0;
  const re = /^(\d+)\.\s*(.+?)\s*\((\d+)\s*tuần\)\s*:?\s*Từ tuần\s*(\d+)\s*(?:-|–|đến)\s*tuần\s*(\d+)\s*:?\s*(\d+)\/(\d+)\/(\d+)\s*[-–]\s*(\d+)\/(\d+)\/(\d+)/i;
  for (let r = 1; r <= ws.rowCount; r++) {
    const a = cellTxt(ws, r, 1);
    if (!a) continue;
    // bảng thứ hai trong sheet (khung buổi chiều) bắt đầu lại từ chủ đề 1: dừng ở đó
    if (/^DỰ KIẾN HOẠT ĐỘNG THEO CHỦ ĐỀ/i.test(a) && cds.length) break;
    const m = a.match(re);
    if (m) {
      const so = +m[1];
      if (cds.some(c => c.so === so)) break;
      cds.push({ so, ten: m[2].trim(), soTuan: +m[3], tuanTu: +m[4], tuanDen: +m[5], tu: { d: +m[6], m: +m[7], y: +m[8] }, den: { d: +m[9], m: +m[10], y: +m[11] } });
      cur = so;
      continue;
    }
    if (isNum(a) && cur) {
      const t = { tuan: +a, chuDe: cur, thu: {} as TuanHoc['thu'] };
      for (const d of [2, 3, 4, 5, 6] as const) t.thu[d] = cellTxt(ws, r, d);
      tuan.push(t);
    }
  }
  for (const c of cds) {
    const n = tuan.filter(t => t.chuDe === c.so).length;
    if (c.tuanDen - c.tuanTu + 1 !== c.soTuan) lech.push({ muc: 'loi', noi: 'Dự kiến hoạt động', chiTiet: `Chủ đề ${c.so} ghi ${c.soTuan} tuần nhưng từ tuần ${c.tuanTu} đến tuần ${c.tuanDen} là ${c.tuanDen - c.tuanTu + 1} tuần` });
    if (n !== c.soTuan) lech.push({ muc: 'xem', noi: 'Dự kiến hoạt động', chiTiet: `Chủ đề ${c.so} (${c.ten}) có ${n} hàng tuần, tiêu đề ghi ${c.soTuan} tuần` });
  }
  return { cds, tuan };
}

function readTh(ws: Worksheet, lech: Lech[]) {
  const out = new Map<number, { tenGon: string; nd: number[] }>();
  for (let r = 1; r <= ws.rowCount; r++) {
    const a = cellTxt(ws, r, 1);
    if (!isNum(a)) continue;
    const tenGon = cellTxt(ws, r, 2), list = cellTxt(ws, r, 3), tong = cellTxt(ws, r, 4);
    const nd = nums(list);
    out.set(+a, { tenGon, nd });
    if (tong && isNum(tong) && +tong !== nd.length) lech.push({ muc: 'loi', noi: 'TH ND vào các chủ đề', chiTiet: `${tenGon}: cột Tổng ghi ${tong} nhưng đếm được ${nd.length} ND` });
    if (/\d\s+\d/.test(list)) lech.push({ muc: 'xem', noi: 'TH ND vào các chủ đề', chiTiet: `${tenGon}: thiếu dấu phẩy giữa hai số ND (“${list.match(/\d+\s+\d+/)![0]}”)` });
  }
  return out;
}

/** sheet Phiếu đánh giá trẻ: số ND → câu ND và lĩnh vực */
function readPhieu(ws: Worksheet) {
  const out = new Map<number, { ten: string; lv: LinhVuc | null }>();
  let lv: LinhVuc | null = null;
  for (let r = 1; r <= ws.rowCount; r++) {
    const a = cellTxt(ws, r, 1);
    if (/^[IVX]+\./.test(a)) { lv = linhVucOf(a); continue; }
    if (isNum(a)) { const b = cellTxt(ws, r, 2); if (b) out.set(+a, { ten: b, lv }); }
  }
  return out;
}

function readThuocDo(ws: Worksheet) {
  const out = new Map<number, { ten: string; tieuChi: string[]; cd: string; lv: LinhVuc | null }>();
  let cur: { ten: string; tieuChi: string[]; cd: string; lv: LinhVuc | null } | null = null;
  let lv: LinhVuc | null = null;
  for (let r = 1; r <= ws.rowCount; r++) {
    const a = cellTxt(ws, r, 1);
    if (/^[IVX]+\./.test(a)) { lv = linhVucOf(a); cur = null; continue; }
    if (isNum(a)) {
      cur = { ten: cellTxt(ws, r, 2), tieuChi: [], cd: cellTxt(ws, r, 4), lv };
      out.set(+a, cur);
    }
    const c = cellTxt(ws, r, 3);
    if (cur && c && !/^Thước đo$/i.test(c)) cur.tieuChi.push(c);
  }
  return out;
}

/** sheet KHGD năm học: cột I = chủ đề, cột J = số ND */
function readKhgd(ws: Worksheet) {
  const out = new Map<number, { row: number; cd: string }[]>();
  for (let r = 1; r <= ws.rowCount; r++) {
    // phần cuối sheet là bảng “Tổng số giờ học” và lịch chủ đề, không còn cột ND
    if (/^TỔNG SỐ GIỜ HỌC/i.test(cellTxt(ws, r, 1))) break;
    const j = cellTxt(ws, r, 10);
    if (!j || !/^\d+(\s*,\s*\d+)*$/.test(j)) continue;
    for (const n of nums(j)) out.set(n, [...(out.get(n) ?? []), { row: r, cd: cellTxt(ws, r, 9) }]);
  }
  return out;
}

export async function parseKhgd(buf: ArrayBuffer, tenFile: string): Promise<KhgdData> {
  const wb = await openXlsx(buf);
  const lech: Lech[] = [];
  const sDk = findSheet(wb, 'Dự kiến hoạt động');
  const sTh = findSheet(wb, 'TH ND');
  const sPh = findSheet(wb, 'Phiếu đánh giá');
  const sTd = findSheet(wb, 'Thước đo');
  const sKh = findSheet(wb, 'KHGD năm học');
  const thieu = [[sDk, 'Dự kiến hoạt động, đề tài'], [sTh, 'TH ND vào các chủ đề'], [sPh, 'Phiếu đánh giá trẻ'], [sTd, 'Thước đo']].filter(x => !x[0]).map(x => x[1]);
  if (thieu.length) throw new Error(`File này không phải file Chuẩn KHGD: thiếu sheet ${thieu.join(', ')}.`);

  const { cds, tuan } = readDuKien(sDk!, lech);
  const th = readTh(sTh!, lech);
  const ph = readPhieu(sPh!);
  const td = readThuocDo(sTd!);
  const kh = sKh ? readKhgd(sKh) : new Map<number, { row: number; cd: string }[]>();
  if (!cds.length) throw new Error('Không đọc được danh sách chủ đề ở sheet “Dự kiến hoạt động, đề tài”.');

  const chuDe: ChuDe[] = cds.map(c => ({ ...c, tenGon: th.get(c.so)?.tenGon ?? c.ten, nd: th.get(c.so)?.nd ?? [] }));
  for (const c of chuDe) if (!th.has(c.so)) lech.push({ muc: 'loi', noi: 'TH ND vào các chủ đề', chiTiet: `Không có dòng cho chủ đề ${c.so} (${c.ten})` });

  const nd: Record<number, NoiDung> = {};
  const all = new Set<number>([...ph.keys(), ...td.keys()]);
  for (const n of [...all].sort((a, b) => a - b)) {
    const p = ph.get(n), t = td.get(n);
    nd[n] = { so: n, ten: p?.ten ?? t?.ten ?? '', thuocDo: t?.tieuChi ?? [], linhVuc: p?.lv ?? t?.lv ?? null, chuDeThuocDo: t?.cd ?? '' };
  }

  // ---- đối chiếu chéo ----
  const cdOf = new Map<number, number>();
  for (const c of chuDe) for (const n of c.nd) {
    if (cdOf.has(n)) lech.push({ muc: 'loi', noi: 'TH ND vào các chủ đề', chiTiet: `ND${n} nằm ở 2 chủ đề: ${cdOf.get(n)} và ${c.so}` });
    else cdOf.set(n, c.so);
  }
  const maxNd = Math.max(100, ...all);
  for (let n = 1; n <= maxNd; n++) {
    if (!cdOf.has(n)) lech.push({ muc: 'loi', noi: 'TH ND vào các chủ đề', chiTiet: `ND${n} chưa được xếp vào chủ đề nào` });
    if (!ph.has(n)) lech.push({ muc: 'loi', noi: 'Phiếu đánh giá trẻ', chiTiet: `Thiếu ND${n}${td.get(n) ? ` (“${td.get(n)!.ten}”)` : ''}. Bảng đánh giá sẽ lấy tên ND ở sheet Thước đo.` });
    if (!td.has(n)) lech.push({ muc: 'loi', noi: 'Thước đo', chiTiet: `Thiếu ND${n}` });
  }
  const tenCd = (so: number | undefined) => (so ? chuDe.find(c => c.so === so)?.tenGon ?? `CĐ ${so}` : '—');
  for (let n = 1; n <= maxNd; n++) {
    const a = cdOf.get(n);
    if (!a) continue;
    const noi: string[] = [];
    const t = td.get(n);
    if (t?.cd) { const s = cdSet(t.cd); if (s && s !== 'tat-ca' && !s.has(a)) noi.push(`Thước đo ghi ${t.cd}`); }
    for (const k of kh.get(n) ?? []) { const s = cdSet(k.cd); if (s && s !== 'tat-ca' && !s.has(a)) noi.push(`KHGD năm học (dòng ${k.row}) ghi ${k.cd}`); }
    if (noi.length) lech.push({ muc: 'loi', noi: 'Chủ đề của ND', chiTiet: `ND${n}: sheet TH xếp vào ${tenCd(a)}, nhưng ${noi.join('; ')}` });
    const rows = kh.get(n) ?? [];
    if (rows.length > 1) lech.push({ muc: 'xem', noi: 'KHGD năm học', chiTiet: `ND${n} được ghi ở ${rows.length} dòng (${rows.map(x => x.row).join(', ')})` });
    if (sKh && !rows.length) lech.push({ muc: 'xem', noi: 'KHGD năm học', chiTiet: `Cột ND đánh giá không có ND${n}` });
  }

  const nam = (() => {
    for (const w of [sDk!, sTd!]) for (let r = 1; r <= 8; r++) { const m = cellTxt(w, r, 1).match(/(20\d\d)\s*[-–]\s*(20\d\d)/); if (m) return `${m[1]}-${m[2]}`; }
    return '';
  })();

  return { phienBan: 1, tenFile, docLuc: new Date().toISOString(), namHoc: nam, chuDe, nd, tuan, lech };
}

/** chủ đề đang làm: chủ đề đầu tiên chưa kết thúc tính tới hôm nay */
export function chuDeHienTai(d: KhgdData, hom = new Date()): ChuDe {
  const t = hom.getFullYear() * 10000 + (hom.getMonth() + 1) * 100 + hom.getDate();
  const key = (n: ChuDe['den']) => n.y * 10000 + n.m * 100 + n.d;
  return d.chuDe.find(c => key(c.den) >= t) ?? d.chuDe[d.chuDe.length - 1];
}
