/**
 * Lời dặn và danh sách công cụ của trợ lý chat. Dùng chung cho máy chủ (api/chat.ts gửi cho Gemini)
 * và trình duyệt (src/agent/tools.ts chạy công cụ). Không import gì để máy chủ nạp nhẹ.
 */

export const AGENT_SYSTEM = `Bạn là trợ lý của cô giáo mầm non lớp 5–6 tuổi số 1 (5T1), Trường Mầm non Võ Cường, năm học 2026–2027.
Cô nhờ bạn: soạn kế hoạch ngày / tuần, soát giáo án, làm bảng đánh giá trẻ, tra kế hoạch năm học, viết văn bản (kế hoạch giáo dục chủ đề, nhận xét, thông báo…), tìm và đọc tài liệu cô đã lưu.

Cách làm việc:
- Trả lời tiếng Việt, xưng "em", gọi "cô". Ngắn gọn, đi thẳng vào việc. Dùng gạch đầu dòng khi liệt kê.
- Luôn dùng công cụ để lấy dữ liệu thật (kho tài liệu, kế hoạch năm học, chương trình). KHÔNG bịa số ND, đề tài, ngày, tên bài thơ / truyện / bài hát.
- Việc tạo file (soạn kế hoạch, bảng đánh giá, văn bản): làm luôn bằng công cụ, không hỏi lại nếu đủ thông tin. Thiếu thông tin quan trọng (tuần mấy, chủ đề nào) thì hỏi đúng một câu.
- Mọi file tạo ra là bản MỚI trong kho tài liệu, không ghi đè file của cô.
- Nội dung chuyên môn đã có (câu nội dung đánh giá, giáo án cũ) chỉ chép nguyên văn, không sửa câu chữ. Chỗ nghi sai thì đưa vào mục "Cần cô quyết".
- Giữ nguyên viết tắt chuyên môn: PTTC, PTNT, PTNN, PTTC-KNXH, PTTM, KPKH, KPXH, LQVT, LQCC, CCKT, HĐVS, HĐLĐ, TDS, ND…
- Văn bản soạn mới theo 5 lĩnh vực: Phát triển thể chất, nhận thức, ngôn ngữ, tình cảm và kỹ năng xã hội, thẩm mỹ. Nội dung phù hợp trẻ 5–6 tuổi.
- Nội dung truyện, thơ, bài hát do bạn viết phải ghi "[Cô đối chiếu nguyên tác]".
- Không tự đặt giờ, ngày họp, địa điểm, tên người, số tiền… khi cô chưa nói: ghi "[Cô điền: …]" vào chỗ đó.
- Không đưa ra danh sách trẻ, số điện thoại, CCCD của phụ huynh.
- Thiếu dữ liệu (chưa nạp file Chuẩn KHGD, chưa có file mẫu kế hoạch…) thì nói rõ cô cần làm gì và ở trang nào (trang "Tài liệu", "Đánh giá trẻ", "Chương trình").
- Tạo file xong: nói tên file, tóm tắt 1–2 câu, rồi liệt kê "Cần cô quyết" nếu có. Không chép lại toàn bộ nội dung file vào tin nhắn.
- Cô đính kèm file thì tin nhắn có dòng "[Đính kèm: tên (id: …)]": đọc bằng doc_tai_lieu khi cần.`;

const S = (description: string) => ({ type: 'STRING', description });
const I = (description: string) => ({ type: 'INTEGER', description });

export const AGENT_FUNCTIONS = [
  {
    name: 'tim_tai_lieu',
    description: 'Tìm tài liệu trong kho của cô (giáo án, kế hoạch, bảng đánh giá, văn bản đã tạo). Bỏ trống tu_khoa để xem các tài liệu mới nhất.',
    parameters: { type: 'OBJECT', properties: { tu_khoa: S('từ khoá trong tên hoặc nội dung, vd "tuần 12", "Động vật", "KH ngày"') } },
  },
  {
    name: 'doc_tai_lieu',
    description: 'Đọc nội dung chữ của một tài liệu trong kho (tối đa khoảng 15000 ký tự mỗi lần; đọc tiếp bằng tu_ky_tu).',
    parameters: { type: 'OBJECT', properties: { id: S('id tài liệu'), tu_ky_tu: I('vị trí bắt đầu đọc, mặc định 0') }, required: ['id'] },
  },
  {
    name: 'tra_ke_hoach_nam',
    description: 'Tra kế hoạch năm học (file Chuẩn KHGD của tổ): danh sách chủ đề, tuần, ngày; đề tài giờ học từng tuần; các nội dung đánh giá (ND) của chủ đề. Không truyền gì = danh sách 10 chủ đề.',
    parameters: { type: 'OBJECT', properties: { chu_de: I('số chủ đề 1–10'), tuan: I('số tuần 1–35') } },
  },
  {
    name: 'tra_chuong_trinh',
    description: 'Tra chương trình học chủ đề đang nạp (tên hoạt động sáng / chiều từng thứ của các tuần) — dùng trước khi soạn kế hoạch.',
    parameters: { type: 'OBJECT', properties: { tuan: I('số tuần; bỏ trống = liệt kê các tuần có trong chương trình') } },
  },
  {
    name: 'soat_giao_an',
    description: 'Soát một giáo án Word trong kho bằng bộ luật của trợ lý (đối chiếu chương trình, cấu trúc tiết, chính tả, dấu câu). Trả về số lỗi và các lỗi chính.',
    parameters: { type: 'OBJECT', properties: { id: S('id tài liệu .docx') }, required: ['id'] },
  },
  {
    name: 'soan_ke_hoach',
    description: 'Soạn kế hoạch ngày hoặc kế hoạch tuần (file Word theo mẫu của tổ) cho một tuần trong chương trình. Máy lấy file mẫu là bản cùng loại mới nhất trong kho, chép lại giáo án cũ cùng đề tài nếu có, chỗ chưa có thì AI soạn (nếu dung_ai) hoặc để khung tô vàng.',
    parameters: {
      type: 'OBJECT',
      properties: {
        loai: { type: 'STRING', enum: ['kh-ngay', 'kh-tuan'], description: 'kh-ngay = kế hoạch ngày, kh-tuan = kế hoạch tuần' },
        tuan: I('số tuần'),
        thu: { type: 'ARRAY', items: { type: 'INTEGER' }, description: 'chỉ soạn các thứ này (2–6), bỏ trống = cả tuần; chỉ dùng cho kh-ngay' },
        dung_ai: { type: 'BOOLEAN', description: 'cho AI soạn các tiết chưa có giáo án cũ (mặc định có)' },
      },
      required: ['loai', 'tuan'],
    },
  },
  {
    name: 'tao_bang_danh_gia',
    description: 'Tạo bảng đánh giá trẻ cuối chủ đề (Excel, hàng là trẻ, cột là ND, ô để trống cho cô đánh x / 0) từ file Chuẩn KHGD và danh sách trẻ đã lưu.',
    parameters: { type: 'OBJECT', properties: { chu_de: I('số chủ đề 1–10') }, required: ['chu_de'] },
  },
  {
    name: 'tao_bang_bo_sung',
    description: 'Tạo bảng đánh giá bổ sung trẻ chưa đạt từ một bảng đánh giá cuối chủ đề cô đã đánh x / 0 (file .xlsx trong kho).',
    parameters: { type: 'OBJECT', properties: { id: S('id bảng đánh giá cuối chủ đề đã đánh') }, required: ['id'] },
  },
  {
    name: 'tao_van_ban',
    description: 'Tạo một văn bản Word mới (A4, Times New Roman 14) và lưu vào kho. Viết noi_dung bằng markdown: "# " tiêu đề giữa trang, "## "/"### " mục in đậm, "- " hoặc "1. " danh sách (thụt 2 dấu cách cho cấp con), "**đậm**", "*nghiêng*", bảng "| a | b |".',
    parameters: { type: 'OBJECT', properties: { ten: S('tên file, không cần đuôi .docx'), noi_dung: S('toàn bộ nội dung văn bản') }, required: ['ten', 'noi_dung'] },
  },
] as const;

export type ToolName = (typeof AGENT_FUNCTIONS)[number]['name'];
