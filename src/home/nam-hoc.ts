/** Lịch cả năm cho trang chủ: hôm nay học gì, vòng 35 tuần. Dữ liệu rút từ file Chuẩn (scripts/nam-hoc-trang-chu.ts). */
import J from './nam-hoc.json';

export interface TuanGon { t: number; c: number; n: string; a: string; b: string; h: (string[] | null)[] }
export const TUAN = J.tuan as TuanGon[];
export const CHU_DE = J.cd;
export const THU_TEN = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu'];
export const LV: Record<string, [string, string]> = { pttc: ['Thể chất', '#ff9b45'], ptnt: ['Nhận thức', '#6fbdf0'], ptnn: ['Ngôn ngữ', '#ff8fa3'], pttm: ['Thẩm mĩ', '#ffd24a'], tcxh: ['Tình cảm xã hội', '#7fd08d'] };

/** màu 10 chủ đề trên vòng năm học, hai chủ đề kề nhau luôn khác hẳn nhau */
export const MAU_CD = ['#ffd24a', '#ff8fa3', '#7fd08d', '#6fbdf0', '#ff9b45', '#a5e08a', '#ff7468', '#7ddfe0', '#ffc2cc', '#c9b8ff'];

export const ngay = (iso: string, them = 0) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d + them); };
export const gon = (x: Date) => `${x.getDate()}/${x.getMonth() + 1}`;
export const khoang = (t: TuanGon) => `${gon(ngay(t.a))} – ${gon(ngay(t.b))}`;

export interface ToHomNay { tuan: number; thu: string; ngay: string; khoang: string; loai: string; ten: string; lv: (string | null)[]; laHomNay: boolean }
export interface VongNam { tuan: { t: number; c: number; goc: number; ngay: number[] }[]; soan: TuanGon; nay: number }

/** tuần đang học (cuối tuần, kỳ nghỉ: tuần kế tiếp; hết năm: tuần cuối) */
export function viTri(now = new Date()) {
  const n = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const i = TUAN.findIndex(t => n <= ngay(t.b)); return i < 0 ? TUAN.length - 1 : i;
}
/** tờ kế hoạch của hôm nay; `them` = 1 là ngày đầu của tuần kế tiếp */
export function homNay(now = new Date(), them = 0): ToHomNay {
  const t = TUAN[Math.min(viTri(now) + them, TUAN.length - 1)], n = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const k = Math.round((n.getTime() - ngay(t.a).getTime()) / 864e5), co = k >= 0 && k < 5 && !!t.h[k], j = co ? k : t.h.findIndex(Boolean), h = t.h[j]!;
  return { tuan: t.t, thu: THU_TEN[j], ngay: gon(ngay(t.a, j)), khoang: khoang(t), loai: h[1] || LV[h[0]]?.[0] || '', ten: h[2], lv: t.h.map(x => (x ? LV[x[0]]?.[1] ?? null : null)), laHomNay: co };
}
/** góc của từng tuần trên vòng tròn; giữa hai chủ đề có một khe nhỏ */
export function vongNam(now = new Date()): VongNam {
  const khe = 0.45, tong = TUAN.length + CHU_DE.length * khe; let g = 0, c = TUAN[0].c; const i = viTri(now);
  const tuan = TUAN.map(t => { if (t.c !== c) { g += khe; c = t.c; } const goc = (g / tong) * Math.PI * 2; g += 1; return { t: t.t, c: t.c, goc, ngay: t.h.map((x, d) => (x ? d : -1)).filter(d => d >= 0) }; });
  return { tuan, soan: TUAN[Math.min(i + 1, TUAN.length - 1)], nay: TUAN[i].t };
}
