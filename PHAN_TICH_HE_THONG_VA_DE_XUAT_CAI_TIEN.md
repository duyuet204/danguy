# BÁO CÁO PHÂN TÍCH HỆ THỐNG VÀ ĐỀ XUẤT CẢI TIẾN
## DỰ ÁN: SỔ TAY ĐẢNG ỦY ĐIỆN TỬ (KHÔNG GIAN SINH HOẠT ĐẢNG SỐ)

---

## 1. TỔNG QUAN HỆ THỐNG

### 1.1. Mục tiêu và sứ mệnh
Hệ thống **Sổ tay Đảng ủy điện tử** được xây dựng nhằm mục tiêu chuyển đổi số toàn diện công tác quản lý, điều hành và tổ chức sinh hoạt Đảng tại cấp Chi bộ và Đảng bộ cơ sở. Hệ thống tập trung giải quyết các bài toán trọng tâm:
1. **Hiện đại hóa công tác tổ chức cuộc họp sinh hoạt chi bộ định kỳ và chuyên đề.**
2. **Tự động hóa quy trình điểm danh** bằng nhận diện khuôn mặt (Face Recognition) kết hợp mã QR cá nhân, loại bỏ việc ký tên giấy tờ thủ công, chống gian lận.
3. **Ứng dụng Trí tuệ nhân tạo (AI)** trong việc chuyển đổi giọng nói thành văn bản (Speech-to-Text) và tự động tóm tắt, trích xuất biên bản cuộc họp chi bộ theo đúng cấu trúc quy định.
4. **Quản lý tập trung hồ sơ Đảng viên**, lịch sử tham gia sinh hoạt Đảng, khen thưởng, kỷ luật và mức độ chấp hành điều lệ.
5. **Tối ưu hóa trải nghiệm người dùng** với giao diện trang trọng, thuần Việt, tương thích đa nền tảng (PC, Laptop, Tablet, Smartphone).

### 1.2. Kiến trúc kỹ thuật hiện tại
- **Mô hình kiến trúc**: Monorepo phân tách rõ ràng giữa Frontend và Backend.
- **Backend (`apps/api`)**:
  - Nền tảng: Node.js (v18+) với Express và TypeScript.
  - Cơ sở dữ liệu: SQLite (sử dụng `better-sqlite3` tối ưu hiệu năng cao, synchronous I/O, transactional safety).
  - Xác thực & Phân quyền: JSON Web Token (JWT) + RBAC (Role-Based Access Control).
  - Tích hợp AI: OpenAI Whisper (nhận dạng tiếng Việt), Anthropic Claude / Google Gemini (tổng hợp biên bản).
- **Frontend (`apps/web`)**:
  - Framework: React 18 + Vite (SPA) + TypeScript.
  - UI & Styling: Tailwind CSS, Lucide Icons, Canvas-Confetti, Animations.
  - Xử lý Camera & Media: Web MediaDevices API (truy cập webcam trực tiếp phục vụ Face Recognition và ghi âm).
  - Định tuyến: React Router DOM v6 với cơ chế bảo vệ theo quyền (`RoleRoute`).

---

## 2. PHÂN TÍCH CHI TIẾT CÁC CHỨC NĂNG ĐÃ TRIỂN KHAI

### 2.1. Phân quyền người dùng đa cấp (Role-Based Access Control - RBAC)
Hệ thống thiết lập 3 vai trò người dùng chuyên biệt, đảm bảo tính bảo mật và đúng thẩm quyền nghiệp vụ:

| Vai trò | Đối tượng sử dụng | Quyền hạn và phạm vi nghiệp vụ |
| :--- | :--- | :--- |
| **Admin** *(Quản trị viên)* | Cán bộ kỹ thuật / Quản trị hệ thống Đảng ủy | • Quản lý tài khoản hệ thống (Thêm, khóa, cấp lại mật khẩu, phân vai trò).<br>• Cấu hình các tham số kỹ thuật, dữ liệu mẫu.<br>• Giám sát toàn bộ hoạt động của hệ thống.<br>*(Lưu ý: Tài khoản Admin được tách biệt hoàn toàn khỏi danh sách đảng viên và danh sách điểm danh).* |
| **Chair** *(Chủ trì / Bí thư / Thư ký)* | Bí thư, Phó Bí thư Chi bộ, Thư ký cuộc họp | • Lên lịch và tạo cuộc họp sinh hoạt chi bộ.<br>• Điều hành phiên điểm danh trực tiếp; điểm danh bổ sung/thủ công.<br>• Duyệt hoặc từ chối các đơn xin vắng mặt của đảng viên.<br>• Thực hiện ghi âm cuộc họp, yêu cầu AI trích xuất biên bản.<br>• Xem và xuất báo cáo lịch sử điểm danh của toàn chi bộ.<br>• Xem và cập nhật hồ sơ, danh hiệu thi đua khen thưởng của đảng viên. |
| **Member** *(Đảng viên)* | Đảng viên chính thức & dự bị trong chi bộ | • Xem lịch sinh hoạt và các cuộc họp mình được triệu tập.<br>• Tự thực hiện điểm danh qua Camera (khuôn mặt) hoặc mã QR cá nhân.<br>• Nộp đơn xin vắng mặt kèm lý do gửi Chủ trì phê duyệt.<br>• Tra cứu lịch sử điểm danh cá nhân (tỷ lệ tham dự, số buổi có mặt, vắng có phép).<br>• Xem và cập nhật hồ sơ cá nhân, ngày vào Đảng, ngày chính thức, số thẻ Đảng.<br>• Xem dòng hoạt động (Activity Feed) riêng của chính mình. |

---

### 2.2. Quản lý cuộc họp & Lịch sinh hoạt Đảng
- **Lập kế hoạch cuộc họp**: Cho phép nhập tiêu đề, ngày họp, giờ họp, địa điểm, người chủ trì, nội dung chương trình (agenda).
- **Cửa sổ điểm danh tự động (Attendance Window)**:
  - Tự động mở trước giờ họp 15 phút và đóng sau 15 phút.
  - Phân loại rõ trạng thái cuộc họp: *Sắp tới (`upcoming`), Đang diễn ra (`live`), Đã hoàn thành (`completed`)*.
- **Cấu hình định vị địa lý (GPS Geofencing)**:
  - Hỗ trợ thiết lập tọa độ hội trường (vĩ độ, kinh độ) và bán kính cho phép (ví dụ 100m, 200m).
  - Có thể kích hoạt hoặc tắt linh hoạt theo từng cuộc họp.

---

### 2.3. Hệ thống điểm danh thông minh đa phương thức
- **Điểm danh bằng nhận diện khuôn mặt (Face Recognition)**:
  - Sử dụng Camera thiết bị chụp ảnh khuôn mặt thời gian thực.
  - Trích xuất vector đặc trưng (Embedding 128 chiều) và so sánh khoảng cách với vector mẫu đã lưu trữ trong cơ sở dữ liệu.
  - Tự động ghi nhận thời gian điểm danh chính xác đến từng giây.
- **Điểm danh bằng mã QR (Fallback mechanism)**:
  - Cung cấp mã QR định danh cho từng đảng viên hoặc quét mã phiên họp.
  - Hỗ trợ tốt trong trường hợp camera chất lượng kém hoặc ánh sáng yếu.
- **Điểm danh thủ công (Manual Override)**:
  - Cho phép Chủ trì/Thư ký đánh dấu điểm danh trực tiếp trên danh sách đối với đảng viên cao tuổi, người gặp lỗi thiết bị.
- **Quy trình xin vắng mặt trực tuyến (Absence Workflow)**:
  - Đảng viên nộp đơn xin vắng có ghi rõ lý do.
  - Chủ trì có giao diện duyệt đơn (Chấp thuận / Từ chối).
  - Trạng thái vắng mặt được thể hiện minh bạch trong danh sách tổng kết ("Vắng có phép" thay vì "Vắng không lý do").

---

### 2.4. Trí tuệ nhân tạo ghi âm & Tự động tạo biên bản (AI Meeting Minutes)
- **Thu âm trực tiếp & Tải tệp**:
  - Ghi âm cuộc họp ngay trên trình duyệt thông qua microphone.
  - Hỗ trợ tải lên file âm thanh ghi sẵn (`.mp3`, `.wav`, `.m4a`).
- **Chuyển đổi âm thanh sang văn bản (Speech-to-Text)**:
  - Sử dụng Whisper AI hỗ trợ nhận dạng tiếng Việt với độ chính xác cao.
- **Cấu trúc hóa biên bản tự động**:
  - LLM (Claude / Gemini) phân tích bản ghi âm và bối cảnh cuộc họp để trích xuất biên bản gồm 4 phần tiêu chuẩn:
    1. *Nội dung sinh hoạt chính*: Các chủ đề chi bộ đã thảo luận.
    2. *Ý kiến thảo luận & Kết luận của chủ trì*: Chỉ đạo của đồng chí Bí thư.
    3. *Phân công nhiệm vụ*: Bảng phân công chi tiết (Đồng chí phụ trách, Nhiệm vụ cụ thể, Thời hạn hoàn thành).
    4. *Thống kê điểm danh*: Số lượng tham gia, vắng mặt đính kèm.
- **Chỉnh sửa & Xuất biên bản**: Cho phép thư ký hiệu đính trực tiếp trước khi lưu trữ hoặc xuất văn bản.

---

### 2.5. Lịch sử điểm danh & Thống kê đa chiều
- **Đối với vai trò Member (Lịch sử điểm danh cá nhân)**:
  - Thống kê trực quan: Tổng số cuộc họp được mời, số buổi tham dự đúng giờ, số buổi vắng có phép, tỷ lệ tham gia (%).
  - Lưới danh sách các cuộc họp chi tiết: Tên kỳ sinh hoạt, ngày tháng, trạng thái điểm danh, thời gian điểm danh cụ thể hoặc lý do vắng mặt.
- **Đối với vai trò Chair / Admin (Lịch sử điểm danh chi bộ)**:
  - Xem danh sách toàn bộ các cuộc họp đã diễn ra trong chi bộ.
  - Bấm chọn từng cuộc họp để xem danh sách chi tiết: Ai đã có mặt (kèm phương thức điểm danh: Mặt / QR / Thủ công), ai vắng mặt và lý do.
  - Nút xuất báo cáo danh sách điểm danh.

---

### 2.6. Quản lý Đảng viên & Hồ sơ khen thưởng
- Hồ sơ đảng viên: Họ tên, tên tài khoản, đơn vị/tổ đảng trực thuộc, ngày sinh, ngày vào Đảng, ngày chính thức, số thẻ Đảng, số điện thoại, email.
- Trạng thái khuôn mặt: Hiển thị rõ đảng viên nào đã nạp mẫu khuôn mặt, hỗ trợ chụp đăng ký mẫu trực tiếp.
- Danh hiệu thi đua & Khen thưởng: Quản lý lịch sử khen thưởng theo từng năm (Chiến sĩ thi đua, Đảng viên hoàn thành xuất sắc nhiệm vụ, Huy hiệu Đảng,...).

---

## 3. ĐÁNH GIÁ ĐIỂM MẠNH CỦA HỆ THỐNG

1. **Trải nghiệm người dùng (UX/UI) chuẩn mực**:
   - Sử dụng tông màu đỏ cờ (`crimson`), xanh navy quân đội/công quyền và nền kem nhã nhặn, vừa trang nghiêm vừa mang tính công nghệ hiện đại.
   - Thao tác rõ ràng, có nút "Quay lại trang tổng quan" trên các màn hình chi tiết, tối ưu trên cả điện thoại di động của đảng viên.
2. **Giải quyết đúng điểm nghẽn của sinh hoạt Đảng cơ sở**:
   - Khắc phục tình trạng "đi muộn về sớm", ký hộ điểm danh.
   - Giảm tải áp lực cho đồng chí thư ký trong việc ghi chép biên bản cuộc họp kéo dài nhiều tiếng đồng hồ.
3. **Phân định ranh giới dữ liệu chuẩn xác**:
   - Đảm bảo tính riêng tư: Đảng viên chỉ thấy dữ liệu và hoạt động của chính mình.
   - Tách biệt vai trò quản trị hệ thống (`admin`) với danh sách tổ chức Đảng (`chair` và `member`).

---

## 4. NHỮNG GÌ CẦN CẢI THIỆN VÀ PHÁT TRIỂN TIẾP THEO

Mặc dù hệ thống đã có bộ tính năng cốt lõi rất hoàn chỉnh cho việc điểm danh và tạo biên bản, để đáp ứng chuẩn mực vận hành thực tế tại các cơ quan Đảng ủy và hướng tới triển khai diện rộng, cần cải thiện các nhóm vấn đề sau:

### 4.1. Cải thiện về mặt Nghiệp vụ công tác Đảng (Business Features)

1. **Biểu quyết điện tử (Online Voting / Nghị quyết Chi bộ)**:
   - *Hiện trạng*: Chưa có tính năng biểu quyết trong cuộc họp.
   - *Đề xuất*: Trong cuộc họp sinh hoạt chi bộ, Bí thư đưa ra các chỉ tiêu/nghị quyết để Chi bộ biểu quyết (Tán thành / Không tán thành / Ý kiến khác). Cần bổ sung màn hình biểu quyết trực tiếp trên điện thoại của đảng viên và thống kê kết quả ngay tức thì lên màn hình máy chiếu của Chủ trì.

2. **Thư viện Tài liệu & Học tập Nghị quyết**:
   - *Hiện trạng*: Chưa có nơi lưu trữ văn bản, tài liệu sinh hoạt định kỳ.
   - *Đề xuất*: Bổ sung mục "Tài liệu sinh hoạt" cho phép Chủ trì tải lên:
     - Dự thảo nghị quyết, báo cáo tháng của Chi bộ.
     - Bản tin Thông tin nội bộ (do Ban Tuyên giáo phát hành hàng tháng).
     - Văn bản, chỉ thị của Đảng ủy cấp trên để đảng viên đọc trước khi họp.

3. **Quản lý thu nộp Đảng phí điện tử**:
   - *Hiện trạng*: Chưa theo dõi việc đóng đảng phí.
   - *Đề xuất*: Bổ sung module tính toán mức đóng đảng phí hàng tháng theo bậc lương/thu nhập quy định của Trung ương, theo dõi trạng thái đã nộp / chưa nộp, tích hợp quét mã QR thanh toán ngân hàng (VietQR).

4. **Đánh giá, xếp loại chất lượng Đảng viên cuối năm**:
   - *Hiện trạng*: Chỉ mới có mục khen thưởng.
   - *Đề xuất*: Xây dựng module tự chấm điểm và đánh giá phân loại đảng viên (Hoàn thành xuất sắc, Hoàn thành tốt, Hoàn thành, Không hoàn thành nhiệm vụ) theo hướng dẫn của Ban Tổ chức Trung ương.

---

### 4.2. Cải thiện về mặt Trải nghiệm & Thể thức văn bản (UI/UX & Formatting)

1. **Xuất file Biên bản họp chuẩn thể thức văn bản của Đảng**:
   - *Hiện trạng*: Biên bản hiện chỉ xem trên giao diện web hoặc xuất dạng text/markdown đơn giản.
   - *Đề xuất*: Tích hợp thư viện xuất file `.docx` / `.pdf` chuẩn theo **Quy định của Ban Bí thư về thể thức văn bản của Đảng** và Nghị định 30/2020/NĐ-CP:
     - Tiêu ngữ: ĐẢNG CỘNG SẢN VIỆT NAM.
     - Tên cơ quan ban hành, số ký hiệu, địa danh ngày tháng.
     - Font chữ tiêu chuẩn (Times New Roman), căn lề chuẩn, phần nơi nhận, chữ ký của Bí thư và Thư ký.

2. **Chế độ trợ năng cho Đảng viên cao tuổi (Accessibility)**:
   - *Hiện trạng*: Font chữ và kích thước nút bấm đang theo chuẩn web thông thường.
   - *Đề xuất*: Bổ sung nút phóng to cỡ chữ (Font scaling) và chế độ tương phản cao để các đồng chí đảng viên cao tuổi, hưu trí dễ dàng thao tác trên điện thoại.

---

### 4.3. Cải thiện về mặt Kỹ thuật & Hạ tầng (Technical & Security)

1. **Nâng cấp Cơ sở dữ liệu cho môi trường Production**:
   - *Hiện trạng*: Đang dùng SQLite file cục bộ. Rất tốt cho giai đoạn thử nghiệm và triển khai đơn chi bộ.
   - *Đề xuất*: Khi mở rộng cho Đảng ủy toàn quận, huyện hoặc tổng công ty (hàng trăm chi bộ, hàng vạn đảng viên), cần chuyển đổi sang **PostgreSQL** kết hợp ORM (Drizzle hoặc Prisma) để quản lý migration, hỗ trợ phân tán tải và sao lưu tự động.

2. **Công nghệ Nhận diện khuôn mặt nâng cao (Anti-spoofing / Liveness Detection)**:
   - *Hiện trạng*: Hệ thống nhận diện qua ảnh chụp webcam; có nguy cơ bị gian lận nếu ai đó dùng ảnh chụp màn hình điện thoại của người khác đưa trước camera.
   - *Đề xuất*: Bổ sung thuật toán kiểm tra thực thể sống (**Liveness Check**): yêu cầu người dùng chớp mắt, quay nhẹ mặt sang trái/phải hoặc cử động trước khi hệ thống chấp nhận điểm danh.

3. **Chế độ Ngoại tuyến (Offline Mode / PWA)**:
   - *Hiện trạng*: Yêu cầu có kết nối mạng liên tục với server.
   - *Đề xuất*: Trong một số hội trường kín hoặc tầng hầm, sóng 4G/Wi-Fi có thể bị chập chờn. Cần xây dựng dạng **PWA (Progressive Web App)** với Local Cache, cho phép điểm danh offline và tự động đẩy dữ liệu lên server khi thiết bị kết nối mạng trở lại.

4. **Tích hợp Thông báo đa kênh (Push Notification / Zalo ZNS / SMS)**:
   - *Hiện trạng*: Thông báo chỉ hiển thị trong chuông thông báo trên web.
   - *Đề xuất*: Tích hợp gửi thông báo nhắc lịch họp sinh hoạt chi bộ trước 24 giờ và trước 30 phút qua Zalo Official Account (ZNS) hoặc Web Push Notification để hạn chế tình trạng đảng viên quên giờ họp.

5. **Xử lý âm thanh AI theo luồng thời gian thực (Real-time Speech-to-Text Streaming)**:
   - *Hiện trạng*: Ghi âm xong toàn bộ buổi họp mới gửi file lên Whisper xử lý (batch processing). Buổi họp dài (2-3 tiếng) sẽ mất vài phút để giải mã.
   - *Đề xuất*: Chuyển sang cơ chế streaming audio qua WebSocket, hiển thị phụ đề trực tiếp từng phát biểu của đại biểu ngay trên màn hình theo thời gian thực.

---

## 5. LỘ TRÌNH TRIỂN KHAI ĐỀ XUẤT (ROADMAP)

```
Giai đoạn 1 (Ngắn hạn: 1 - 2 tuần)
├── Xuất biên bản họp chi bộ ra file Word (.docx) chuẩn thể thức văn bản Đảng
├── Module Thư viện tài liệu / Văn kiện sinh hoạt chi bộ
└── Tích hợp Liveness Detection cơ bản chống chụp ảnh giả mạo

Giai đoạn 2 (Trung hạn: 1 tháng)
├── Module Biểu quyết điện tử trực tiếp trong phiên họp
├── Quản lý đóng Đảng phí và quét mã VietQR
└── Thông báo nhắc lịch họp qua Zalo / Web Push

Giai đoạn 3 (Dài hạn: 2 - 3 tháng)
├── Chuyển đổi CSDL sang PostgreSQL phục vụ mô hình nhiều Đảng bộ (Multi-tenant)
├── Hỗ trợ PWA & Điểm danh Offline khi mất mạng
└── Module Tự đánh giá và xếp loại đảng viên cuối năm
```

---

## 6. KẾT LUẬN

Hệ thống **Sổ tay Đảng ủy điện tử** hiện tại đã đạt độ hoàn thiện cao về mặt kiến trúc, mỹ thuật và các tính năng trọng yếu: **Điểm danh thông minh** và **Trợ lý AI biên bản cuộc họp**. Các quy tắc phân quyền, bảo mật cá nhân của đảng viên và quản trị hệ thống đã được phân định ranh giới chặt chẽ.

Những đề xuất cải tiến nêu trên sẽ là cơ sở vững chắc để phát triển sản phẩm từ một công cụ hỗ trợ điểm danh sinh hoạt trở thành một **Nền tảng Quản trị Đảng bộ Số toàn diện**, sẵn sàng áp dụng rộng rãi tại các cơ quan, đơn vị, doanh nghiệp và trường học.
