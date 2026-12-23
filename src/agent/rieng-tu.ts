/** Chặn dữ liệu riêng của trẻ và phụ huynh trước khi chữ trong file được gửi cho AI. Chạy trong trình duyệt, không nhờ AI đoán. */
const SO = /(?<!\d)(?:\+?84|0)(?:[ .-]?\d){8,10}(?!\d)|(?<!\d)\d{12}(?!\d)/g;

const HO = 'Nguyễn|Trần|Lê|Phạm|Hoàng|Huỳnh|Phan|Vũ|Võ|Đặng|Bùi|Đỗ|Hồ|Ngô|Dương|Lý|Đào|Đinh|Trịnh|Mai|Lương|Cao|Tạ|Hà|Chu|Đoàn|Lưu|Tô|Vương|Từ|Triệu';
/** một ô / một dòng chỉ có họ tên người */
const O_TEN = new RegExp(`(?:^|[|\\t;])\\s*(?:\\d+[.)]?\\s+)?((?:${HO}|${HO.toUpperCase()})(?:\\s+\\p{Lu}\\p{L}*){1,4})\\s*(?=$|[|\\t;])`, 'gmu');

/** file là danh sách trẻ / phụ huynh: trợ lý chỉ được biết tên file, không được đọc */
export function laDanhSachTre(t: { loai: string; kieu: string; text: string }): boolean {
  if (t.kieu.startsWith('danh-gia')) return true;
  if (t.kieu === 'khgd') return false;
  const hoTen = /họ\s*(và|&)?\s*tên/i.test(t.text);
  if (hoTen && t.loai === 'xlsx') return true;
  if (hoTen && /ngày\s*(tháng\s*năm\s*)?sinh|phụ huynh|họ\s*(và\s*)?tên\s*(bố|mẹ|cha)|cccd|căn cước/i.test(t.text)) return true;
  if ((t.text.match(SO) ?? []).length >= 5) return true;
  // danh sách không có dòng tiêu đề “Họ tên”: nhiều ô chỉ ghi họ tên người
  return new Set([...t.text.normalize('NFC').matchAll(O_TEN)].map(m => m[1])).size >= 8;
}
/** che số điện thoại, số căn cước lẻ còn sót trong chữ */
export const cheSo = (s: string) => s.replace(SO, '[đã che số]');

/** đổi mọi chữ nằm trong một object (giữ nguyên khoá và cấu trúc) */
export function doiChu<T>(x: T, f: (s: string) => string): T {
  if (typeof x === 'string') return f(x) as T;
  if (Array.isArray(x)) return x.map(v => doiChu(v, f)) as T;
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, doiChu(v, f)])) as T;
  return x;
}

/**
 * Tên các cháu trong danh sách lớp đã lưu được thay bằng “[trẻ 5]” trước khi gửi, và đổi lại tên thật khi nhận về:
 * AI không biết tên, cô vẫn thấy tên thật trong câu trả lời và trong file.
 */
export function cheTen(ds: string[]) {
  const ten = ds.map(t => t.normalize('NFC').replace(/\s+/g, ' ').trim());
  const theoDai = ten.map((t, i) => ({ t, i })).filter(x => x.t.split(' ').length > 1).sort((a, b) => b.t.length - a.t.length);
  const re = theoDai.length ? new RegExp(`(?<!\\p{L})(?:${theoDai.map(x => x.t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|')})(?!\\p{L})`, 'giu') : null;
  const so = new Map(theoDai.map(x => [x.t.toLowerCase(), x.i + 1]));
  return {
    che: (s: string) => (re ? s.normalize('NFC').replace(re, m => `[trẻ ${so.get(m.replace(/\s+/g, ' ').toLowerCase())}]`) : s),
    mo: (s: string) => s.replace(/\[trẻ (\d+)\]/g, (m, n: string) => ten[+n - 1] ?? m),
  };
}
