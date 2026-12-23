/**
 * Lịch 35 tuần thực học 2026–2027 và ngày nghỉ lễ, để đối chiếu ngày tháng khi chương trình gõ nhầm.
 * Nguồn: bảng "Dự kiến kế hoạch chủ đề" của file Chuẩn (nghỉ giữa kỳ sau tuần 18, nghỉ Tết 04/02 – 12/02/2027).
 * Máy chỉ NÊU ngày trùng lễ để cô quyết, không tự đổi lịch.
 */
import { expectedYear } from './text';

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
export const fmtUtc = (d: Date) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
const thuHai = (d: Date) => d.getUTCDay() === 1;

/** thứ Hai của tuần thực học thứ t (1–35) */
export function thuHaiTuan(t: number): Date | null {
  if (!Number.isInteger(t) || t < 1 || t > 35) return null;
  return new Date(Date.UTC(2026, 8, 7) + ((t - 1) + (t >= 19 ? 1 : 0) + (t >= 22 ? 1 : 0)) * 7 * DAY);
}

export interface KhoangTuan {
  /** thứ Hai của tuần */
  thuHai: Date;
  /** ngày học đầu và cuối (tuần Tết có thể chỉ học đến thứ Tư) */
  tu: Date;
  den: Date;
  /** chương trình gõ ngày sai: câu nhắc cô */
  lech?: string;
}

const ngayTrong = (s: string, re: RegExp): Date | null => {
  const m = s.match(re);
  if (!m) return null;
  const d = new Date(Date.UTC(expectedYear(+m[2]), +m[2] - 1, +m[1]));
  return d.getUTCDate() === +m[1] ? d : null;
};

/**
 * "(từ 23/11 đến 27/11/ 2026)" → ngày của tuần. Ngày đầu phải là thứ Hai; không phải (cô gõ nhầm tháng, vd tuần 19 “18/11”)
 * thì lấy theo lịch 35 tuần và báo lại.
 */
export function khoangTuan(khoang: string, tuan: number): KhoangTuan | null {
  const ghi = ngayTrong(khoang, /từ\s*(?:ngày\s*)?(\d{1,2})\s*\/\s*(\d{1,2})/i);
  const cuoi = ngayTrong(khoang, /đến\s*(?:ngày\s*)?(\d{1,2})\s*\/\s*(\d{1,2})/i);
  const nam = thuHaiTuan(tuan);
  let hai: Date, tu: Date, lech: string | undefined;
  if (ghi && thuHai(ghi)) { hai = ghi; tu = ghi; }
  else if (!nam) return null;
  else if (ghi && ghi > nam && ghi.getTime() < nam.getTime() + 5 * DAY && (!cuoi || cuoi >= ghi)) { hai = nam; tu = ghi; } // tuần học muộn vài ngày
  else {
    hai = nam; tu = nam;
    lech = `Chương trình tuần ${tuan} ghi “${khoang.replace(/[()]/g, '').replace(/\s+/g, ' ').trim() || 'trống'}” chưa đúng ngày; em lấy theo kế hoạch năm: từ ${fmtUtc(nam)}. Cô sửa lại trong file chương trình.`;
  }
  const het = new Date(hai.getTime() + 4 * DAY);
  const den = cuoi && !lech && cuoi >= tu && cuoi <= het ? cuoi : het;
  return { thuHai: hai, tu, den, lech };
}

const LE: [tu: string, den: string, ten: string][] = [
  ['2026-09-02', '2026-09-02', 'Quốc khánh 2/9'],
  ['2027-01-01', '2027-01-01', 'Tết Dương lịch'],
  ['2027-02-04', '2027-02-12', 'nghỉ Tết Nguyên đán'],
  ['2027-04-16', '2027-04-16', 'Giỗ Tổ Hùng Vương (10/3 âm lịch)'],
  ['2027-04-30', '2027-04-30', 'ngày Giải phóng miền Nam 30/4'],
  ['2027-05-01', '2027-05-01', 'Quốc tế Lao động 1/5'],
  ['2027-05-03', '2027-05-03', 'ngày có thể nghỉ bù 1/5 (1/5/2027 là thứ Bảy)'],
];

/** ngày lễ trùng ngày này (rỗng = ngày thường); nhận "01/01/2027" hoặc Date (UTC) */
export function ngayLe(d: Date | string): string {
  let iso: string;
  if (typeof d === 'string') {
    const m = d.match(/(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})/);
    if (!m) return '';
    iso = `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  } else iso = d.toISOString().slice(0, 10);
  return LE.find(([a, b]) => a <= iso && iso <= b)?.[2] ?? '';
}

export const cauNhacLe = (thu: string, ngay: string, le: string) => `${thu} ${ngay} trùng ${le}: cô quyết nghỉ hay dạy bù, em chưa đổi lịch.`;

/** các ngày trùng lễ trong một tuần học (thứ 2–6), để nhắc cô */
export function leTrongTuan(k: Pick<KhoangTuan, 'thuHai' | 'tu' | 'den'>): { thu: number; ngay: string; le: string }[] {
  return [2, 3, 4, 5, 6].flatMap(thu => {
    const d = new Date(k.thuHai.getTime() + (thu - 2) * DAY);
    const le = d >= k.tu && d <= k.den ? ngayLe(d) : '';
    return le ? [{ thu, ngay: fmtUtc(d), le }] : [];
  });
}
