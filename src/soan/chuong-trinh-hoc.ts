/**
 * Chương trình học theo chủ đề (bảng phân công nhiệm vụ giáo viên) — file Word ngang theo mẫu của tổ:
 * tiêu đề trường / lớp / chủ đề / năm học, bảng Thứ × Buổi × các tuần, phân công Cô A / Cô B, ngày và chữ ký.
 * Buổi sáng chép đề tài trong sheet "Dự kiến hoạt động, đề tài" của file Chuẩn; buổi chiều theo khung của tổ
 * (thứ 3 tuần lẻ HĐVS, tuần chẵn HĐLĐ; cuối ngày Nêu gương - Vệ sinh - Trả trẻ; cuối tuần Văn nghệ - Nêu gương).
 */
import type { Ngay, TuanHoc } from '../khgd/types';
import { cauNhacLe, leTrongTuan } from '../engine/lich-hoc';
import type { TuanNhanh } from '../khgd/chi-tiet';
import { bang, doan, goiDocx, O } from '../kho/docx-lite';
import { KET, lapTieuDe, toVang } from './trinh-bay';
import { CO_DIEN, coNhieuLuaChon, dongKy, KIEU_AN, ngayDu, ngayNgan, tachDeTai } from './chung';

export type Thu = 2 | 3 | 4 | 5 | 6;
export const THU: Thu[] = [2, 3, 4, 5, 6];
const TEN_THU: Record<Thu, string> = { 2: 'Hai', 3: 'Ba', 4: 'Tư', 5: 'Năm', 6: 'Sáu' };
const CUOI_NGAY = '- Nêu gương - Vệ sinh - Trả trẻ';

export interface Sua { tuan: number; thu: Thu; buoi: 'sang' | 'chieu'; noiDung: string }

export interface CtInput {
  truong: string;
  lop: string;
  tenChuDe: string;
  namHoc: string;
  tuan: { lich: TuanNhanh; hoc: TuanHoc }[];
  sua?: Sua[];
  /** "Dạy hát" / "Dạy vận động" cho tiết âm nhạc từng tuần */
  amNhac?: Record<number, string>;
  coA: string[];
  coB: string[];
  ngayKy: Ngay;
  nguoiXayDung: string;
  hieuTruong: string;
}

export interface CtTuan { tuan: number; tieuDe: string[]; sang: Record<Thu, string[]>; chieu: Record<Thu, string[]> }

export function noiDungCt(inp: CtInput): { tuan: CtTuan[]; canQuyet: string[] } {
  const canQuyet: string[] = [];
  const sua = (t: number, d: Thu, b: Sua['buoi']) => inp.sua?.find(x => x.tuan === t && x.thu === d && x.buoi === b)?.noiDung.trim();
  const out: CtTuan[] = [];
  for (const { lich, hoc } of inp.tuan) {
    const t = lich.tuan;
    const tieuDe = [`Tuần ${t}`, lich.nhanh, lich.tu && lich.den ? `(từ ${ngayNgan(lich.tu)} đến ${ngayDu(lich.den)})` : `(${CO_DIEN('ngày')})`];
    const sang = {} as CtTuan['sang'], chieu = {} as CtTuan['chieu'];
    for (const d of THU) {
      const dt = tachDeTai(hoc.thu[d] ?? '');
      const s = sua(t, d, 'sang');
      let deTai = s ? s.replace(/^(PT\w*(\s*-\s*KNXH)?:\s*)?((TD|VH|ÂN|TH|LQVT|LQCC|KPXH|KPKH|KNS|Thể dục|Văn học|Âm nhạc|Tạo hình):\s*)?/i, '') : dt.deTai;
      if (dt.ma === 'ÂN' && !KIEU_AN.test(deTai)) {
        const k = inp.amNhac?.[t];
        if (k) deTai = `${k}: ${deTai}`;
        else { deTai = `${CO_DIEN('Dạy hát / Dạy vận động')}: ${deTai}`; canQuyet.push(`Tuần ${t}, thứ ${d} (Âm nhạc): cô ghi rõ Dạy hát hay Dạy vận động — KH tuần, ngày phải ghi giống vậy.`); }
      }
      if (!s && coNhieuLuaChon(deTai)) canQuyet.push(`Tuần ${t}, thứ ${d} (${dt.ten || 'đề tài'}): file Chuẩn ghi "${dt.deTai}" — cô chọn đề tài cụ thể.`);
      if (!dt.deTai && !s) canQuyet.push(`Tuần ${t}, thứ ${d}: file Chuẩn để trống đề tài buổi sáng.`);
      const dau = dt.ten ? `${dt.linhVuc}: ${dt.ten}: ` : dt.linhVuc ? `${dt.linhVuc}: ` : '';
      sang[d] = [`${dau}${deTai || CO_DIEN('đề tài')}`, '- Loại tiết: CCKT'];

      const c = sua(t, d, 'chieu');
      const vs = t % 2 === 0 ? 'HĐLĐ' : 'HĐVS';
      if (d === 2) chieu[d] = [c ? `- ${c.replace(/^-\s*/, '')}` : '- Chơi ở các góc.', CUOI_NGAY];
      if (d === 3) {
        const x = c ? c.replace(/^-\s*/, '').replace(/^(HĐVS|HĐLĐ)\s*:\s*/i, '') : CO_DIEN(vs === 'HĐVS' ? 'tên hoạt động vệ sinh' : 'tên hoạt động lao động');
        chieu[d] = [`- ${vs}: ${x}`, '- Loại tiết: CCKT', CUOI_NGAY];
      }
      if (d === 4) chieu[d] = c ? [`- ${c.replace(/^-\s*/, '')}`, '- Loại tiết: CCKT', CUOI_NGAY] : ['- Thực hiện vở chủ đề', CUOI_NGAY];
      if (d === 5) chieu[d] = [`- Củng cố kiến thức: ${c ? c.replace(/^-\s*/, '').replace(/^Củng cố kiến thức\s*:\s*/i, '') : CO_DIEN('nội dung ôn')}`, CUOI_NGAY];
      if (d === 6) chieu[d] = ['- Văn nghệ + Nêu gương cuối tuần', '- Vệ sinh - Trả trẻ'];
    }
    out.push({ tuan: t, tieuDe, sang, chieu });
    if (lich.tu && lich.den) {
      const utc = (x: { y: number; m: number; d: number }) => new Date(Date.UTC(x.y, x.m - 1, x.d));
      const tu = utc(lich.tu), thuHai = new Date(tu.getTime() - ((tu.getUTCDay() + 6) % 7) * 864e5);
      for (const n of leTrongTuan({ thuHai, tu, den: utc(lich.den) })) canQuyet.push(`Tuần ${t}: ${cauNhacLe(`thứ ${n.thu}`, n.ngay, n.le)}`);
      const so = Math.round((new Date(lich.den.y, lich.den.m - 1, lich.den.d).getTime() - new Date(lich.tu.y, lich.tu.m - 1, lich.tu.d).getTime()) / 864e5) + 1;
      if (so < 5) canQuyet.push(`Tuần ${t} chỉ học từ ${ngayNgan(lich.tu)} đến ${ngayDu(lich.den)} (${so} ngày) — cô xem các thứ còn lại.`);
    }
  }
  return { tuan: out, canQuyet };
}

export async function taoChuongTrinhHoc(inp: CtInput): Promise<{ docx: ArrayBuffer; canQuyet: string[] }> {
  const { tuan, canQuyet } = noiDungCt(inp);
  const n = tuan.length;
  const rong = 16838 - 1134 - 851;
  const wThu = 850, wBuoi = 900, wTuan = Math.floor((rong - wThu - wBuoi) / n);
  const widths = [wThu, wBuoi, ...Array(n).fill(wTuan)];
  const S = 26;
  const rows: O[][] = [
    [{ dong: ['Thứ'], vMerge: 'restart', bold: true, jc: 'center', vAlign: 'center' }, { dong: ['Buổi'], vMerge: 'restart', bold: true, jc: 'center', vAlign: 'center' }, { dong: ['Nội dung hoạt động'], span: n, bold: true, jc: 'center' }],
    [{ dong: [], vMerge: 'continue' }, { dong: [], vMerge: 'continue' }, ...tuan.map(w => ({ dong: w.tieuDe, bold: true, jc: 'center' as const }))],
  ];
  for (const d of THU) {
    rows.push([{ dong: [TEN_THU[d]], vMerge: 'restart', bold: true, jc: 'center', vAlign: 'center' }, { dong: ['Sáng'], jc: 'center', vAlign: 'center' }, ...tuan.map(w => ({ dong: w.sang[d] }))]);
    rows.push([{ dong: [], vMerge: 'continue' }, { dong: ['Chiều'], jc: 'center', vAlign: 'center' }, ...tuan.map(w => ({ dong: w.chieu[d] }))]);
  }
  rows.push([{ dong: ['Phân công GV'], vMerge: 'restart', bold: true, jc: 'center', vAlign: 'center' }, { dong: ['Cô A'], jc: 'center' }, ...tuan.map((_, i) => ({ dong: [inp.coA[i] ?? CO_DIEN('tên cô A')], jc: 'center' as const }))]);
  rows.push([{ dong: [], vMerge: 'continue' }, { dong: ['Cô B'], jc: 'center' }, ...tuan.map((_, i) => ({ dong: [inp.coB[i] ?? CO_DIEN('tên cô B')], jc: 'center' as const }))]);

  const body = [
    doan(inp.truong, { bold: true, jc: 'left', after: 0 }),
    doan(inp.lop, { bold: true, jc: 'left', after: 0, left: 1134 }),
    doan(`CHƯƠNG TRÌNH HỌC: CHỦ ĐỀ ${inp.tenChuDe.toUpperCase()}`, { bold: true, jc: 'center', after: 0, size: 30 }),
    doan(`NĂM HỌC ${inp.namHoc}`, { bold: true, jc: 'center', after: 120 }),
    lapTieuDe(bang(rows, widths, { size: S }), 2),
    doan(dongKy(inp.ngayKy), { italic: true, jc: 'right', before: 120 }),
    bang([[
      { dong: ['NGƯỜI XÂY DỰNG', '', '', '', inp.nguoiXayDung], bold: true, jc: 'center' },
      { dong: ['HIỆU TRƯỞNG', '', '', '', inp.hieuTruong], bold: true, jc: 'center' },
    ]], [Math.floor(rong / 2), Math.floor(rong / 2)], { vien: false }),
  ].join('');
  return { docx: await goiDocx(toVang(body) + KET, { ngang: true }), canQuyet };
}
