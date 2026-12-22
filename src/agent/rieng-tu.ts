/** Chặn dữ liệu riêng của trẻ và phụ huynh trước khi chữ trong file được gửi cho AI. Chạy trong trình duyệt, không nhờ AI đoán. */
const SO = /(?<!\d)(?:\+?84|0)(?:[ .-]?\d){8,10}(?!\d)|(?<!\d)\d{12}(?!\d)/g;

/** file là danh sách trẻ / phụ huynh: trợ lý chỉ được biết tên file, không được đọc */
export function laDanhSachTre(t: { loai: string; kieu: string; text: string }): boolean {
  if (t.kieu.startsWith('danh-gia')) return true;
  if (t.kieu === 'khgd') return false;
  const hoTen = /họ\s*(và|&)?\s*tên/i.test(t.text);
  if (hoTen && t.loai === 'xlsx') return true;
  if (hoTen && /ngày\s*(tháng\s*năm\s*)?sinh|phụ huynh|họ\s*(và\s*)?tên\s*(bố|mẹ|cha)|cccd|căn cước/i.test(t.text)) return true;
  return (t.text.match(SO) ?? []).length >= 5;
}
/** che số điện thoại, số căn cước lẻ còn sót trong chữ */
export const cheSo = (s: string) => s.replace(SO, '[đã che số]');
