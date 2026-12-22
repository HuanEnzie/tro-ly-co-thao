/**
 * Lịch cả năm học cho giao diện: tuần nào đang học, nhánh gì, đề tài từng ngày.
 * Lấy từ file Chuẩn (bản cô nạp hoặc bản cài sẵn), chỉ rút gọn để HIỂN THỊ, không đổi dữ liệu gốc.
 */
import type { ChiTiet } from './chi-tiet';
import type { KhgdData, Ngay } from './types';

export type Thu = 2 | 3 | 4 | 5 | 6;
export const THU: Thu[] = [2, 3, 4, 5, 6];
export const THU_TEN: Record<Thu, string> = { 2: 'Thứ Hai', 3: 'Thứ Ba', 4: 'Thứ Tư', 5: 'Thứ Năm', 6: 'Thứ Sáu' };

export interface TuanLich {
  tuan: number;
  /** số chủ đề 1–10 */
  so: number;
  tenCd: string;
  nhanh: string;
  tu: Date;
  den: Date;
  cdTu: number;
  cdDen: number;
  thu: Record<Thu, string>;
}

export type Lv = 'pttc' | 'ptnt' | 'ptnn' | 'pttm' | 'tcxh';
export const LV_TEN: Record<Lv, string> = { pttc: 'Thể chất', ptnt: 'Nhận thức', ptnn: 'Ngôn ngữ', pttm: 'Thẩm mĩ', tcxh: 'Tình cảm xã hội' };

const d = (n: Ngay) => new Date(n.y, n.m - 1, n.d);
const gon = (s: string) => s.replace(/\s*[-–]\s+|\s+[-–]\s*/g, ' – ').replace(/\s+/g, ' ').trim();

export function dungLich(k: KhgdData, ct: ChiTiet): TuanLich[] {
  return ct.tuan.flatMap(t => {
    const c = k.chuDe.find(x => x.so === t.chuDe), h = k.tuan.find(x => x.tuan === t.tuan);
    if (!c || !h || !t.tu || !t.den) return [];
    return [{ tuan: t.tuan, so: c.so, tenCd: gon(t.chuDeLon || c.ten), nhanh: gon(t.nhanh), tu: d(t.tu), den: d(t.den), cdTu: c.tuanTu, cdDen: c.tuanDen, thu: h.thu }];
  }).sort((a, b) => a.tuan - b.tuan);
}

const DAY = 86_400_000;
const dauNgay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate());

/** tuần cô cần nhìn hôm nay: đang trong tuần thì tuần đó; thứ Bảy, Chủ nhật, kỳ nghỉ thì tuần học kế tiếp */
export function tuanHienTai(ds: TuanLich[], now = new Date()): TuanLich | null {
  const n = dauNgay(now);
  return ds.find(t => n <= t.den) ?? ds[ds.length - 1] ?? null;
}
/** thứ (2–6) của hôm nay nếu hôm nay nằm trong tuần này */
export function thuHomNay(t: TuanLich, now = new Date()): Thu | null {
  const n = dauNgay(now), w = n.getDay() + 1;
  return n >= t.tu && n <= t.den && w >= 2 && w <= 6 ? (w as Thu) : null;
}
/** ngày của một thứ trong tuần; null nếu hôm đó nghỉ (vd tuần Tết chỉ học 3 ngày) */
export function ngayCua(t: TuanLich, thu: Thu): Date | null {
  const x = new Date(t.tu.getFullYear(), t.tu.getMonth(), t.tu.getDate() + (thu - (t.tu.getDay() + 1)));
  return x < t.tu || x > t.den ? null : x;
}
export const cachNgay = (a: Date, b: Date) => Math.round((dauNgay(a).getTime() - dauNgay(b).getTime()) / DAY);
export const ngayGon = (x: Date) => `${x.getDate()}/${x.getMonth() + 1}`;

const MA_LV: [RegExp, Lv][] = [
  [/^PTTC\s*[-–]?\s*KN\s*XH\b|^PTTC\s*[-–]\s*KNXH|^TC\s*[-–]?\s*KNXH|^PTTCXH|^TCXH|^PT\s*TC\s*[-–]?\s*XH/i, 'tcxh'], [/^PTTC\b/i, 'pttc'], [/^PTNT\b/i, 'ptnt'], [/^PTNN\b/i, 'ptnn'], [/^PTTM\b/i, 'pttm'],
];
const MA_LOAI: [RegExp, string, Lv][] = [
  [/^(TD|Thể dục)\s*:/i, 'Thể dục', 'pttc'], [/^(ÂN|Âm nhạc)\s*:/i, 'Âm nhạc', 'pttm'], [/^(TH|Tạo hình)\s*:/i, 'Tạo hình', 'pttm'],
  [/^(LQVT|Toán)\s*:/i, 'Làm quen với toán', 'ptnt'], [/^LQCC\s*:/i, 'Làm quen chữ cái', 'ptnn'], [/^KPKH\s*:/i, 'Khám phá khoa học', 'ptnt'], [/^KPXH\s*:/i, 'Khám phá xã hội', 'ptnt'],
  [/^KNS\s*:/i, 'Kĩ năng sống', 'tcxh'], [/^(VH|Văn học)\s*:/i, 'Văn học', 'ptnn'],
];

export interface DeTaiGon { lv: Lv | null; loai: string; ten: string; khac: string[] }

/** "PTTC: TD: Lăn bóng…/Chạy nhanh…" → lĩnh vực, loại tiết, đề tài đầu và các lựa chọn còn lại (chỉ để hiển thị) */
export function deTaiGon(raw: string): DeTaiGon {
  let s = raw.split('\n').map(x => x.replace(/^[-+•\s]+/, '').trim()).filter(Boolean)[0] ?? '';
  let lv: Lv | null = null, loai = '';
  for (let k = 0; k < 4; k++) {
    const a = MA_LV.find(([re]) => re.test(s));
    if (a && s.includes(':')) { lv ??= a[1]; s = s.slice(s.indexOf(':') + 1).trim(); continue; }
    const b = MA_LOAI.find(([re]) => re.test(s));
    if (b) { loai = b[1]; lv ??= b[2]; s = s.replace(b[0], '').trim(); continue; }
    const c = s.match(/^(Thơ|Truyện|Đồng dao|Ca dao)\s*:\s*/i);
    if (c) { loai = c[1][0].toUpperCase() + c[1].slice(1).toLowerCase(); lv ??= 'ptnn'; s = s.slice(c[0].length); continue; }
    break;
  }
  const ds = s.split(/\s*\/\s*(?!\d)|\s*;\s*/).map(x => x.replace(/[\s.…]+$/, '').trim()).filter(Boolean);
  const hoa = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  return { lv, loai, ten: hoa(ds[0] ?? ''), khac: ds.slice(1).map(hoa) };
}
