# Trợ lý soát giáo án – quy tắc khi sửa code

- Hồ sơ lớp, quy định của tổ, lịch sử việc đã làm: `E:\E Download\co-giao\HO-SO-LOP-5T1\README.md`.
- Luật chắc chắn viết bằng JS trong `src/engine/rules/`; AI (Gemini) chỉ làm phần nội dung, và mọi kết quả AI phải qua `src/ai/guard.ts`.
- Sửa hoặc thêm luật ⇒ thêm dòng kiểm vào `scripts/verify-*.ts` và chạy `npm run verify` (phải “Tất cả kiểm tra đều đạt”), có cả dòng “không báo nhầm”.
- `tests/fixtures/kh-*-claude.docx` là bản đối chứng phải sạch lỗi nặng.
- Bộ tự sửa (`fixer.ts`) chỉ sửa lỗi chắc chắn (chính tả theo từ điển, dấu); không bao giờ tự sửa nội dung, tên tiết, ngày tháng.
- Key Gemini chỉ ở máy chủ (`.env.local` / biến môi trường Vercel), gửi trong header; không đưa xuống trình duyệt, không in ra.
- Không gửi dữ liệu học sinh/phụ huynh lên AI.
- Trợ lý không được đọc danh sách trẻ, bảng đánh giá: mọi chữ lấy từ file phải qua `src/agent/rieng-tu.ts`.
- Giao diện: một file `src/ui/app.css`; khung xem file là `.khung-xem` (đừng dùng tên lớp chung như `.xem`, `.nang` vì trùng với mức lỗi). Bề ngang đổi bố cục: 768 và 1100px. Sửa xong thì xem ở 375, 768, 1280.
- Hai trang: `index.html` + `src/home/` là trang chủ (/), `app/index.html` + `src/main.tsx` là app (/app/). Địa chỉ cũ `/#/…` tự chuyển vào app, đừng bỏ đoạn đó.
- Phim trang chủ: `src/home/phim.ts` vẽ theo giây (hàm `ve(t)`), lịch lấy từ `src/home/nam-hoc.json` (đổi kế hoạch năm thì chạy `npx tsx scripts/nam-hoc-trang-chu.ts`). `src/home/vendor/three.js` là bản rút gọn, thiếu nhiều lớp (Color, SphereGeometry…).
- Chạy khi mất mạng: `src/sw.js` + `dung-ngoai-tuyen.ts`, chỉ có ở bản dựng. Không bao giờ lưu `/api/`.
- Lớp phủ mới (ngăn, phiếu, khung che màn hình) phải dùng `useLop` (`src/ui/lop.ts`) để nút Back đóng đúng lớp.
- Bộ máy soát và soạn chỉ nạp khi cần (`import()`); đừng import tĩnh từ `src/ui/session.tsx`.
