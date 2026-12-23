/**
 * Kế hoạch giáo dục chủ đề — file Word ngang theo mẫu của tổ:
 * CHỦ ĐỀ n: TÊN / thời gian; I. MỤC TIÊU theo 5 lĩnh vực (chép từ sheet KHGD năm học);
 * II. MẠNG NỘI DUNG (mỗi nhánh một cột); III. MẠNG HOẠT ĐỘNG (5 lĩnh vực); chữ ký.
 * Phần "Hoạt động học" lấy đúng đề tài giờ học của chương trình (để khớp chương trình học / KH tuần / KH ngày).
 */
import type { LinhVuc, Ngay } from '../khgd/types';
import type { MucTieu } from '../khgd/chi-tiet';
import { bang, doan, goiDocx, O } from '../kho/docx-lite';
import { KET, lapTieuDe, toVang } from './trinh-bay';
import { CO_DIEN, dongKy, ngayDu } from './chung';
import type { DeTai } from './chung';

export const LV_THU_TU: LinhVuc[] = ['the-chat', 'nhan-thuc', 'ngon-ngu', 'tc-xh', 'tham-my'];
const LV_MUC: Record<LinhVuc, string> = {
  'the-chat': '1. Phát triển thể chất:', 'nhan-thuc': '2. Phát triển nhận thức:', 'ngon-ngu': '3. Phát triển ngôn ngữ:',
  'tc-xh': '4. Phát triển tình cảm và kỹ năng xã hội:', 'tham-my': '5. Phát triển thẩm mỹ:',
};
const LV_COT: Record<LinhVuc, string> = { 'the-chat': 'PTTC', 'nhan-thuc': 'PTNT', 'ngon-ngu': 'PTNN', 'tc-xh': 'PTTC - KNXH', 'tham-my': 'PTTM' };

export interface NhanhCd { ten: string; soTuan: number; noiDung: string[] }

export interface KhcdInput {
  so: number;
  tenChuDe: string;
  soTuan: number;
  tuanTu: number;
  tuanDen: number;
  tu: Ngay;
  den: Ngay;
  mucTieu: MucTieu[];
  nhanh: NhanhCd[];
  /** đề tài giờ học của cả chủ đề (đã chọn), theo thứ tự tuần */
  gioHoc: DeTai[];
  /** phần AI / cô viết thêm cho từng lĩnh vực (trò chuyện, ngoài trời, góc, chiều…), mỗi phần tử một dòng */
  hoatDongKhac: Partial<Record<LinhVuc, string[]>>;
  ngayKy: Ngay;
  nguoiThucHien: string;
  phoHieuTruong: string;
}

const LV_CUA_MA: Record<string, LinhVuc> = { TD: 'the-chat', LQVT: 'nhan-thuc', KPXH: 'nhan-thuc', KPKH: 'nhan-thuc', LQCC: 'ngon-ngu', VH: 'ngon-ngu', KNS: 'tc-xh', 'ÂN': 'tham-my', TH: 'tham-my' };
const NHOM: [string[], string][] = [
  [['TD'], '* Hoạt động PTVĐ - VĐCB:'], [['KPKH', 'KPXH'], '* HĐ KPKH – KPXH:'], [['LQVT'], '* HĐ LQVT:'],
  [['LQCC'], '* HĐ LQCC:'], [['VH'], '* HĐ LQVH:'], [['KNS'], '* Kỹ năng sống:'], [['TH'], '* HĐ Tạo hình:'], [['ÂN'], '* HĐ Âm nhạc:'],
];

/** khối "Hoạt động học" của từng lĩnh vực, chép đề tài giờ học */
export function hoatDongHoc(gioHoc: DeTai[]): Record<LinhVuc, string[]> {
  const out = Object.fromEntries(LV_THU_TU.map(l => [l, [] as string[]])) as Record<LinhVuc, string[]>;
  for (const [ma, tieuDe] of NHOM) {
    const ds = [...new Set(gioHoc.filter(g => ma.includes(g.ma)).map(g => g.deTai).filter(Boolean))];
    if (!ds.length) continue;
    const lv = LV_CUA_MA[ma[0]];
    out[lv].push(tieuDe, ...ds.map(x => `+ ${x}`));
  }
  return out;
}

export async function taoKhgdChuDe(inp: KhcdInput): Promise<ArrayBuffer> {
  const rong = 16840 - 1134 - 851;
  const S = 26;
  const p: string[] = [];
  const giu = (x: string) => x.replace('<w:pPr>', '<w:pPr><w:keepNext/>'); // tên mục không nằm trơ cuối trang
  p.push(doan(`CHỦ ĐỀ ${inp.so}: ${inp.tenChuDe.toUpperCase()}`, { bold: true, jc: 'center', after: 0, size: 30 }));
  p.push(doan(`(Thời gian thực hiện ${inp.soTuan} tuần: Từ tuần ${inp.tuanTu} đến tuần ${inp.tuanDen}: Từ ngày ${ngayDu(inp.tu)} đến ngày ${ngayDu(inp.den)})`, { italic: true, jc: 'center', after: 120 }));
  p.push(doan('I. MỤC TIÊU:', { bold: true, jc: 'left' }));
  for (const lv of LV_THU_TU) {
    p.push(giu(doan(LV_MUC[lv], { bold: true, jc: 'left', after: 0 })));
    const ds = inp.mucTieu.filter(m => m.linhVuc === lv);
    if (!ds.length) p.push(doan(`- ${CO_DIEN('mục tiêu lĩnh vực này')}`, { after: 0 }));
    for (const m of ds) p.push(doan(`- ${m.cau.replace(/\s+$/, '')}${m.nd.length ? ` (ND ${m.nd.join(', ')})` : ''}`, { after: 0 }));
  }
  p.push(giu(doan('II. MẠNG NỘI DUNG', { bold: true, jc: 'left', before: 120 })));
  const n = Math.max(1, inp.nhanh.length);
  const wN = Math.floor(rong / n);
  p.push(lapTieuDe(bang([
    inp.nhanh.map(x => ({ dong: [x.ten.toUpperCase(), `(${x.soTuan} tuần)`], bold: true, jc: 'center' as const })),
    inp.nhanh.map(x => ({ dong: x.noiDung.length ? x.noiDung : [CO_DIEN('nội dung nhánh')], dam: /^\*/ })),
  ], Array(n).fill(wN), { size: S }), 1, true));
  p.push(giu(doan('III. MẠNG HOẠT ĐỘNG', { bold: true, jc: 'left', before: 120 })));
  const hoc = hoatDongHoc(inp.gioHoc);
  const w5 = Math.floor(rong / 5);
  const cot: O[] = LV_THU_TU.map(lv => {
    const khac = inp.hoatDongKhac[lv] ?? [];
    const dong = [
      ...(hoc[lv].length ? ['1. Hoạt động học:', ...hoc[lv]] : []),
      ...(khac.length ? khac : [`${hoc[lv].length ? 2 : 1}. ${CO_DIEN('hoạt động trò chuyện, ngoài trời, góc, chiều')}`]),
    ];
    return { dong, dam: /^(\d+\.|\*)/ };
  });
  p.push(lapTieuDe(bang([LV_THU_TU.map(lv => ({ dong: [LV_COT[lv]], bold: true, jc: 'center' as const })), cot], Array(5).fill(w5), { size: S }), 1, true));
  p.push(doan('', { after: 0 }));
  p.push(bang([[
    { dong: ['', 'NGƯỜI THỰC HIỆN', '', '', '', inp.nguoiThucHien], bold: true, jc: 'center' },
    { dong: [dongKy(inp.ngayKy), 'PHÓ HIỆU TRƯỞNG', '', '', '', inp.phoHieuTruong], bold: true, jc: 'center' },
  ]], [Math.floor(rong / 2), Math.floor(rong / 2)], { vien: false }));
  return goiDocx(toVang(p.join('')) + KET, { ngang: true });
}
