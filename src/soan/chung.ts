/** phần dùng chung cho các engine soạn theo mẫu của tổ */
import type { Ngay } from '../khgd/types';

/** mã môn trong file Chuẩn → [lĩnh vực, tên môn ghi trong chương trình] */
export const MON: Record<string, [string, string]> = {
  TD: ['PTTC', 'Thể dục'], VH: ['PTNN', 'Văn học'], 'ÂN': ['PTTM', 'Âm nhạc'], TH: ['PTTM', 'Tạo hình'],
  LQVT: ['PTNT', 'LQVT'], LQCC: ['PTNN', 'LQCC'], KPXH: ['PTNT', 'KPXH'], KPKH: ['PTNT', 'KPKH'], KNS: ['PTTC-KNXH', 'KNS'],
};

const TEN_MA: Record<string, string> = { 'thể dục': 'TD', 'văn học': 'VH', 'âm nhạc': 'ÂN', 'tạo hình': 'TH' };

export interface DeTai {
  /** PTTC, PTNT, PTNN, PTTC-KNXH, PTTM */
  linhVuc: string;
  /** mã môn: TD, VH, ÂN, TH, LQVT, LQCC, KPXH, KPKH, KNS (rỗng nếu không nhận ra) */
  ma: string;
  ten: string;
  /** phần đề tài, chép nguyên văn */
  deTai: string;
}

/** "PTNN: VH: Thơ: Họ rau/ Cây dừa…" → { linhVuc: PTNN, ma: VH, ten: Văn học, deTai: "Thơ: Họ rau/ Cây dừa…" } */
export function tachDeTai(raw: string): DeTai {
  // chỉ lấy dòng đề tài (bỏ "- Loại tiết: …" ở dòng sau)
  let s = raw.normalize('NFC').split(/\n|\s-\s*Loại tiết/)[0].replace(/\s+/g, ' ').trim();
  let lv = '';
  const mLv = s.match(/^(PT\s*TC\s*[-–]\s*KNXH|PTTC|PTNT|PTNN|PTTM)\s*:\s*/i);
  if (mLv) { lv = mLv[1].toUpperCase().replace(/\s/g, '').replace('–', '-'); s = s.slice(mLv[0].length); }
  const mMa = s.match(/^(TD|VH|ÂN|TH|LQVT|LQCC|KPXH|KPKH|KNS|Thể dục|Văn học|Âm nhạc|Tạo hình)\s*:\s*/i);
  if (!mMa) return { linhVuc: lv, ma: '', ten: '', deTai: s };
  const ma = TEN_MA[mMa[1].toLowerCase()] ?? mMa[1].toUpperCase();
  const [lv2, ten] = MON[ma];
  return { linhVuc: lv || lv2, ma, ten, deTai: s.slice(mMa[0].length).trim() };
}

export const coNhieuLuaChon = (deTai: string) => /\/|…|\.\.\./.test(deTai);
export const KIEU_AN = /^(Dạy hát|Dạy vận động|DH|DVĐ|Nghe hát|Biểu diễn)/i;

export const fmt2 = (n: number) => String(n).padStart(2, '0');
export const ngayNgan = (n: Ngay) => `${fmt2(n.d)}/${fmt2(n.m)}`;
export const ngayDu = (n: Ngay) => `${fmt2(n.d)}/${fmt2(n.m)}/${n.y}`;
export const dongKy = (n: Ngay) => `Võ Cường, ngày ${fmt2(n.d)} tháng ${fmt2(n.m)} năm ${n.y}`;

export const CO_DIEN = (gi: string) => `[Cô điền: ${gi}]`;
