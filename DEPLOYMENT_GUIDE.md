# HƯỚNG DẪN TRIỂN KHAI HỆ THỐNG LÊN VPS (DEPLOYMENT GUIDE)
## DỰ ÁN: SỔ TAY ĐẢNG ỦY ĐIỆN TỬ (DANGUY)

Tài liệu này cung cấp toàn bộ quy trình kiểm tra, chuẩn bị và các bước thực tế để đưa hệ thống từ môi trường phát triển (Localhost) lên máy chủ ảo (VPS) hoạt động ổn định và bảo mật.

---

## 1. NHỮNG YÊU CẦU BẮT BUỘC TRƯỚC KHI DEPLOY

### ⚠️ 1.1. Bắt buộc có Tên miền và HTTPS (SSL)
- **Lý do kỹ thuật**: Hệ thống có 3 tính năng cốt lõi sử dụng API trình duyệt:
  1. **Camera (Webcam)**: Nhận diện khuôn mặt điểm danh (`navigator.mediaDevices.getUserMedia`).
  2. **Microphone**: Ghi âm cuộc họp để AI tạo biên bản.
  3. **Geolocation (GPS)**: Xác thực khoảng cách hội trường.
- **Quy định bảo mật trình duyệt**: Các trình duyệt hiện đại (Chrome, Safari trên iOS, Edge) **CHẶN HOÀN TOÀN** quyền truy cập Camera/Mic/GPS nếu truy cập qua `http://` (trừ `localhost`). Truy cập qua địa chỉ IP thô `http://<IP-VPS>` sẽ làm các tính năng này không hoạt động.
- **Giải pháp**: Phải có tên miền (hoặc subdomain như `danguy.tenmien.com`) trỏ về IP của VPS và cài SSL miễn phí qua **Let's Encrypt (Certbot)**.

---

### ⚠️ 1.2. Yêu cầu phiên bản Node.js: BẮT BUỘC >= 22.5.0
- **Lý do kỹ thuật**: Backend sử dụng module SQLite đồng bộ có sẵn của Node.js:
  ```ts
  import { DatabaseSync } from 'node:sqlite'
  ```
- Module này **chỉ có từ Node.js v22.5.0 trở lên**. Nếu VPS cài phiên bản cũ (như Node.js 18 hoặc 20 LTS mặc định của Ubuntu), backend sẽ gặp lỗi crash ngay lập tức: `Cannot find module 'node:sqlite'`.
- **Giải pháp**: Cài đặt **Node.js 22.x LTS** thông qua NodeSource repository.

---

### ⚠️ 1.3. Cài đặt Font chữ cho tính năng xuất PDF
- Tính năng xuất biên bản cuộc họp ra file PDF (`apps/api/src/export/pdf.ts`) cần font **Times New Roman** để hiển thị đúng dấu tiếng Việt (tránh lỗi font chữ).
- Trên Linux VPS (Ubuntu/Debian), cần cài gói `ttf-mscorefonts-installer` hoặc copy file `TimesNewRoman.ttf` vào thư mục `fonts/`.

---

## 2. CHUẨN BỊ MÁY CHỦ (VPS)

### 2.1. Cấu hình VPS khuyến nghị
- **Hệ điều hành**: Ubuntu 22.04 LTS hoặc 24.04 LTS.
- **CPU**: Tối thiểu 2 vCPU.
- **RAM**: Tối thiểu 2GB RAM (khuyến nghị 4GB để build frontend nhanh và mượt mà).
- **Ổ cứng**: Tối thiểu 20GB SSD (đủ chỗ cho CSDL SQLite và file ghi âm cuộc họp).

---

### 2.2. Cài đặt các gói phần mềm cơ bản trên VPS
Đăng nhập vào VPS qua SSH bằng quyền `root` hoặc `sudo`:

```bash
# 1. Cập nhật hệ thống
sudo apt update && sudo apt upgrade -y

# 2. Cài đặt các công cụ cần thiết
sudo apt install -y curl git ufw nginx certbot python3-certbot-nginx

# 3. Cài đặt Font tiếng Việt (Times New Roman)
sudo apt install -y ttf-mscorefonts-installer
# Khi cửa sổ EULA hiện ra, bấm phím TAB để chọn <Ok> và <Yes>
```

---

### 2.3. Cài đặt Node.js 22.x LTS & PM2
```bash
# Cài Node.js 22 từ NodeSource
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# Kiểm tra phiên bản (phải >= 22.5.0)
node -v
npm -v

# Cài đặt PM2 để quản lý tiến trình chạy ngầm
sudo npm install -g pm2
```

---

## 3. CÀI ĐẶT VÀ BUILD ỨNG DỤNG

### 3.1. Đưa mã nguồn lên VPS
```bash
# Tạo thư mục ứng dụng
sudo mkdir -p /var/www/danguy
sudo chown -R $USER:$USER /var/www/danguy

# Clone repo của bạn về thư mục này
git clone <URL_REPO_CUA_BAN> /var/www/danguy
cd /var/www/danguy
```

---

### 3.2. Cấu hình biến môi trường (`.env`)
Tạo file `.env` tại thư mục gốc `/var/www/danguy/.env`:

```bash
cp .env.example .env
nano .env
```

Nội dung chỉnh sửa quan trọng:
```env
# Cổng chạy backend API nội bộ
PORT=4000

# BẮT BUỘC ĐỔI: Chuỗi bí mật ký JWT (tạo chuỗi ngẫu nhiên bằng lệnh: openssl rand -hex 32)
JWT_SECRET=dien_chuoi_ngau_nhien_dai_o_day

# Domain chính thức của ứng dụng (để CORS cho phép)
WEB_ORIGIN=https://danguy.yourdomain.com

# Thư mục lưu trữ dữ liệu
DATA_DIR=/var/www/danguy/data
STORAGE_DIR=/var/www/danguy/storage

# Cấu hình AI (Tùy chọn: Nếu để trống hệ thống sẽ chạy chế độ demo văn bản)
OPENAI_API_KEY=sk-...
TRANSCRIBE_MODEL=gpt-4o-mini-transcribe
SUMMARY_MODEL=gpt-4o-mini
```

---

### 3.3. Cài đặt Dependencies và Build dự án
```bash
cd /var/www/danguy

# Cài đặt các gói phụ thuộc
npm install

# Build cả frontend (web) và backend (api)
npm run build

# Khởi tạo dữ liệu mẫu và tài khoản ban đầu (chỉ chạy 1 lần đầu)
npm run seed
```

> **Ghi chú**: Lệnh `npm run build` sẽ tạo ra:
> - `apps/web/dist`: Chứa toàn bộ giao diện tĩnh (HTML/CSS/JS) để Nginx phục vụ.
> - `apps/api/dist`: Chứa mã nguồn backend đã biên dịch từ TypeScript sang JavaScript.

---

## 4. KHỞI CHẠY BACKEND VỚI PM2

Sử dụng file cấu hình `ecosystem.config.cjs` đã được thiết lập sẵn trong repo:

```bash
cd /var/www/danguy

# Khởi chạy backend qua PM2
pm2 start ecosystem.config.cjs

# Xem trạng thái tiến trình
pm2 status

# Xem log thực tế của backend
pm2 logs danguy-api

# Lưu danh sách tiến trình để tự động chạy lại khi VPS khởi động lại (Reboot)
pm2 save
sudo pm2 startup
# (Làm theo dòng lệnh hướng dẫn xuất hiện trên màn hình nếu có)
```

---

## 5. CẤU HÌNH NGINX VÀ CẤP CHỨNG CHỈ SSL (HTTPS)

### 5.1. Tạo cấu hình Virtual Host Nginx
```bash
sudo nano /etc/nginx/sites-available/danguy
```

Sao chép nội dung cấu hình từ file `nginx.conf.example` hoặc dán cấu hình sau (thay thế `danguy.yourdomain.com` bằng tên miền thật):

```nginx
server {
    listen 80;
    server_name danguy.yourdomain.com;

    client_max_body_size 50M;

    # Phục vụ Frontend React SPA
    root /var/www/danguy/apps/web/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache tài nguyên tĩnh
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|json|bin|webmanifest)$ {
        expires 30d;
        add_header Cache-Control "public, no-transform";
    }

    # Reverse proxy sang Backend API (cổng 4000)
    location /api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_http_version 1.1;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_read_timeout 300s;
        proxy_connect_timeout 300s;
        proxy_send_timeout 300s;
    }

    location /health {
        proxy_pass http://127.0.0.1:4000/health;
        proxy_set_header Host $host;
    }
}
```

Kích hoạt cấu hình và kiểm tra:
```bash
sudo ln -s /etc/nginx/sites-available/danguy /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

### 5.2. Cấp chứng chỉ SSL miễn phí (Certbot)
Đảm bảo bạn đã trỏ bản ghi **A record** của tên miền về đúng IP của VPS:

```bash
sudo certbot --nginx -d danguy.yourdomain.com
```
Certbot sẽ tự động cấu hình HTTPS và tự gia hạn chứng chỉ khi hết hạn.

Kiểm tra lại trạng thái Nginx:
```bash
sudo systemctl status nginx
```

Bây giờ bạn có thể truy cập vào `https://danguy.yourdomain.com` bằng trình duyệt trên máy tính và điện thoại.

---

## 6. DANH MỤC KIỂM TRA SAU KHI DEPLOY (CHECKLIST)

Sau khi deploy xong, hãy kiểm tra lần lượt:

1. [ ] **Đăng nhập**: Dùng tài khoản `admin` / `admin123` đăng nhập thành công.
2. [ ] **Đổi mật khẩu admin**: Vào mục quản lý người dùng đổi ngay mật khẩu mặc định của admin.
3. [ ] **Quyền Camera & Nhận diện mặt**: Mở trang điểm danh trên điện thoại/máy tính xem trình duyệt có bật camera và nhận diện mặt mượt mà không (kiểm tra HTTPS).
4. [ ] **Ghi âm cuộc họp**: Thử bấm ghi âm cuộc họp 10 giây và lưu lại, kiểm tra file âm thanh được lưu vào thư mục `storage/`.
5. [ ] **Xuất biên bản Word & PDF**: Thử tải file `.docx` và `.pdf` về máy xem font chữ tiếng Việt có hiển thị chuẩn không.
6. [ ] **F5 tải lại trang**: Thử truy cập `/meetings`, `/members` rồi bấm F5 xem có bị lỗi 404 không (chứng tỏ cấu hình `try_files` Nginx hoạt động tốt).
7. [ ] **Sao lưu định kỳ**: Thiết lập lệnh cronjob định kỳ sao lưu thư mục `data/` và `storage/` lên Google Drive hoặc máy chủ khác.
