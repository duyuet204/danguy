# Kế hoạch cải tiến Giai đoạn 1 — Sổ tay Đảng ủy điện tử

## Context (vì sao làm)

Hệ thống hiện có (Node + `node:sqlite` + Express phía `apps/api`, React/Vite phía `apps/web`) đã chạy tốt phần **điểm danh khuôn mặt + AI biên bản**. Báo cáo `PHAN_TICH_HE_THONG_VA_DE_XUAT_CAI_TIEN.md` chỉ ra các điểm chưa đạt chuẩn vận hành. Theo lựa chọn của bạn, plan này **chỉ chi tiết Giai đoạn 1** (3 tính năng) và **xuất .docx/.pdf chạy server-side trong API**:

1. **Xuất biên bản họp ra .docx / .pdf chuẩn thể thức văn bản Đảng** (thay nút "Xuất PDF" hiện tại — hiện là nút chết, chưa có API).
2. **Module Thư viện tài liệu / Văn kiện sinh hoạt chi bộ** (nơi hiện chưa tồn tại).
3. **Liveness Detection cơ bản chống chụp ảnh giả mạo** (hiện nhận diện bằng 1 khung hình đơn lẻ, chưa chống spoofing).

Các tính năng Giai đoạn 2–3 (biểu quyết, đảng phí, thông báo, PostgreSQL, PWA, xếp loại cuối năm) **không nằm trong scope** — ghi vắn tắt ở cuối plan để khỏi quên.

---

## A. Xuất biên bản .docx / .pdf chuẩn thể thức văn bản Đảng (server-side)

### 1. Chuẩn hóa dữ liệu biên bản (4 phần tiêu chuẩn)
Báo cáo §2.4 yêu cầu biên bản có **4 phần**: (1) nội dung chính, (2) ý kiến thảo luận & kết luận chủ trì, (3) bảng phân công nhiệm vụ, (4) thống kê điểm danh. Hiện `ai.ts` trả về `summary` dạng text tự do.

- **`apps/api/src/ai.ts`** — đổi prompt Claude để trả về **JSON nghiêm ngặt**:
  ```
  { noiDungChinh: string, ketLuan: string,
    nhiemVu: [{ nhanVien, nhiemVu, hanChien }], diemDanh: string }
  ```
  (giữ chế demo fallback trả JSON rỗng tương ứng). Hàm trả về mới: `transcribeAndSummarize → { transcript, sections }`.
  - **Phần 4 (thống kê điểm danh) không do AI sinh** — lấy từ DB thật (số có mặt/vắng) để chính xác; exporter tự ghép.

- **`apps/api/src/db.ts`** — migration an toàn (khối `migrations` cuối file): thêm cột
  `minutes.sections_json TEXT` (lưu JSON 4 phần). Giữ `summary` (text) cho hiển thị legacy.

- **`apps/api/src/routes/recordings.ts`** — khi AI xử lý xong, `UPDATE minutes SET sections_json = ?` thêm JSON; `GET /:meetingId/minutes` trả về cả `sections_json` (parse an toàn).

### 2. Model + trình xuất file
- **Mới `apps/api/src/export/minutes-doc.ts`** — `buildMinutesDocument(meeting, minutes, attendanceRows, users) → MinutesDoc`
  - Trích xuất một lần, dùng chung cho cả docx & pdf:
    tiêu ngữ `ĐẢNG CỘNG SẢN VIỆT NAM`, tên cơ quan ban hành (unit), số–ký hiệu, địa danh + ngày,
    tiêu đề, 4 phần (phân công thành bảng), nơi nhận, khối chữ ký (Bí thư / Thư ký).
- **Mới `apps/api/src/export/docx.ts`** — `renderMinutesDocx(doc): Buffer` dùng thư viện **`docx`**:
  Times New Roman, cỡ chữ + lề chuẩn, bảng phân công, chữ ký 2 cột.
- **Mới `apps/api/src/export/pdf.ts`** — `renderMinutesPdf(doc): Buffer` dùng **`pdfkit`**:
  đăng ký font TTF ở `apps/api/fonts/TimesNewRoman.ttf` nếu có, không có thì fallback Helvetica.
  (TTF là asset deployment, **gitignore** — ghi chú cách đặt; docx vẫn là nguồn "chuẩn" fidelity cao nhất.)

- **Mới `apps/api/src/routes/minutes-export.ts`** (mount `app.use('/api/meetings', minutesExportRouter)` bên cạnh router cũ ở `index.ts`):
  - `GET /api/meetings/:id/minutes/docx` → `Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `Content-Disposition: attachment; filename=...`.
  - `GET /api/meetings/:id/minutes/pdf` → `Content-Type: application/pdf`.
  - Cả hai: `authRequired` + `requireRole('admin','chair')`; 404 nếu chưa có minutes; 404/422 nếu minutes đang `processing`/`failed`.
- **`apps/api/src/index.ts`** — import & mount router mới.

### 3. Frontend — nút xuất thật + xem nội dung thật
- **`apps/web/src/lib/api.ts`** — thêm `downloadFile(path, filename)` (fetch kèm `Authorization` → `blob` → `URL.createObjectURL` → trigger tải xuống). `api()` hiện không xử lý binary.
- **`apps/web/src/App.tsx`** (khối `Minutes`, ~dòng 1070):
  - Thay nút "Xuất PDF" (đang chết) bằng 2 nút **Xuất .docx / .pdf** gọi `downloadFile('/api/meetings/'+id+'/minutes/docx')`.
  - Thay nội dung `mockMinutes` bằng minutes thật: `GET /api/recordings/:id/minutes` → render 4 phần (`sections_json`), giữ mock làm placeholder khi chưa có dữ liệu.
- **`apps/web/src/types.ts`** — thêm `MinutesSections` (4 phần + bảng nhiệm vụ) và mở rộng item meeting ở list minutes có `sections?`.

### 4. Dependencies
- `apps/api/package.json`: thêm `docx`, `pdfkit`; dev thêm `@types/pdfkit`.

---

## B. Module Thư viện tài liệu / Văn kiện sinh hoạt chi bộ

### 1. Schema (mới)
- **`apps/api/src/db.ts`** — thêm bảng:
  - `documents` (id, title, category, file_path, file_name, mime, size, uploaded_by, meeting_id NULL, created_at)
    - `category`: `'nguy_quyet' | 'bao_cao' | 'thong_bao' | 'van_ban'` (dự thảo nghị quyết / báo cáo / bản tin nội bộ / văn bản cấp trên). `meeting_id` tùy chọn — gắn tài liệu "đọc trước khi họp".
  - migration theo đúng pattern `CREATE TABLE IF NOT EXISTS` ở đầu file.

### 2. API (mới `apps/api/src/routes/documents.ts`)
Reuse pattern multer + `STORAGE_DIR` từ `recordings.ts`:
- `POST /api/documents` (admin/chair, multer `single('file')`, lưu `STORAGE_DIR/docs`, giới hạn ~50MB, validate MIME/kích thước).
- `GET /api/documents?category=&meetingId=` (list; mọi role được xem, quản lý chỉ admin/chair).
- `GET /api/documents/:id/download` (auth; stream file, `Content-Disposition`).
- `DELETE /api/documents/:id` (admin).
- **`apps/api/src/index.ts`** — mount `/api/documents`.

### 3. Frontend
- **Mới `apps/web/src/components/DocumentLibrary.tsx`** — trang "Tài liệu sinh hoạt": upload (chair/admin) + danh sách theo category + nút tải về (dùng `downloadFile`).
- **`apps/web/src/App.tsx`** — thêm nav item `Tài liệu` (icon `FileText`) + `<Route path="/documents">`.
- **`apps/web/src/auth.tsx`** — thêm quyền `documents` vào `admin` & `chair`.

---

## C. Liveness Detection cơ bản (chống chụp ảnh giả mạo)

Hiện `lib/face.ts` gọi `getFaceEmbedding` trên **1 khung hình** rồi gửi server → ai cầm ảnh chụp màn hình người khác đưa trước camera vẫn khớp. Cách "cơ bản" (không SDK trả phí) dựa vào **68 landmarks** face-api đã có:

- **`apps/web/src/lib/face.ts`** — thêm `getFaceEmbeddingWithLiveness(video, onProgress)`:
  - Chạy ~3s, mẫu ~4 khung/hệ (mỗi 250–300ms); mỗi khung: `detectSingleFace().withFaceLandmarks68().withFaceDescriptor()`.
  - **EAR (Eye Aspect Ratio)** từ landmark mắt (bộ 36–39 / 42–45): `EAR = (|d(p1,p4)|+|d(p2,p3)|) / (|d(p1,p3)| + ε)`; **nhắm mắt** khi EAR tụt qua ngưỡng (~0.18) trong khi trạng thái mở > 0.24 → bắt được 1 lần chớp.
  - **Motion/head-turn**: theo dõi centroid 68 landmark; độ dịch chuyển tổng hợp vượt ngưỡng nhỏ → có cử động (ảnh tĩnh giữ nguyên sẽ ~0 → loại).
  - **Pass** khi: face hiện diện trong ≥ quorum khung **VÀ** (có 1 chớp mắt **HOẶC** centroid dịch chuyển đủ). Fail → thông báo "Không xác nhận được khuôn mặt sống. Hãy nhìn thẳng, chớp mắt và quay nhẹ đầu."
  - Trả về `{ embedding, liveness: boolean, reason? }`.
- **`apps/web/src/App.tsx`** (khối `Attendance.scan()`, ~dòng 761) — thay `matchFaceOnServer` bằng phiên bản có liveness (vẫn dùng cùng `matchFaceOnServer`, thêm tham số `liveness`); thêm **chip hướng dẫn** trong khung camera ("Chớp mắt & quay nhẹ đầu"). Đăng ký khuôn mặt (`FaceRegister`) cũng áp liveness khi cần.
- **`apps/web/src/lib/face.ts`** — `matchFaceOnServer` thêm field `liveness` trong payload.
- **`apps/api/src/routes/face.ts`** — nhận `liveness` (boolean, optional) và ghi vào attendance.
- **`apps/api/src/db.ts`** — migration `ALTER TABLE attendance ADD COLUMN liveness INTEGER` (NULL cho bản cũ); giữ cho audit.

> Giới hạn (thành thật): EAR + motion là heuristic chống "cầm ảnh chụp tĩnh", không chống video sâu/shallow giả lập hoàn toàn. Ghi chú trong plan rằng đây là **liveness cơ bản** đúng như đề xuất "cơ bản" trong báo cáo.

---

## Danh sách file cần sửa / thêm

**Mới (backend)**: `apps/api/src/export/minutes-doc.ts`, `apps/api/src/export/docx.ts`, `apps/api/src/export/pdf.ts`, `apps/api/src/routes/minutes-export.ts`, `apps/api/src/routes/documents.ts`

**Sửa (backend)**: `apps/api/src/db.ts` (2 migration: `minutes.sections_json`, `attendance.liveness` + bảng `documents`), `apps/api/src/ai.ts`, `apps/api/src/routes/recordings.ts`, `apps/api/src/routes/face.ts`, `apps/api/src/index.ts` (mount 2 router), `apps/api/package.json` (deps), `.gitignore` (`fonts/*.ttf`)

**Mới (frontend)**: `apps/web/src/components/DocumentLibrary.tsx`

**Sửa (frontend)**: `apps/web/src/App.tsx` (Minutes: nút xuất thật + nội dung thật; Attendance: liveness; nav + route `/documents`), `apps/web/src/lib/face.ts` (liveness + field), `apps/web/src/lib/api.ts` (downloadFile), `apps/web/src/types.ts`, `apps/web/src/auth.tsx` (quyền `documents`)

---

## Verification (chưa có runner test trong repo — dùng typecheck + E2E tay)

1. **Typecheck**: `npm run typecheck` trong `apps/api` lẫn `apps/web` (cả 2 có script này).
2. **Seed + chạy**: `npm run seed` rồi `npm run dev:api` (root `package.json`) và `npm run dev` (web).
3. **A – Xuất file**: tạo cuộc họp → upload ghi âm (chờ AI, hoặc chế demo) → mở trang *Biên bản họp* → bấm **Xuất .docx / .pdf** → mở file: kiểm tra tiêu ngữ, Times New Roman, bảng phân công, chữ ký Bí thư/Thư ký.
4. **B – Thư viện**: (vai chair/admin) upload 1 tài liệu → hiện trong danh sách theo category → bấm tải về được file gốc.
5. **C – Liveness**: tại *Điểm danh*, đưa **ảnh chụp tĩnh** (in/màn hình) trước camera → hệ thống **từ chối**; người thật chớp mắt + quay nhẹ → **điểm danh thành công**; kiểm tra cột `attendance.liveness` trong DB.
6. **Phân quyền**: tài khoản `member` KHÔNG thấy nút xuất docx/pdf, KHÔNG upload/xóa tài liệu.

---

## Vắn tắt Giai đoạn 2 & 3 (chưa lập kế hoạch, chỉ ghi nhớ)

- **GĐ2**: Biểu quyết điện tử trong phiên họp (bảng `votes`, luồng "Tán thành/Không/Ý kiến khác" trên điện thoại + tổng kết lên màn chủ trì); Quản lý đảng phí (tính mức, trạng thái, quét VietQR); Nhắc lịch họp qua Web Push / Zalo ZNS (thay `mockNotifications` hiện là data giả).
- **GĐ3**: Chuyển CSDL sang PostgreSQL + ORM (Drizzle/Prisma) cho multi-tenant nhiều chi bộ; PWA + điểm danh offline (Local Cache, sync khi có mạng); Module tự đánh giá/xếp loại đảng viên cuối năm (thay thế phần khen thưởng hiện có).
