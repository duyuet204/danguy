# Sổ tay Đảng ủy (DANGUY)

Ứng dụng web (PWA) hỗ trợ quản lý sinh hoạt chi bộ/đảng ủy: quản lý cuộc họp, điểm danh bằng nhận diện khuôn mặt kết hợp xác thực GPS, ghi âm cuộc họp, tạo biên bản tự động bằng AI, xuất file Word/PDF và quản lý hồ sơ đảng viên.

---

## Tính năng chính

- **Quản lý cuộc họp**: Tạo lịch họp, theo dõi danh sách tham dự, lịch sử điểm danh cá nhân và toàn cuộc họp.
- **Điểm danh khuôn mặt & GPS**: Nhận diện khuôn mặt qua camera (InsightFace ArcFace 512-d) kết hợp kiểm tra khoảng cách GPS tại hội trường.
- **Ghi âm & AI Biên bản họp**: Ghi âm trực tiếp hoặc tải lên file âm thanh, tự động chuyển giọng nói thành văn bản và tóm tắt biên bản qua OpenAI (có chế độ demo khi chưa cấu hình API key).
- **Xuất biên bản**: Xuất biên bản cuộc họp ra định dạng `.docx` (Word) và `.pdf` chuẩn tiếng Việt.
- **Quản lý đảng viên & Khen thưởng**: Hồ sơ đảng viên, phân quyền (`admin`, `chair`, `member`), khen thưởng, báo vắng có phép.

---

## Kiến trúc & Cấu trúc thư mục

Dự án tổ chức theo mô hình monorepo (`npm workspaces`) gồm 3 thành phần:

```text
danguy/
├── apps/
│   ├── web/                 # Frontend: React 18, Vite, TailwindCSS, React Router
│   ├── api/                 # Backend: Node.js (>= 22.5), Express, TypeScript, node:sqlite
│   └── face-service/        # Microservice Python: Flask + InsightFace (cổng 4010)
├── .github/workflows/
│   └── deploy.yml           # CI/CD tự động build & deploy lên VPS qua SSH
├── data/                    # Cơ sở dữ liệu SQLite (danguy.db) - không commit lên Git
├── storage/                 # File ghi âm cuộc họp - không commit lên Git
├── .env.example             # Mẫu biến môi trường
├── ecosystem.config.cjs     # Cấu hình PM2 cho production (danguy-api & danguy-face)
├── nginx.conf.example       # Cấu hình Nginx reverse proxy mẫu
└── DEPLOYMENT_GUIDE.md      # Hướng dẫn chi tiết triển khai VPS từ A-Z
```

---

## Yêu cầu hệ thống

- **Node.js**: **>= 22.5.0** *(Bắt buộc — Backend sử dụng module tích hợp `node:sqlite`, phiên bản Node thấp hơn sẽ báo lỗi `Cannot find module 'node:sqlite'`)*.
- **Python**: **3.10+** cùng `flask`, `numpy`, `insightface`, `onnxruntime`, `opencv-python` (dùng cho `apps/face-service`).
- **Font chữ** *(khi xuất PDF trên Linux/VPS)*: cần font `Times New Roman` (`ttf-mscorefonts-installer` hoặc đặt file `.ttf` vào `apps/api/fonts/`).

---

## Cài đặt & Chạy trên máy cá nhân (Local)

### 1. Cài đặt dependencies
```bash
# Cài các gói Node.js cho toàn bộ workspaces (web + api)
npm install

# Cài dependencies cho Python face-service (nếu chưa có)
pip install -r apps/face-service/requirements.txt
```

### 2. Cấu hình biến môi trường
Sao chép file mẫu `.env.example` thành `.env` ở thư mục gốc (hoặc trong `apps/api/`):
```bash
cp .env.example .env
```

### 3. Khởi tạo dữ liệu mẫu & Chạy dev
```bash
# Tạo database SQLite và tài khoản mẫu (chỉ cần chạy lần đầu)
npm run seed

# Chạy đồng thời Frontend (5173) và Backend API (4000)
npm run dev
```

Nếu cần sử dụng tính năng nhận diện khuôn mặt ở local, mở thêm một terminal để chạy `face-service`:
```bash
python apps/face-service/face_service.py
```

### 4. Địa chỉ truy cập Local
- **Web Frontend**: http://localhost:5173
- **Backend API**: http://localhost:4000
- **Health check**: http://localhost:4000/health
- **Face Service**: http://127.0.0.1:4010

---

## Biến môi trường (`.env`)

| Biến | Mặc định | Mô tả |
|---|---|---|
| `PORT` | `4000` | Cổng chạy Backend API |
| `DATA_DIR` | `./data` | Thư mục lưu file SQLite (`danguy.db`) |
| `STORAGE_DIR` | `./storage` | Thư mục lưu file ghi âm cuộc họp |
| `JWT_SECRET` | *(bắt buộc đổi)* | Chuỗi bí mật ký JWT (tạo bằng `openssl rand -hex 32` khi deploy) |
| `WEB_ORIGIN` | `http://localhost:5173` | Domain frontend được phép CORS (cách nhau bởi dấu `,` nếu nhiều nguồn) |
| `OPENAI_API_KEY` | *(trống)* | API key OpenAI để bật chuyển âm thanh & tóm tắt biên bản thật |
| `TRANSCRIBE_MODEL` | `gpt-4o-mini-transcribe` | Model OpenAI dùng chuyển giọng nói thành văn bản |
| `SUMMARY_MODEL` | `gpt-4o-mini` | Model OpenAI dùng tóm tắt biên bản họp |
| `FACE_MATCH_THRESHOLD` | `0.7` | Ngưỡng cosine similarity khi so khớp khuôn mặt |
| `FACE_SERVICE_PORT` | `4010` | Cổng chạy `apps/face-service/face_service.py` |

> **Chế độ AI Demo**: Nếu để trống `OPENAI_API_KEY`, hệ thống vẫn nhận upload file ghi âm và trả về nội dung biên bản mẫu để phát triển/kiểm thử giao diện mà không phát sinh chi phí.

---

## Tài khoản demo

Sau khi chạy `npm run seed`, hệ thống tạo sẵn các tài khoản sau:

| Tài khoản | Mật khẩu | Vai trò |
|---|---|---|
| `admin` | `admin123` | Quản trị viên |
| `chair` | `chair123` | Chủ trì cuộc họp |
| `member` | `member123` | Đảng viên |
| `member2` | `member123` | Đảng viên |
| `member3` | `member123` | Đảng viên |

> **Lưu ý bảo mật**: Đổi mật khẩu tài khoản `admin` ngay sau khi deploy lên môi trường thật.

---

## Các lệnh NPM chính

| Lệnh | Công dụng |
|---|---|
| `npm run dev` | Chạy song song `web` và `api` ở chế độ development |
| `npm run dev:web` | Chỉ chạy Frontend Vite (`apps/web`) |
| `npm run dev:api` | Chỉ chạy Backend API (`apps/api`) |
| `npm run build` | Build production cho cả `web` (`apps/web/dist`) và `api` (`apps/api/dist`) |
| `npm run start` | Chạy Backend API đã build (`node apps/api/dist/index.js`) |
| `npm run typecheck` | Kiểm tra lỗi TypeScript trên toàn bộ workspaces |
| `npm run seed` | Khởi tạo database và dữ liệu mẫu ban đầu |
| `npm run tunnel` | Mở Cloudflare Tunnel trỏ vào `localhost:5173` để test trên điện thoại |

---

## API chính

- **Xác thực**: `POST /api/auth/login`, `GET /api/auth/me`
- **Đảng viên & Khen thưởng**: `GET/PATCH /api/members/me`, `GET /api/members` (`admin`/`chair`), `GET /api/members/:id`, `POST/DELETE /api/members/:id/awards` (`admin`/`chair`), `POST /api/members/:id/face` (`admin`/`chair`)
- **Cuộc họp & Điểm danh**: `GET/POST /api/meetings`, `POST /api/meetings/:id/attendance`, `GET /api/meetings/:id/attendance` (`admin`/`chair`)
- **Báo vắng**: `POST /api/absences/report`, `GET/PATCH /api/absences/reports` (`admin`/`chair`)
- **Ghi âm & Biên bản**: `POST /api/recordings/:meetingId/recordings` (`admin`/`chair`), `GET /api/recordings/:meetingId/minutes`
- **Nhận diện khuôn mặt**: `POST /api/face/match`

---

## Triển khai lên VPS (Production & GitHub Actions)

Xem hướng dẫn từng bước tại [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md). Tóm tắt các yêu cầu quan trọng khi đưa lên VPS:

1. **Bắt buộc HTTPS (Tên miền + SSL)**: Trình duyệt chặn hoàn toàn Camera, Microphone và GPS nếu truy cập qua `http://<IP>`. Cần trỏ tên miền về VPS và cấp SSL bằng Certbot theo mẫu [nginx.conf.example](nginx.conf.example).
2. **PM2 & SQLite**: Sử dụng [ecosystem.config.cjs](ecosystem.config.cjs) để chạy `danguy-api` (1 instance duy nhất cho SQLite WAL) và `danguy-face`.
3. **Tự động deploy qua GitHub Actions**: Workflow [.github/workflows/deploy.yml](.github/workflows/deploy.yml) tự động kiểm tra build, backup `data/`, `storage/`, `.env` và deploy lên `/var/www/danguy` mỗi khi push lên nhánh `main`. Cần cấu hình 4 secrets trong **Settings → Environments → `production`** trên GitHub:
   - `VPS_HOST`
   - `VPS_USER`
   - `VPS_SSH_KEY`
   - `VPS_PORT`
4. **Sao lưu dữ liệu**: Luôn backup định kỳ thư mục `data/` (chứa `danguy.db`) và `storage/` (chứa file ghi âm).
