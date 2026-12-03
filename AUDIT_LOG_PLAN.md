# Plan: Thêm audit log cho DANGUY

## Context

Backend hiện chưa có bảng audit log; các thao tác nhạy cảm như đăng nhập, điểm danh, duyệt khuôn mặt, thay đổi cuộc họp/tài khoản, tài liệu và xuất biên bản chưa có dấu vết thống nhất. Cần bổ sung nhật ký có thể truy vấn, chỉ admin được đọc, đồng thời tránh ghi dữ liệu bí mật (mật khẩu, ảnh/vector khuôn mặt, transcript hoặc lý do vắng chi tiết).

## Phạm vi triển khai

1. Thêm bảng `audit_logs` cùng index trong khởi tạo schema tại `apps/api/src/db.ts`; giữ cách khởi tạo tương thích các DB hiện có.
2. Tạo helper `apps/api/src/audit.ts` với hàm ghi sự kiện có actor (hoặc anonymous cho login thất bại), action, resource, chi tiết đã lọc, IP và timestamp. Lỗi ghi log phải được báo qua logger nhưng không làm request nghiệp vụ sập; tránh log token, password, raw image, embeddings và nội dung transcript.
3. Gắn log cho các thao tác ưu tiên: login success/failure; face registration/review/match attendance; create/update/delete/start/end meeting; attendance/manual and absence review; create/delete/disable user; document upload/download/delete; minutes export.
4. Tạo `apps/api/src/routes/audit.ts` cho admin xem log có phân trang/giới hạn, lọc action/actor/resource và khoảng ngày đã validate. Không cho API cập nhật/xóa log; không đưa detail tùy tiện không cần thiết ra client.
5. Mount router trong `apps/api/src/index.ts`. Không thêm UI trong đợt này để giữ scope backend, API có thể được dùng cho màn hình quản trị tiếp theo.
6. Xác định retention qua cấu hình/ghi chú vận hành, không tự xóa log bằng cron mặc định trước khi chốt chính sách lưu trữ.

## Files chính

- Sửa: `apps/api/src/db.ts`, `apps/api/src/index.ts` và route handlers nêu trên.
- Thêm: `apps/api/src/audit.ts`, `apps/api/src/routes/audit.ts`.

## Verification

- Chạy `npm run typecheck` và `npm run build`.
- Kiểm tra login thành công/thất bại tạo log, không có password/token.
- Thực hiện điểm danh, duyệt khuôn mặt, xóa/sửa meeting, upload/download/xóa document, export để xác nhận log ghi actor/action/resource.
- Gọi endpoint audit bằng member/chair phải nhận 403; admin nhận được danh sách, pagination/filters hoạt động và giới hạn query được áp dụng.
- Đảm bảo không có ảnh, embedding, mật khẩu, transcript hay nội dung nhạy cảm trong `detail`.
