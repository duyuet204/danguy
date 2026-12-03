import 'dotenv/config'
import { join } from 'node:path'

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  DATA_DIR: process.env.DATA_DIR ?? join(process.cwd(), 'data'),
  STORAGE_DIR: process.env.STORAGE_DIR ?? join(process.cwd(), 'storage'),
  JWT_SECRET: process.env.JWT_SECRET ?? 'dev-secret-doi-truoc-khi-deploy',
  WEB_ORIGIN: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY ?? '',
  TRANSCRIBE_MODEL: process.env.TRANSCRIBE_MODEL ?? 'gpt-4o-mini-transcribe',
  SUMMARY_MODEL: process.env.SUMMARY_MODEL ?? 'gpt-4o-mini',
  // Microservice nhận diện khuôn mặt (InsightFace ArcFace, chạy bằng Python)
  FACE_SERVICE_URL: process.env.FACE_SERVICE_URL ?? 'http://127.0.0.1:4010',
  // Ngưỡng cosine similarity (ArcFace) để công nhận khuôn mặt. 0.7 phù hợp với
  // InsightFace buffalo_l qua webcam thực tế; tinh chỉnh qua .env nếu cần.
  FACE_MATCH_THRESHOLD: Number(process.env.FACE_MATCH_THRESHOLD ?? 0.7),
  // Cấu hình gửi mail Gmail SMTP
  SMTP_HOST: process.env.SMTP_HOST ?? 'smtp.gmail.com',
  SMTP_PORT: Number(process.env.SMTP_PORT ?? 465),
  SMTP_SECURE: process.env.SMTP_SECURE !== 'false',
  SMTP_USER: process.env.SMTP_USER ?? '',
  SMTP_PASS: process.env.SMTP_PASS ?? '',
  SMTP_FROM: process.env.SMTP_FROM ?? 'Đảng ủy <no-reply@danguy.vn>',
}

export function hasRealAi(): boolean {
  return Boolean(env.OPENAI_API_KEY)
}
