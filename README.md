# Sổ tay Đảng ủy

PWA quản lý cuộc họp, điểm danh khuôn mặt, hồ sơ đảng viên và biên bản họp.

## Chạy local

```bash
npm install
npm run seed
npm run dev
```

- Web: http://localhost:5173
- API: http://localhost:4000
- Health: http://localhost:4000/health

Sao chép `.env.example` thành `.env` trong thư mục `apps/api` hoặc đặt biến môi trường ở cấp process. Khi chưa có API key AI, backend chạy chế độ demo cho transcription/summary.

## Tài khoản demo

| Tài khoản | Mật khẩu | Vai trò |
|---|---|---|
| admin | admin123 | Quản trị viên |
| chair | chair123 | Chủ trì cuộc họp |
| member | member123 | Đảng viên |
| member2 | member123 | Đảng viên |
| member3 | member123 | Đảng viên |

## API chính

- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET/PATCH /api/members/me`
- `GET /api/members` (admin/chair)
- `GET /api/members/:id`
- `POST/DELETE /api/members/:id/awards` (admin/chair)
- `POST /api/members/:id/face` (admin/chair)
- `GET/POST /api/meetings`
- `POST /api/meetings/:id/attendance`
- `GET /api/meetings/:id/attendance` (admin/chair)
- `POST /api/absences/report`
- `GET/PATCH /api/absences/reports` (admin/chair)
- `POST /api/recordings/:meetingId/recordings` (admin/chair)
- `GET /api/recordings/:meetingId/minutes`
- `POST /api/face/match`

## AI production mode

Đặt `OPENAI_API_KEY` để bật OpenAI transcription + summary. Có thể tùy chỉnh `TRANSCRIBE_MODEL` (mặc định `gpt-4o-mini-transcribe`) và `SUMMARY_MODEL` (mặc định `gpt-4o-mini`). Không đặt key thì API vẫn nhận upload nhưng trả về nội dung demo, giúp phát triển UI và flow mà không phát sinh chi phí.

## Lưu ý cloud

SQLite cần persistent volume và chỉ nên chạy một API instance trong MVP. Audio không lưu trong SQLite; production nên thay `STORAGE_DIR` bằng object storage private, mã hóa backup, HTTPS, secret manager và đổi `JWT_SECRET`.
