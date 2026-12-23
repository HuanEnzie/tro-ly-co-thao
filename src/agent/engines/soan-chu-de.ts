/**
 * Engine soạn theo chủ đề (chạy trong trình duyệt):
 *  - soan_chuong_trinh_hoc: Chương trình học theo chủ đề (bảng phân công nhiệm vụ GV)
 *  - soan_khgd_chu_de: Kế hoạch giáo dục chủ đề
 * Dữ liệu lấy từ file Chuẩn KHGD trong kho + chương trình / file cũ của cô; tên người ký lấy từ file của cô, không bịa.
 */
import type { Program } from '../../engine/types';
import type { KhgdData, LinhVuc } from '../../khgd/types';
import type { ChiTiet } from '../../khgd/chi-tiet';
import { khongDau, layTaiLieu, luuTaiLieu, tatCaChu, tatCaTaiLieu, type TaiLieu } from '../../kho/db';
import { load, save } from '../../ui/storage';
import { CO_DIEN, tachDeTai, type DeTai } from '../../soan/chung';
import type { Sua, Thu } from '../../soan/chuong-trinh-hoc';
import type { ToolCtx } from '../tools';

type Args = Record<string, unknown>;
type Out = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? +v : NaN);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
/** AI hay gửi "\n" dạng chữ thay vì xuống dòng thật: tách cả hai */
const dongs = (s: string) => s.split(/\r?\n|\\n/).map(x => x.trimEnd()).filter(x => x.trim());
const arr = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[];

const K_DATA = 'tlct.khgd', K_CFG = 'tlct.dgCfg';

let cache: { id: string; d: KhgdData; ct: ChiTiet } | null = null;

/** file Chuẩn mới nhất trong kho → dữ liệu năm học + phần lịch / mục tiêu chi tiết */
async function chuan(): Promise<{ d: KhgdData; ct: ChiTiet; ten: string }> {
  // mọi file Excel KHGD trong kho; file tên có "Chuẩn" trước, rồi file mới nhất; file nào đọc lỗi thì thử file sau
  const ds = (await tatCaChu()).filter(t => t.loai === 'xlsx' && (t.kieu === 'khgd' || /KHGD|chu[aẩ]n/i.test(t.ten)))
    .sort((a, b) => Number(/chu[aẩ]n/i.test(b.ten)) - Number(/chu[aẩ]n/i.test(a.ten)) || b.ngay - a.ngay);
  if (!ds.length) return caiSan();
  if (cache && ds.some(f => f.id === cache!.id)) { const f = ds.find(x => x.id === cache!.id)!; return { d: cache.d, ct: cache.ct, ten: f.ten }; }
  let loi = '';
  for (const { id } of ds) {
    const f = await layTaiLieu(id);
    if (!f) continue;
    try {
      const { docChiTiet } = await import('../../khgd/chi-tiet');
      const ct = await docChiTiet(f.data);
      if (!ct.tuan.length) throw new Error('không thấy bảng "Dự kiến kế hoạch chủ đề"');
      let d = load<KhgdData>(K_DATA);
      if (!d || d.tenFile !== f.ten) { const { parseKhgd } = await import('../../khgd/parse'); d = await parseKhgd(f.data, f.ten); save(K_DATA, d); }
      cache = { id: f.id, d, ct };
      return { d, ct, ten: f.ten };
    } catch (e) { loi ||= `${f.ten}: ${(e as Error).message}`; }
  }
  console.warn('Không đọc được file Chuẩn trong kho, dùng bản cài sẵn:', loi);
  return caiSan();
}

/** kế hoạch năm học của tổ cài sẵn trong trợ lý (dựng từ file Chuẩn bằng scripts/make-khgd-nam.ts, không có tên người) */
async function caiSan(): Promise<{ d: KhgdData; ct: ChiTiet; ten: string }> {
  const m = (await import('../../data/khgd-nam.json')).default as unknown as { d: KhgdData; ct: ChiTiet };
  return { d: m.d, ct: m.ct, ten: m.d.tenFile };
}

const TEN = String.raw`(\p{Lu}\p{Ll}+(?:[ \t]+\p{Lu}\p{Ll}+){1,4})(?!\p{L})`;
/** tìm tên người ký trong các file cô đã lưu (chữ ký file cũ, file "Một số lưu ý" của tổ) */
function timTen(docs: TaiLieu[], ...res: RegExp[]): string {
  for (const t of docs.sort((a, b) => b.ngay - a.ngay)) for (const re of res) { const m = t.text.match(re); if (m) return m[1].replace(/\s+/g, ' ').trim(); }
  return '';
}
const RE_HT = [new RegExp(String.raw`(?<!PHÓ\s)HIỆU TRƯỞNG[\s/|]+${TEN}`, 'u'), new RegExp(String.raw`đ\/c\s+${TEN}\s*[-–]\s*Hiệu trưởng`, 'u')];
const RE_PHT = [new RegExp(String.raw`PHÓ HIỆU TRƯỞNG[\s/|]+${TEN}`, 'u'), new RegExp(String.raw`đ\/c\s+${TEN}\s*[-–]\s*(?:PHT|Phó hiệu trưởng)`, 'u')];
const RE_XD = [new RegExp(String.raw`NGƯỜI (?:XÂY DỰNG|THỰC HIỆN)[\s/|]+${TEN}`, 'u')];

/** chương trình (đã soạn) có các tuần của chủ đề: ưu tiên file chương trình mới nhất trong kho, rồi chương trình đang nạp */
async function chuongTrinhCua(docs: TaiLieu[], tuan: number[], dangNap: Program): Promise<{ p: Program; nguon: string } | null> {
  const phu = (p: Program | null) => !!p && tuan.every(t => p.weeks.some(w => w.tuan === t));
  const { readProgram } = await import('../../engine/checker');
  for (const t of docs.filter(x => x.kieu === 'chuong-trinh' && x.loai === 'docx').sort((a, b) => b.ngay - a.ngay)) {
    try { const p = await readProgram(t.data); if (phu(p)) return { p: p!, nguon: t.ten }; } catch { /* bỏ qua file đọc không được */ }
  }
  return phu(dangNap) ? { p: dangNap, nguon: `chương trình đang nạp (${dangNap.chuDe})` } : null;
}

/** "Thế giới thực vật- Tết và mùa xuân" → "Thế giới thực vật – Tết và mùa xuân" */
const tenCd = (s: string) => s.replace(/\s*[-–]\s+|\s+[-–]\s*/g, ' – ').replace(/\s+/g, ' ').trim();
const tenFile = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();

function layChuDe(d: KhgdData, ct: ChiTiet, a: Args) {
  const so = num(a.chu_de);
  const c = d.chuDe.find(x => x.so === so);
  if (!c) throw new Error(`Không có chủ đề ${a.chu_de ?? ''}. Các chủ đề: ${d.chuDe.map(x => `${x.so}. ${x.ten}`).join('; ')}`);
  const tuan = Array.from({ length: c.tuanDen - c.tuanTu + 1 }, (_, i) => c.tuanTu + i);
  const lich = tuan.map(t => ct.tuan.find(x => x.tuan === t) ?? { tuan: t, chuDe: c.so, chuDeLon: c.ten, nhanh: CO_DIEN('tên nhánh'), tu: null, den: null });
  return { c, tuan, lich, ten: tenCd(lich[0]?.chuDeLon || c.ten) };
}

export async function soanChuongTrinhHoc(a: Args, ctx: ToolCtx): Promise<Out> {
  const { d, ct, ten: tenChuan } = await chuan();
  const { c, lich, ten } = layChuDe(d, ct, a);
  const docs = await tatCaTaiLieu();
  const cfg = load<Record<string, string>>(K_CFG) ?? {};
  // cô A / cô B: cô nói thì dùng; không thì nối tiếp lượt đổi ca của chương trình gần nhất
  let coA: string[] = [], coB: string[] = [];
  const a1 = str(a.co_a_tuan_dau), b1 = str(a.co_b_tuan_dau);
  let nguonGv = 'cô đưa';
  if (a1 && b1) { coA = lich.map((_, i) => (i % 2 ? b1 : a1)); coB = lich.map((_, i) => (i % 2 ? a1 : b1)); }
  else {
    const cu = [...ctx.program.weeks].reverse().find(w => w.coA && w.coB && w.tuan < c.tuanTu);
    if (cu) {
      coA = lich.map(l => ((l.tuan - cu.tuan) % 2 ? cu.coB! : cu.coA!));
      coB = lich.map(l => ((l.tuan - cu.tuan) % 2 ? cu.coA! : cu.coB!));
      nguonGv = `nối tiếp phân công tuần ${cu.tuan} của ${ctx.program.chuDe}`;
    } else nguonGv = 'chưa có — để [Cô điền]';
  }
  const sua: Sua[] = arr(a.sua).map(x => ({ tuan: num(x.tuan), thu: num(x.thu) as Thu, buoi: (str(x.buoi) === 'chieu' ? 'chieu' : 'sang') as Sua['buoi'], noiDung: str(x.noi_dung) }))
    .filter(x => x.noiDung && x.thu >= 2 && x.thu <= 6);
  const amNhac: Record<number, string> = {};
  for (const x of arr(a.am_nhac)) if (/hát|vận động/i.test(str(x.kieu))) amNhac[num(x.tuan)] = /vận động/i.test(str(x.kieu)) ? 'Dạy vận động' : 'Dạy hát';
  const hieuTruong = str(a.hieu_truong) || timTen(docs, ...RE_HT);
  const nguoiXd = str(a.nguoi_xay_dung) || cfg.nguoiThucHien || timTen(docs.filter(t => t.kieu === 'chuong-trinh'), ...RE_XD);
  const { taoChuongTrinhHoc } = await import('../../soan/chuong-trinh-hoc');
  const r = await taoChuongTrinhHoc({
    truong: 'TRƯỜNG MẦM NON VÕ CƯỜNG - TRƯỜNG CHÍNH', lop: 'LỚP 5-6 TUỔI SỐ 1', tenChuDe: ten, namHoc: d.namHoc || '2026-2027',
    tuan: lich.map(l => ({ lich: l, hoc: d.tuan.find(t => t.tuan === l.tuan) ?? { tuan: l.tuan, chuDe: c.so, thu: { 2: '', 3: '', 4: '', 5: '', 6: '' } } })),
    sua, amNhac, coA, coB, ngayKy: lich[0]?.tu ?? c.tu,
    nguoiXayDung: nguoiXd || CO_DIEN('người xây dựng'), hieuTruong: hieuTruong || CO_DIEN('hiệu trưởng'),
  });
  const ghi = ct.ghiChu.filter(g => g.chuDe === c.so).map(g => g.text);
  const f = await luuTaiLieu(tenFile(`CHƯƠNG TRÌNH HỌC CĐ ${ten} - máy soạn.docx`), r.docx, 'soan');
  return {
    file: { id: f.id, ten: f.ten },
    chu_de: `${c.so}. ${ten}`, cac_tuan: lich.map(l => `Tuần ${l.tuan}: ${l.nhanh}`),
    nguoi_ky: { nguoi_xay_dung: nguoiXd || 'để [Cô điền]', hieu_truong: hieuTruong || 'để [Cô điền]', ghi_chu: 'tên lấy từ lời cô hoặc file cũ trong kho — cô xem lại' },
    nguon: `buổi sáng chép từ ${tenChuan}; buổi chiều theo khung của tổ (thứ 3 tuần lẻ HĐVS, tuần chẵn HĐLĐ)`, phan_cong_gv: nguonGv,
    ghi_chu_lich: ghi,
    can_co_quyet: r.canQuyet.slice(0, 40),
    goi_y: 'Cô nạp file này ở trang "Chương trình" để soạn KH tuần / ngày khớp đề tài.',
  };
}

const LV_KEY: Record<string, LinhVuc> = { pttc: 'the-chat', ptnt: 'nhan-thuc', ptnn: 'ngon-ngu', tcxh: 'tc-xh', pttm: 'tham-my' };

export async function soanKhgdChuDe(a: Args, ctx: ToolCtx): Promise<Out> {
  const { d, ct, ten: tenChuan } = await chuan();
  const { c, tuan, lich, ten } = layChuDe(d, ct, a);
  const docs = await tatCaTaiLieu();
  const cfg = load<Record<string, string>>(K_CFG) ?? {};
  const { mucTieuCuaChuDe } = await import('../../khgd/chi-tiet');
  const mucTieu = mucTieuCuaChuDe(ct, c.so);
  // nhánh: gộp các tuần liền nhau cùng tên
  const nhanh: { ten: string; soTuan: number; noiDung: string[] }[] = [];
  for (const l of lich) { const cuoi = nhanh[nhanh.length - 1]; if (cuoi && cuoi.ten === l.nhanh) cuoi.soTuan++; else nhanh.push({ ten: l.nhanh, soTuan: 1, noiDung: [] }); }
  // mạng nội dung: ghép theo TÊN nhánh (AI hay tự đặt nhánh khác kế hoạch năm); phần tử chuỗi thì theo thứ tự
  const goc = arr(a.mang_noi_dung as unknown) as unknown[];
  const kd = (x: string) => khongDau(x).replace(/[^a-z0-9]+/g, ' ').trim();
  const theoTen = goc.filter(x => x && typeof x === 'object') as { nhanh?: unknown; noi_dung?: unknown }[];
  const mnd = nhanh.map((n, i) => {
    if (!theoTen.length) return String(goc[i] ?? '');
    const k = kd(n.ten);
    const hit = theoTen.find(x => { const t = kd(String(x.nhanh ?? '')); return !!t && (t.includes(k) || k.includes(t)); });
    return hit ? String(hit.noi_dung ?? '') : '';
  });
  if (goc.length && mnd.some(x => !x.trim())) {
    return {
      loi: `Mạng nội dung phải theo đúng ${nhanh.length} nhánh của kế hoạch năm, chưa có nội dung cho: ${nhanh.filter((_, i) => !mnd[i].trim()).map(n => `"${n.ten}"`).join(', ')}. Gọi lại với mang_noi_dung đủ các nhánh: ${nhanh.map(n => `"${n.ten}"`).join(', ')}.`,
      cac_nhanh: nhanh.map(n => n.ten),
    };
  }
  nhanh.forEach((n, i) => {
    n.noiDung = dongs(mnd[i] ?? '')
      .filter((x, j) => !(j === 0 && /^[-*\s]*(Nhánh|Tuần)\s*\d+\s*:/i.test(x))) // AI hay chép lại tên nhánh
      .map(x => x.replace(/^\s+/, ''));
  });
  // đề tài giờ học: theo chương trình đã soạn của chủ đề (để khớp), không có thì theo file Chuẩn
  const prog = await chuongTrinhCua(docs, tuan, ctx.program);
  const gioHoc: DeTai[] = [];
  for (const t of tuan) for (const th of [2, 3, 4, 5, 6] as const) {
    const raw = prog ? prog.p.weeks.find(w => w.tuan === t)?.days[th]?.sang ?? '' : d.tuan.find(x => x.tuan === t)?.thu[th] ?? '';
    if (raw.trim()) gioHoc.push(tachDeTai(raw));
  }
  const mhd = (a.mang_hoat_dong ?? {}) as Record<string, unknown>;
  const hoatDongKhac: Partial<Record<LinhVuc, string[]>> = {};
  for (const [k, lv] of Object.entries(LV_KEY)) { const v = str(mhd[k]); if (v) hoatDongKhac[lv] = dongs(v).map(x => x.replace(/^\s+/, '')); }
  const pht = str(a.pho_hieu_truong) || cfg.phoHieuTruong || timTen(docs, ...RE_PHT);
  const nth = str(a.nguoi_thuc_hien) || cfg.nguoiThucHien || timTen(docs.filter(t => t.kieu !== 'khac'), ...RE_XD);
  const { taoKhgdChuDe } = await import('../../soan/khgd-chu-de');
  const tu = lich[0]?.tu ?? c.tu, den = lich[lich.length - 1]?.den ?? c.den;
  const buf = await taoKhgdChuDe({
    so: c.so, tenChuDe: ten, soTuan: c.soTuan, tuanTu: c.tuanTu, tuanDen: c.tuanDen, tu, den,
    mucTieu, nhanh, gioHoc, hoatDongKhac, ngayKy: tu,
    nguoiThucHien: nth || CO_DIEN('người thực hiện'), phoHieuTruong: pht || CO_DIEN('phó hiệu trưởng'),
  });
  const f = await luuTaiLieu(tenFile(`KHGD CĐ ${ten} - máy soạn.docx`), buf, 'soan');
  const canQuyet: string[] = [];
  if (!prog) canQuyet.push('Chưa có Chương trình học của chủ đề này trong kho nên giờ học lấy theo file Chuẩn (còn nhiều lựa chọn "/"). Nên soạn Chương trình học trước rồi soạn lại KHGD để khớp.');
  if (!mnd.length) canQuyet.push('Mạng nội dung đang để [Cô điền] (chưa có nội dung từng nhánh).');
  if (Object.keys(hoatDongKhac).length < 5) canQuyet.push('Mạng hoạt động: lĩnh vực nào chưa có phần trò chuyện / ngoài trời / góc / chiều thì đang để [Cô điền].');
  if (c.nd.length) {
    const coNd = new Set(mucTieu.flatMap(m => m.nd));
    const thieu = c.nd.filter(n => !coNd.has(n));
    if (thieu.length) canQuyet.push(`Sheet TH của file Chuẩn gán ND ${thieu.join(', ')} cho chủ đề này nhưng sheet KHGD năm học không ghi chủ đề ở các dòng đó — cô xem có cần thêm vào mục tiêu.`);
  }
  return {
    file: { id: f.id, ten: f.ten },
    chu_de: `${c.so}. ${ten}`, nhanh: nhanh.map(n => `${n.ten} (${n.soTuan} tuần)`),
    nguoi_ky: { nguoi_thuc_hien: nth || 'để [Cô điền]', pho_hieu_truong: pht || 'để [Cô điền]', ghi_chu: 'tên lấy từ lời cô, phần Cài đặt đánh giá hoặc file cũ trong kho — cô xem lại' },
    so_muc_tieu: mucTieu.length, nguon_muc_tieu: `sheet KHGD năm học của ${tenChuan}`,
    nguon_gio_hoc: prog ? prog.nguon : `${tenChuan} (chưa có chương trình học đã soạn)`,
    can_co_quyet: canQuyet,
  };
}

/** phần lịch tuần / nhánh / mục tiêu của kế hoạch năm (file Chuẩn trong kho hoặc bản cài sẵn) */
export async function chiTietNam(): Promise<ChiTiet> { return (await chuan()).ct; }

/** dữ liệu năm học: đã nạp ở trang Đánh giá trẻ, không có thì đọc file Chuẩn trong kho (kể cả file cô vừa đính kèm) */
export async function duLieuNam(): Promise<KhgdData> {
  const co = load<KhgdData>(K_DATA);
  try { return (await chuan()).d; } catch (e) { if (co) return co; throw e; }
}

/**
 * Chương trình có tuần cần soạn: chương trình đang nạp → file Chương trình học trong kho → tự dựng từ file Chuẩn
 * (đề tài sáng chép file Chuẩn, chiều theo khung tổ) để KH tuần / ngày vẫn soạn được.
 */
export async function chuongTrinhChoTuan(tuan: number, dangNap: Program): Promise<{ p: Program; nguon: string; canQuyet: string[] }> {
  if (dangNap.weeks.some(w => w.tuan === tuan)) return { p: dangNap, nguon: `chương trình đang nạp (${dangNap.chuDe})`, canQuyet: [] };
  const docs = await tatCaTaiLieu();
  const coSan = await chuongTrinhCua(docs, [tuan], { chuDe: '', weeks: [] });
  if (coSan) return { ...coSan, canQuyet: [] };
  const { d, ct } = await chuan();
  const c = d.chuDe.find(x => x.tuanTu <= tuan && tuan <= x.tuanDen);
  if (!c) throw new Error(`Tuần ${tuan} không thuộc chủ đề nào trong file Chuẩn (có tuần ${d.tuan[0]?.tuan}–${d.tuan[d.tuan.length - 1]?.tuan}).`);
  const { lich, ten } = layChuDe(d, ct, { chu_de: c.so });
  const { taoChuongTrinhHoc } = await import('../../soan/chuong-trinh-hoc');
  const r = await taoChuongTrinhHoc({
    truong: '', lop: '', tenChuDe: ten, namHoc: d.namHoc, coA: [], coB: [], ngayKy: c.tu, nguoiXayDung: '', hieuTruong: '',
    tuan: lich.map(l => ({ lich: l, hoc: d.tuan.find(t => t.tuan === l.tuan) ?? { tuan: l.tuan, chuDe: c.so, thu: { 2: '', 3: '', 4: '', 5: '', 6: '' } } })),
  });
  const { readProgram } = await import('../../engine/checker');
  const p = await readProgram(r.docx);
  if (!p) throw new Error('Không dựng được chương trình từ file Chuẩn.');
  p.chuDe = ten;
  p.tuChuan = true;
  return {
    p, nguon: `dựng từ file Chuẩn (chưa có Chương trình học chủ đề ${ten} — nên soạn Chương trình học trước để các bản khớp nhau)`,
    canQuyet: r.canQuyet.filter(x => x.startsWith(`Tuần ${tuan},`) || x.startsWith(`Tuần ${tuan} `)),
  };
}
