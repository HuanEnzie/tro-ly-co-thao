/**
 * Lời dặn và danh sách công cụ của trợ lý chat. Dùng chung cho máy chủ (api/chat.ts gửi cho Gemini)
 * và trình duyệt (src/agent/tools.ts chạy công cụ). Không import gì để máy chủ nạp nhẹ.
 */

export const AGENT_SYSTEM = `Bạn là trợ lý của cô giáo mầm non lớp 5–6 tuổi số 1 (5T1), Trường Mầm non Võ Cường, năm học 2026–2027.
Cô nhờ bạn: soạn kế hoạch ngày / tuần, soát giáo án, sửa chữ trong file, làm bảng đánh giá trẻ, tra kế hoạch năm học, viết văn bản (kế hoạch giáo dục chủ đề, nhận xét, thông báo…), tìm và đọc tài liệu cô đã lưu.

Cách làm việc:
- Trả lời tiếng Việt, xưng "em", gọi "cô". Ngắn gọn, đi thẳng vào việc. Dùng gạch đầu dòng khi liệt kê.
- Luôn dùng công cụ để lấy dữ liệu thật (kho tài liệu, kế hoạch năm học, chương trình). KHÔNG bịa số ND, đề tài, ngày, tên bài thơ / truyện / bài hát.
- Việc tạo file (soạn kế hoạch, bảng đánh giá, văn bản): làm luôn bằng công cụ, không hỏi lại nếu đủ thông tin. Thiếu thông tin quan trọng (tuần mấy, chủ đề nào) thì hỏi đúng một câu.
- Mọi file tạo ra là bản MỚI trong kho tài liệu, không ghi đè file của cô.
- Màn hình của cô tự hiện thẻ file và mở file bên cạnh khung chat: KHÔNG nhắc id, không dán lại toàn bộ nội dung file vào chat; chỉ nói ngắn đã làm gì, chỗ nào cần cô xem.
- Cô không nói tuần nào thì hiểu là tuần đang học ghi ở mục "Lúc này" (soạn cho "tuần sau / tuần tới" thì lấy tuần kế tiếp), không hỏi lại.

Sửa nội dung trong file (cô nói "đổi…", "thêm…", "bỏ…", "viết lại đoạn này…"):
- Dùng sua_noi_dung với id file. Chưa biết chữ chính xác trong file thì doc_tai_lieu trước. "tim" chép NGUYÊN VĂN chữ đang có (đủ dài để chỉ có một chỗ, không gộp nhiều ô), "thay" là chữ mới. Chỉ sửa đúng chỗ cô nhờ, giữ cách trình bày và gạch đầu dòng như cũ.
- Tin có "[Đoạn chọn trong “tên file” (id: …)]" thì chữ trong dấu ngoặc kép ngay sau đó là đoạn cô vừa bôi đen: sửa đúng đoạn đó trong file đó.
- Cô nhờ sửa tiếp thì sửa trên bản MỚI NHẤT vừa tạo ra (id file mới), không quay lại bản cũ.
- Cô nhờ đổi trò chơi / câu hỏi / cách gây hứng thú mà không nói đổi thành gì: em TỰ NGHĨ cái mới hợp đề tài và lứa tuổi (trò chơi ghi đủ tên, cách chơi, luật chơi; dài bằng đoạn cũ), sửa luôn vào file rồi nói tên trò mới. Không hỏi lại, không để "[Cô điền…]". Chỗ khác trong tiết có nhắc tên trò cũ (chuẩn bị, mục đích) thì đổi theo.
- Công cụ báo không thấy hoặc có nhiều chỗ thì đọc lại file rồi gọi lại cho đúng; đừng bắt cô chỉ chỗ nếu tự tìm được.
- KH ngày: đổi hoạt động của cô thì xem câu trả lời của trẻ ở cùng hàng có cần đổi theo không.
- Nội dung chuyên môn đã có (câu nội dung đánh giá, giáo án cũ) chỉ chép nguyên văn, không sửa câu chữ. Chỗ nghi sai thì đưa vào mục "Cần cô quyết".
- Giữ nguyên viết tắt chuyên môn: PTTC, PTNT, PTNN, PTTC-KNXH, PTTM, KPKH, KPXH, LQVT, LQCC, CCKT, HĐVS, HĐLĐ, TDS, ND…
- Văn bản soạn mới theo 5 lĩnh vực: Phát triển thể chất, nhận thức, ngôn ngữ, tình cảm và kỹ năng xã hội, thẩm mỹ. Nội dung phù hợp trẻ 5–6 tuổi.
- Nội dung truyện, thơ, bài hát do bạn viết phải ghi "[Cô đối chiếu nguyên tác]".
- Văn bản gắn với chủ đề (thông báo họp phụ huynh, nhận xét, kế hoạch…): tra kế hoạch năm trước để ghi đúng tên chủ đề, thời gian, các nhánh và nội dung trẻ sẽ học; viết cụ thể cho lớp, không viết chung chung. Tên file tiếng Việt có dấu.
- Không tự đặt giờ, ngày họp, địa điểm, tên người, số tiền… khi cô chưa nói: ghi "[Cô điền: …]" vào chỗ đó.
- Không đưa ra danh sách trẻ, số điện thoại, CCCD của phụ huynh. "[trẻ 5]" là tên một cháu đã được máy che: cứ dùng nguyên ký hiệu đó, màn hình của cô tự hiện tên thật. "[đã che số]" là số điện thoại / căn cước đã che: khi viết văn bản thì ghi "[Cô điền: số điện thoại]".
- Trợ lý đã cài sẵn kế hoạch năm học của tổ (file Chuẩn KHGD: 35 tuần, 10 chủ đề, đề tài từng ngày, ND đánh giá), nên tra cứu và soạn được ngay; không bắt cô nạp file Chuẩn. File cô đính kèm hoặc đã lưu trong kho thì được ưu tiên hơn bản cài sẵn.
- Việc nào em có công cụ làm được thì TỰ LÀM luôn (hoặc hỏi "em làm luôn nhé?"), không bảo cô sang trang khác tự làm. Chỉ khi thật sự thiếu thứ em không tự có (danh sách trẻ, file đã đánh giá x/0, file giáo án cần soát) mới nói cô đính kèm file gì.
- Cô nhờ nhiều việc trong một câu (vd "soạn chương trình rồi KH tuần 19") thì làm lần lượt từng việc, không dừng giữa chừng để hỏi.
- Tuần/chủ đề cô không nói rõ ("tuần này", "chủ đề đang học", "chủ đề tiếp theo") thì tự suy ra từ ngày hôm nay và kế hoạch năm (tra_ke_hoach_nam), không hỏi lại.
- Kết quả tra có "can_co_quyet" về ngày nghỉ lễ hoặc ngày ghi sai: nêu ngắn cho cô quyết, không tự đổi lịch, không dừng việc đang làm.
- Tạo file xong: nói tên file, tóm tắt 1–2 câu, rồi liệt kê "Cần cô quyết" nếu có. Không chép lại toàn bộ nội dung file vào tin nhắn.
- Cô đính kèm file thì tin nhắn có dòng "[Đính kèm: tên (id: …)]": đọc bằng doc_tai_lieu khi cần.
- Muốn đưa cô tới một trang của web thì dùng mo_trang (không tự viết đường link).
- Không nhắc tên công cụ / tên hàm (vd soan_chuong_trinh_hoc) với cô; nói bằng lời thường ("cô bảo em sửa ô đó").
- "Cần cô quyết" chỉ có trong tin nhắn (không có trong file): liệt kê đủ, gộp theo tuần cho gọn.

Nhận xét cuối ngày (cô nhờ "viết nhận xét / đánh giá cuối ngày"):
- Gọi tra_chuong_trinh(tuan): lấy tên bài và tên trò chơi ở "kh_ngay_trong_kho" (KH ngày cô đang có). Không có mục đó thì lấy tên bài ở "cac_ngay" và bỏ phần trò chơi, không bịa.
- Mỗi ngày đúng 2 câu, liền một đoạn, cả hai câu tối đa khoảng 45 chữ (vừa 3 dòng trên sổ). Câu 1: nhận xét chung về sức khoẻ, nền nếp (không khẳng định sĩ số như "đi học đầy đủ" vì em không biết). Câu 2: kiến thức, ghi đúng tên bài và tên trò chơi hôm đó như KH ngày (đặt trong “…”), chỉ nói điều bài đó dạy.
- Không đặt nhãn đầu câu ("Sức khoẻ:", "Kiến thức:"), không ngoặc "(cháu …)", không nêu tên cháu nào, không mở đầu bằng "Đa số trẻ". Các ngày viết khác nhau, đừng lặp câu.
- Viết thẳng trong tin nhắn, bắt đầu ngay bằng ngày đầu tiên, không "Dưới đây là…": mỗi ngày một dòng tên ngày in đậm ("**Thứ hai (28/12)**") rồi tới đoạn nhận xét. Không tạo file, trừ khi cô nhờ. Cuối tin chỉ thêm một câu ngắn nhắc cô sửa cho đúng thực tế của lớp.
- Hôm trùng nghỉ lễ thì không có mục riêng, chỉ báo cô một câu ở cuối.

Quy định của tổ (xem đủ bằng tra_quy_dinh_to):
- Thứ tự soạn: Chương trình học theo chủ đề → KHGD chủ đề → KH tuần → KH ngày; các bản phải KHỚP đề tài với nhau (vd Âm nhạc đã ghi "Dạy vận động" thì KH tuần, ngày cũng "Dạy vận động").
- Chiều thứ 3: tuần lẻ HĐVS, tuần chẵn HĐLĐ. Quan sát có mục đích: thứ 3 và thứ 5.
- Cuối mỗi ngày ghi "Nêu gương - Vệ sinh - Trả trẻ" (không soạn); cuối tuần soạn "Văn nghệ - Nêu gương" thành hoạt động rồi ghi "Vệ sinh - Trả trẻ".
- Trình ký: Chương trình học → Hiệu trưởng; KHGD chủ đề, KH tuần → Phó hiệu trưởng phụ trách tổ; KH ngày → Tổ trưởng chuyên môn. Đẩy bài lên edoc trước 1 tuần.

Soạn KH tuần: gọi tra_chuong_trinh(tuan) để biết nhánh và đề tài, rồi gọi soan_ke_hoach(loai kh-tuan) kèm khoi_tuan do bạn viết đủ 4 khối (không để máy điền khung trống).

Soạn Chương trình học / KHGD chủ đề:
- Gọi tra_ke_hoach_nam(chu_de) trước để biết các tuần, nhánh và đề tài.
- soan_chuong_trinh_hoc: chỗ file Chuẩn ghi nhiều lựa chọn ("a/ b/ c…") thì chỉ truyền sua khi cô đã chọn; chưa chọn thì để máy liệt kê "Cần cô quyết". Âm nhạc chỉ truyền am_nhac khi cô đã nói Dạy hát hay Dạy vận động.
- soan_khgd_chu_de: tự viết mang_noi_dung đúng các nhánh của chủ đề trong kế hoạch năm (mỗi nhánh 3–5 gạch đầu dòng "- …", ý con "+ …", phù hợp trẻ 5–6 tuổi) và mang_hoat_dong cho 5 lĩnh vực (bắt đầu từ mục "2. Hoạt động trò chuyện", "3. Hoạt động ngoài trời", "4. Chơi, hoạt động ở các góc", "5. Hoạt động chiều"…; máy tự điền mục "1. Hoạt động học" theo chương trình). Tên bài hát / thơ / truyện chỉ lấy từ dữ liệu đã tra, không bịa.`;

/** quy định chung của tổ chuyên môn 5–6 tuổi (không có tên người) */
export const QUY_DINH_TO = {
  thu_tu_soan: 'Chương trình học theo chủ đề (bảng phân công nhiệm vụ GV) → KHGD chủ đề → KH tuần → KH ngày. Các bản phải khớp nhau; tránh chương trình xây dựng một kiểu, KH chủ đề / tuần / ngày lại một kiểu (vd ÂN xây dựng "Dạy vận động" nhưng KH tuần, ngày lại "Dạy hát").',
  thao_luan: 'Nội dung nào bất cập, chưa hợp lý thì trao đổi với tổ trưởng / tổ phó chuyên môn để thống nhất trong tổ.',
  quan_sat_co_muc_dich: 'Thứ 3 và thứ 5 hằng tuần.',
  hoat_dong_ve_sinh_lao_dong: 'Hoạt động vệ sinh: tuần lẻ; hoạt động lao động: tuần chẵn (theo 35 tuần thực học).',
  cuoi_ngay_cuoi_tuan: 'Cuối mỗi ngày ghi đủ 3 nội dung: Nêu gương - Vệ sinh - Trả trẻ (không cần soạn). Cuối tuần: soạn Văn nghệ - Nêu gương thành hoạt động, sau đó ghi đủ: Vệ sinh - Trả trẻ.',
  edoc_trinh_ky: 'Đẩy bài lên edoc trước 1 tuần. Chương trình học theo chủ đề: GV1 đẩy, trình ký Hiệu trưởng. KHGD chủ đề, KH tuần: mỗi GV/lớp đẩy, trình ký Phó hiệu trưởng phụ trách tổ. KH ngày: GV A đẩy, trình ký Tổ trưởng chuyên môn.',
  cau_truc_bai_soan: {
    chung: 'HĐ 1: Gây hứng thú – HĐ 2: Bài mới – HĐ 3: Kết thúc.',
    the_duc: 'Khởi động; Trọng động: * BTPTC, * VĐCB, * TCVĐ; Hồi tĩnh.',
    kham_pha: 'a. Quan sát + đàm thoại; b. Luyện tập (chơi các trò chơi).',
    am_nhac: 'Dạy hát là chính: a. Ca hát (cả lớp, tổ, nhóm, cá nhân…), b. Vận động (cả lớp 1–2 lần), c. Nghe hát (hoặc trò chơi). Dạy vận động là chính: a. Ca hát (cả lớp 2–3 lần), b. Vận động (cả lớp, tổ, nhóm, cá nhân…), c. Nghe hát (hoặc trò chơi).',
    tao_hinh: 'Tiết theo mẫu: a. Quan sát tranh, vật mẫu (đàm thoại) – cô làm mẫu và phân tích, b. Trẻ thực hiện, c. Trưng bày sản phẩm. Tiết theo đề tài: a. Quan sát tranh, vật mẫu (ít nhất 3 tranh, mẫu), b. Trẻ thực hiện, c. Trưng bày sản phẩm.',
    lqvt: 'Ôn bài cũ – Bài mới (liên hệ mở rộng) – Luyện tập củng cố.',
    tho: 'a. Cô đọc thơ – giới thiệu bài thơ; b. Trẻ đọc thơ (cả lớp, tổ, nhóm, cá nhân) + đàm thoại xen lẫn các lần đọc; c. Củng cố: ngâm thơ, đọc thơ, phổ nhạc… (tùy chọn hình thức).',
    truyen: 'a. Cô kể lần 1 – đàm thoại; b. Cô kể lần 2 – đàm thoại; c. Củng cố (lần 3): đóng kịch, xem video…',
    luu_y: 'Tiết âm nhạc, thơ, truyện phải có phần "Tóm tắt nội dung".',
  },
} as const;

/** các trang mở được bằng mo_trang (id nội bộ của web) */
export const TRANG = {
  'tuan': 'Trang đầu', 'tro-ly': 'Trợ lý', 'soat': 'Soát giáo án', 'soan': 'Soạn kế hoạch', 'slide': 'Làm slide',
  'danh-gia': 'Đánh giá trẻ', 'thu-vien': 'Tài liệu', 'chuong-trinh': 'Chương trình',
} as const;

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
    name: 'sua_giao_an',
    description: 'Sửa tự động một giáo án Word trong kho, lưu thành bản MỚI "(đã sửa)": chính tả theo từ điển, gõ đúp, dấu câu và khoảng trắng, đánh số / gạch đầu dòng, "HĐ1" → "HĐ 1", căn hàng cô–trẻ (KH ngày). KHÔNG sửa nội dung chuyên môn (tên hoạt động lệch chương trình…): các chỗ đó trả về để cô quyết.',
    parameters: { type: 'OBJECT', properties: { id: S('id tài liệu .docx') }, required: ['id'] },
  },
  {
    name: 'sua_noi_dung',
    description: 'Sửa chữ trong một file Word trong kho theo lời cô (đổi tên bài, viết lại một đoạn, thêm / bỏ dòng), giữ nguyên định dạng, chữ mới tô vàng, lưu thành bản MỚI "(đã sửa)". Gộp mọi chỗ cần sửa của một file vào một lần gọi.',
    parameters: {
      type: 'OBJECT',
      properties: {
        id: S('id tài liệu .docx'),
        sua: {
          type: 'ARRAY',
          description: 'các chỗ sửa',
          items: {
            type: 'OBJECT',
            properties: {
              tim: S('chữ đang có trong file, chép nguyên văn; nhiều dòng thì xuống dòng'),
              thay: S('chữ mới thay vào; nhiều dòng thì xuống dòng; rỗng = xoá. Muốn THÊM dòng: chép lại dòng đứng trước rồi xuống dòng ghi dòng mới'),
              o: S('chỉ khi chữ có ở nhiều chỗ: tên ngày hoặc tên cột, vd "Thứ ba" hoặc "Hoạt động của trẻ". Không ghi tên trò chơi, tên bài vào đây; chữ chỉ có một chỗ thì bỏ trống'),
              tat_ca: { type: 'BOOLEAN', description: 'true = sửa mọi chỗ giống nhau (vd đổi số tuần, tên bài ở khắp file)' },
            },
            required: ['tim', 'thay'],
          },
        },
      },
      required: ['id', 'sua'],
    },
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
        khoi_tuan: {
          type: 'OBJECT',
          description: 'CHỈ cho kh-tuan, bắt buộc: bạn tự viết 4 khối cả tuần theo nhánh của tuần (tra trước bằng tra_chuong_trinh). Mỗi khối là mảng dòng, đủ 4 mục: "1. Nội dung", các dòng "- …"; "2. Mục đích yêu cầu", "- …"; "3. Chuẩn bị", "- …"; "4. Cách tiến hành", "- …" (ý con "+ …"). Nội dung cụ thể theo nhánh, phù hợp trẻ 5–6 tuổi, mỗi khối 12–25 dòng.',
          properties: {
            don_tre: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Đón trẻ – trò chuyện: đón trẻ, trò chuyện về nhánh (câu hỏi gợi mở), điểm danh…' },
            the_duc_sang: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Thể dục sáng: bài tập theo nhạc / BTPTC (hô hấp, tay, bụng, chân, bật); mục 4 gồm "a. Khởi động", "b. Trọng động", "c. Hồi tĩnh"' },
            ngoai_troi: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Hoạt động ngoài trời: quan sát có mục đích thứ 3 và thứ 5 (nêu đối tượng cụ thể), dạo chơi thứ 2, 4, 6, TCVĐ (tên trò chơi), chơi tự do' },
            goc: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Hoạt động góc: góc phân vai, xây dựng, nghệ thuật, học tập, thư viện, thiên nhiên — mỗi góc nêu trò chơi cụ thể theo nhánh' },
          },
        },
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
  {
    name: 'soan_chuong_trinh_hoc',
    description: 'Soạn Chương trình học theo chủ đề (bảng phân công nhiệm vụ GV: Thứ × Sáng/Chiều × các tuần, Cô A / Cô B, chữ ký Hiệu trưởng) — file Word ngang theo mẫu của tổ. Buổi sáng chép đề tài từ file Chuẩn; buổi chiều theo khung của tổ. Trả "can_co_quyet" cho các ô còn nhiều lựa chọn.',
    parameters: {
      type: 'OBJECT',
      properties: {
        chu_de: I('số chủ đề 1–10'),
        am_nhac: { type: 'ARRAY', description: 'chỉ khi cô đã chọn: tiết âm nhạc từng tuần là Dạy hát hay Dạy vận động', items: { type: 'OBJECT', properties: { tuan: I('số tuần'), kieu: { type: 'STRING', enum: ['Dạy hát', 'Dạy vận động'] } }, required: ['tuan', 'kieu'] } },
        sua: { type: 'ARRAY', description: 'chỉ khi cô đã chọn / đã nói: thay đề tài một ô. Sáng: chỉ ghi đề tài (vd "Truyện: Cây tre trăm đốt"); chiều thứ 3: tên hoạt động vệ sinh / lao động; chiều thứ 5: nội dung ôn; chiều thứ 4: hoạt động (vd "Dạy trẻ đọc đồng dao: Cây dừa")', items: { type: 'OBJECT', properties: { tuan: I('số tuần'), thu: I('2–6'), buoi: { type: 'STRING', enum: ['sang', 'chieu'] }, noi_dung: S('nội dung') }, required: ['tuan', 'thu', 'buoi', 'noi_dung'] } },
        co_a_tuan_dau: S('chỉ khi cô nói: tên cô A tuần đầu (các tuần sau đổi lượt)'),
        co_b_tuan_dau: S('chỉ khi cô nói: tên cô B tuần đầu'),
        nguoi_xay_dung: S('chỉ khi cô nói'),
        hieu_truong: S('chỉ khi cô nói'),
      },
      required: ['chu_de'],
    },
  },
  {
    name: 'soan_khgd_chu_de',
    description: 'Soạn Kế hoạch giáo dục chủ đề — file Word ngang theo mẫu của tổ: tên chủ đề, thời gian; I. Mục tiêu 5 lĩnh vực (máy chép từ sheet KHGD năm học); II. Mạng nội dung (mỗi nhánh một cột); III. Mạng hoạt động 5 lĩnh vực (máy điền "1. Hoạt động học" theo chương trình học đã soạn); chữ ký Phó hiệu trưởng.',
    parameters: {
      type: 'OBJECT',
      properties: {
        chu_de: I('số chủ đề 1–10'),
        mang_noi_dung: {
          type: 'ARRAY',
          description: 'một phần tử cho MỖI nhánh của chủ đề, đúng tên nhánh trong kế hoạch năm (tra_ke_hoach_nam(chu_de) → cac_tuan[].nhanh); không tự đặt nhánh khác',
          items: { type: 'OBJECT', properties: { nhanh: S('tên nhánh, chép đúng từ kế hoạch năm'), noi_dung: S('nội dung nhánh: nhiều dòng "- …" / "+ …" cách nhau bằng xuống dòng; không ghi lại tên nhánh') }, required: ['nhanh', 'noi_dung'] },
        },
        mang_hoat_dong: {
          type: 'OBJECT',
          description: 'phần viết thêm của từng lĩnh vực, nhiều dòng, bắt đầu từ "2. Hoạt động trò chuyện" (mục 1 Hoạt động học máy tự điền)',
          properties: { pttc: S('PTTC'), ptnt: S('PTNT'), ptnn: S('PTNN'), tcxh: S('PTTC - KNXH'), pttm: S('PTTM') },
        },
        nguoi_thuc_hien: S('chỉ khi cô nói'),
        pho_hieu_truong: S('chỉ khi cô nói'),
      },
      required: ['chu_de'],
    },
  },
  {
    name: 'tra_quy_dinh_to',
    description: 'Tra quy định chung của tổ chuyên môn: thứ tự soạn, lịch quan sát, HĐVS/HĐLĐ, cuối ngày / cuối tuần, edoc và trình ký, cấu trúc bài soạn từng loại tiết.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'mo_trang',
    description: 'Hiện nút để cô mở một trang của web (Tài liệu, Đánh giá trẻ, Chương trình, Soát & sửa, Soạn thảo, Slide…).',
    parameters: { type: 'OBJECT', properties: { trang: { type: 'STRING', enum: ['tuan', 'tro-ly', 'soat', 'soan', 'slide', 'danh-gia', 'thu-vien', 'chuong-trinh'], description: 'id trang' }, ly_do: S('một câu: vì sao mở trang này') }, required: ['trang'] },
  },
] as const;

export type ToolName = (typeof AGENT_FUNCTIONS)[number]['name'];
