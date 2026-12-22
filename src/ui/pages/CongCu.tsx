import { Icon, type IconId } from '../Icons';
import { href, type RouteId } from '../router';
import { useSession } from '../session';

const DS: { id: RouteId; ten: string; mo: string }[] = [
  { id: 'soat', ten: 'Soát giáo án', mo: 'Tìm lỗi lệch chương trình, sai ngày, chính tả, dấu câu rồi tải bản đã sửa.' },
  { id: 'soan', ten: 'Soạn kế hoạch', mo: 'Chọn tuần, chọn loại hồ sơ. Có thể dựng khung nhanh không cần AI.' },
  { id: 'danh-gia', ten: 'Đánh giá trẻ', mo: 'Bảng đánh giá cuối chủ đề và bảng bổ sung cho trẻ chưa đạt.' },
  { id: 'slide', ten: 'Làm slide', mo: 'Slide PowerPoint cho một tiết, chọn hình và sửa chữ trước khi tải.' },
  { id: 'chuong-trinh', ten: 'Chương trình', mo: 'Xem và nạp chương trình học dùng để đối chiếu giáo án.' },
];

export default function CongCu() {
  const { items } = useSession();
  return (
    <div className="trang">
      <header className="trang-dau"><h1>Công cụ</h1><p>Làm từng việc theo bước, không cần nhắn cho trợ lý.</p></header>
      <ul className="cc">
        {DS.map(x => (
          <li key={x.id}><a href={href(x.id)}><Icon id={x.id as IconId} size={26} /><span><b>{x.ten}</b><span>{x.mo}</span></span>{x.id === 'soat' && items.length > 0 && <em>{items.length} file đang mở</em>}</a></li>
        ))}
      </ul>
    </div>
  );
}
