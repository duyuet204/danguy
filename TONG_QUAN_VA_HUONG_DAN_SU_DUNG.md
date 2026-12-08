# TỔNG QUAN DỰ ÁN & HƯỚNG DẪN SỬ DỤNG
## HỆ THỐNG SỔ TAY ĐẢNG ỦY ĐIỆN TỬ (DANGUY)

---

## 1. Tổng quan về dự án

**Sổ tay Đảng ủy (DANGUY)** là ứng dụng web (PWA – tương thích cả máy tính và điện thoại) phục vụ số hóa công tác sinh hoạt chi bộ/đảng ủy: từ lập kế hoạch họp, điểm danh bằng nhận diện khuôn mặt kết hợp GPS, quản lý báo vắng, đến ghi âm, tạo biên bản tự động bằng AI và xuất file Word/PDF.

### Kiến trúc hệ thống (3 thành phần)
1. **Giao diện người dùng (`apps/web`)**: Xây dựng bằng React 18, TypeScript, Vite và TailwindCSS. Hoạt động mượt trên trình duyệt máy tính và điện thoại.
2. **Máy chủ API & Dữ liệu (`apps/api`)**: Xây dựng bằng Node.js (>= 22.5), Express, TypeScript, lưu trữ bằng SQLite (`node:sqlite` ở chế độ WAL). Chịu trách nhiệm xác thực JWT, phân quyền, kiểm tra GPS, kết nối OpenAI tạo biên bản và xuất file `.docx` / `.pdf`.
3. **Dịch vụ nhận diện khuôn mặt (`apps/face-service`)**: Microservice Python (Flask + InsightFace ArcFace) chạy nội bộ ở cổng `4010`, trích xuất đặc trưng khuôn mặt (embedding 512 chiều) để so khớp điểm danh chính xác.

---

## 2. Phân quyền và Vai trò người dùng

Hệ thống chia làm **3 vai trò** với phạm vi chức năng rõ ràng:

| Chức năng | Quản trị viên (`admin`) | Chủ trì (`chair`) | Đảng viên (`member`) |
|---|:---:|:---:|:---:|
| Xem Tổng quan & Thông báo | ✅ | ✅ | ✅ |
| Xem danh sách & chi tiết Cuộc họp | ✅ | ✅ | ✅ |
| Tạo cuộc họp mới | ✅ | ✅ | ❌ |
| Tạo kế hoạch cuộc họp / Mời họp | ❌ | ✅ | ❌ |
| Điểm danh khuôn mặt + GPS | ✅ | ✅ | ✅ |
| Gửi đơn báo vắng | ❌ | ❌ | ✅ |
| Duyệt đơn báo vắng | ✅ | ✅ | ❌ |
| Ghi âm cuộc họp & tạo biên bản AI | ❌ | ✅ | ❌ |
| Xem & Xuất biên bản (Word / PDF) | ✅ | ✅ | ✅ |
| Xem Kho tài liệu | ✅ | ✅ | ✅ |
| Tải tài liệu lên | ✅ | ✅ | ❌ |
| Xóa tài liệu | ✅ | ❌ | ❌ |
| Quản lý hồ sơ Đảng viên & Khen thưởng | ✅ | ✅ | ❌ |
| Quản lý/Duyệt khuôn mặt tập trung | ✅ | ❌ | Tự đăng ký |
| Quản lý Tài khoản người dùng | ✅ | ❌ | ❌ |
| Xem Nhật ký hoạt động (Audit Log) | ✅ | ❌ | ❌ |

### Tài khoản mặc định (sau khi `npm run seed`)
| Tên đăng nhập | Mật khẩu | Vai trò |
|---|---|---|
| `admin` | `admin123` | Quản trị viên |
| `chair` | `chair123` | Chủ trì cuộc họp |
| `member` | `member123` | Đảng viên |

> **Khuyến cáo:** Đổi ngay mật khẩu tài khoản `admin` sau khi đưa hệ thống vào sử dụng chính thức.

---

## 3. Hướng dẫn sử dụng theo từng vai trò

### A. Dành cho Đảng viên (`member`)

#### 1. Đăng nhập & Đổi mật khẩu lần đầu
- Truy cập địa chỉ web (bắt buộc dùng `https://...` trên môi trường thật).
- Nhập tên đăng nhập và mật khẩu được cấp. Nếu là lần đăng nhập đầu tiên, hệ thống hiển thị hộp thoại yêu cầu đổi mật khẩu mới để bảo mật.

#### 2. Đăng ký khuôn mặt cá nhân
- Vào mục **Hồ sơ cá nhân** (góc trên bên phải → chọn tên tài khoản).
- Tại thẻ **Đăng ký khuôn mặt**, bấm mở camera, giữ khuôn mặt thẳng, đủ sáng và bấm chụp để gửi yêu cầu đăng ký khuôn mặt.
- Sau khi được duyệt/lưu, bạn có thể dùng khuôn mặt để điểm danh tại các cuộc họp.

#### 3. Điểm danh cuộc họp (Khuôn mặt + GPS)
- Vào mục **Cuộc họp**, chọn cuộc họp đang diễn ra (`Đang họp` / `Sắp diễn ra`).
- Bấm nút **Điểm danh**:
  1. Trình duyệt sẽ hỏi quyền truy cập **Vị trí (GPS)** và **Camera** → chọn **Cho phép (Allow)**.
  2. Hệ thống tự kiểm tra khoảng cách GPS so với tọa độ hội trường.
  3. Đưa khuôn mặt vào khung camera để hệ thống chụp và đối chiếu với dữ liệu đã đăng ký.
  4. Nếu hợp lệ, trạng thái điểm danh được ghi nhận kèm thời gian thực.

#### 4. Gửi đơn báo vắng
- Trường hợp không thể tham dự, vào chi tiết cuộc họp (hoặc mục báo vắng), chọn **Báo vắng**, nhập lý do và gửi.
- Chủ trì hoặc Quản trị viên sẽ xem xét và duyệt (Chấp nhận / Từ chối).

#### 5. Xem lịch sử điểm danh, biên bản & tài liệu
- **Lịch sử điểm danh**: Theo dõi các cuộc họp đã tham dự, đi muộn hoặc vắng mặt.
- **Biên bản & Tài liệu**: Xem lại biên bản sau khi cuộc họp kết thúc, tải file `.docx` / `.pdf` hoặc tài liệu trong kho.

---

### B. Dành cho Chủ trì cuộc họp (`chair`)

#### 1. Lập kế hoạch & Tạo cuộc họp
- Vào **Tạo kế hoạch cuộc họp** để chọn mẫu cuộc họp định kỳ/chuyên đề có sẵn hoặc vào **Cuộc họp → Tạo cuộc họp**.
- Điền đầy đủ thông tin: Tiêu đề, ngày giờ bắt đầu, địa điểm, tọa độ GPS hội trường (nếu cần giới hạn bán kính điểm danh) và mời danh sách đảng viên tham dự.

#### 2. Điều hành điểm danh & Duyệt báo vắng
- Trong trang chi tiết cuộc họp, theo dõi sĩ số điểm danh theo thời gian thực (có mặt, vắng, chưa điểm danh).
- Xem danh sách đơn **Báo vắng** gửi lên và bấm **Duyệt** hoặc **Từ chối**.

#### 3. Ghi âm cuộc họp & Tạo biên bản bằng AI
- Tại chi tiết cuộc họp, mở phần **Ghi âm cuộc họp**:
  - Có thể **ghi âm trực tiếp** qua micro trình duyệt (nhớ bấm *Cho phép* micro) hoặc **tải lên file ghi âm** có sẵn.
- Khi kết thúc ghi âm và gửi xử lý:
  - Hệ thống chuyển giọng nói thành văn bản (`transcript`).
  - AI tự động bóc tách thành 3 phần: **Nội dung chính**, **Ý kiến & Kết luận**, **Bảng phân công nhiệm vụ** (người thực hiện, nội dung, hạn hoàn thành).
  - *(Nếu chưa cấu hình `OPENAI_API_KEY`, hệ thống trả về nội dung demo).*

#### 4. Xuất biên bản Word / PDF
- Sau khi có biên bản, hệ thống tự động ghép thêm thống kê điểm danh từ cơ sở dữ liệu.
- Bấm **Tải Word (.docx)** hoặc **Tải PDF (.pdf)** để lưu trữ và trình ký.

#### 5. Quản lý Đảng viên & Tài liệu
- Xem hồ sơ đảng viên trong mục **Đảng viên**, cập nhật thông tin khen thưởng.
- Tải tài liệu sinh hoạt chi bộ lên **Kho tài liệu** để đảng viên cùng tra cứu.

---

### C. Dành cho Quản trị viên (`admin`)

Ngoài các quyền xem cuộc họp, tạo cuộc họp và duyệt báo vắng, Quản trị viên phụ trách các tác vụ hệ thống:

1. **Quản lý Tài khoản (`/users`)**:
   - Tạo tài khoản mới cho đảng viên/chủ trì, phân quyền (`admin`, `chair`, `member`), đặt lại mật khẩu hoặc khóa/mở tài khoản.
2. **Quản lý Đảng viên & Khuôn mặt (`/members`)**:
   - Quản lý danh sách đảng viên, đơn vị sinh hoạt, khen thưởng.
   - Đăng ký/cập nhật hoặc duyệt yêu cầu khuôn mặt cho đảng viên.
3. **Nhật ký hoạt động (`/audit-logs`)**:
   - Tra cứu lịch sử thao tác quan trọng trong hệ thống (đăng nhập, tạo/sửa cuộc họp, điểm danh, thay đổi tài khoản, xóa dữ liệu...) để kiểm tra và đối soát.
4. **Quản trị Kho tài liệu**:
   - Có toàn quyền tải lên và xóa các tài liệu không còn hiệu lực.

---

## 4. Quy trình chuẩn cho 1 buổi họp từ A đến Z

1. **Trước buổi họp**:
   - Chủ trì tạo cuộc họp (hoặc tạo từ kế hoạch), thiết lập thời gian, địa điểm/tọa độ GPS và danh sách tham gia; tải tài liệu họp lên nếu có.
   - Đảng viên nhận thông báo; ai bận đột xuất sẽ gửi **Báo vắng** để Chủ trì duyệt trước giờ họp.
2. **Trong buổi họp**:
   - Đảng viên mở điện thoại/máy tính truy cập hệ thống, bật Camera + GPS để **Điểm danh khuôn mặt**.
   - Chủ trì bật **Ghi âm cuộc họp** trên hệ thống (hoặc ghi âm ngoài rồi tải file lên sau).
3. **Sau buổi họp**:
   - Hệ thống xử lý file ghi âm thành văn bản và tóm tắt biên bản AI.
   - Chủ trì/Thư ký kiểm tra lại nội dung và bấm **Xuất Word (.docx)** hoặc **PDF (.pdf)** để lưu hồ sơ.

---

## 5. Lưu ý quan trọng khi vận hành

- **Bắt buộc chạy trên `HTTPS`**: Các trình duyệt hiện đại (Chrome, Safari iOS, Edge) chỉ cho phép bật **Camera**, **Micro** và **GPS** khi trang web chạy qua `https://` (hoặc `localhost` khi test).
- **Dữ liệu cần sao lưu định kỳ**: Toàn bộ dữ liệu hệ thống nằm ở 2 thư mục trên máy chủ:
  - `data/danguy.db`: Cơ sở dữ liệu SQLite (tài khoản, cuộc họp, điểm danh, biên bản, vector khuôn mặt).
  - `storage/`: Các file ghi âm và tài liệu tải lên.
- **Chi phí AI (khi bật `OPENAI_API_KEY`)**: Với cấu hình mặc định (`gpt-4o-mini-transcribe` + `gpt-4o-mini`), chi phí xử lý 1 cuộc họp 60 phút vào khoảng **\$0.18 – \$0.19 (~4.700 – 5.000 VNĐ)**.
