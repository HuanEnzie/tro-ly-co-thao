/** dữ liệu đọc từ file “Chuẩn-5T.KHGD + Phiếu ĐG…” của tổ (6 sheet) */

export interface Ngay { d: number; m: number; y: number }

export interface ChuDe {
  /** số thứ tự chủ đề trong năm (1–10) */
  so: number;
  /** tên đầy đủ theo sheet “Dự kiến hoạt động, đề tài”, ví dụ “Nước & Hiện tượng tự nhiên” */
  ten: string;
  /** tên viết gọn ở sheet “TH ND vào các chủ đề”, ví dụ “HTTN” */
  tenGon: string;
  soTuan: number;
  tuanTu: number;
  tuanDen: number;
  tu: Ngay;
  den: Ngay;
  /** số ND đánh giá của chủ đề, đúng thứ tự trong sheet TH */
  nd: number[];
}

export type LinhVuc = 'the-chat' | 'nhan-thuc' | 'ngon-ngu' | 'tc-xh' | 'tham-my';

export interface NoiDung {
  so: number;
  /** câu ND trong sheet “Phiếu đánh giá trẻ” (thiếu thì lấy tên ở sheet “Thước đo”) */
  ten: string;
  /** các tiêu chí ở sheet “Thước đo” */
  thuocDo: string[];
  linhVuc: LinhVuc | null;
  /** chủ đề ghi ở cột “Thời gian/ Chủ đề thực hiện” của sheet Thước đo (viết gọn) */
  chuDeThuocDo: string;
}

export interface TuanHoc {
  tuan: number;
  chuDe: number;
  /** đề tài giờ học buổi sáng, thứ 2 → thứ 6 */
  thu: Record<2 | 3 | 4 | 5 | 6, string>;
}

export interface Lech {
  /** 'loi' = chắc chắn sai lệch, 'xem' = có thể đúng ý, cô xem lại */
  muc: 'loi' | 'xem';
  noi: string;
  chiTiet: string;
}

export interface KhgdData {
  phienBan: 1;
  tenFile: string;
  docLuc: string;
  namHoc: string;
  chuDe: ChuDe[];
  nd: Record<number, NoiDung>;
  tuan: TuanHoc[];
  lech: Lech[];
}

export const LINH_VUC_TEN: Record<LinhVuc, string> = {
  'the-chat': 'Thể chất', 'nhan-thuc': 'Nhận thức', 'ngon-ngu': 'Ngôn ngữ', 'tc-xh': 'TC-KNXH', 'tham-my': 'Thẩm mĩ',
};

export const fmtNgay = (n: Ngay) => `${n.d}/${n.m}/${n.y}`;
