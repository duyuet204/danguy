import express from 'express'
import cors from 'cors'
import { mkdirSync } from 'node:fs'
import { authRouter } from './routes/auth.js'
import { membersRouter } from './routes/members.js'
import { meetingsRouter } from './routes/meetings.js'
import { absencesRouter } from './routes/absences.js'
import { recordingsRouter } from './routes/recordings.js'
import { faceRouter } from './routes/face.js'
import { faceRequestsRouter } from './routes/face-requests.js'
import { attendanceHistoryRouter } from './routes/attendance-history.js'
import { usersRouter } from './routes/users.js'
import { activitiesRouter } from './routes/activities.js'
import { dashboardRouter } from './routes/dashboard.js'
import { documentsRouter } from './routes/documents.js'
import { minutesExportRouter } from './routes/minutes-export.js'
import { auditRouter } from './routes/audit.js'
import { notificationsRouter } from './routes/notifications.js'
import { env, hasRealAi } from './env.js'
import { get } from './db.js'

mkdirSync(env.DATA_DIR, { recursive: true })
const app = express()
// CORS: cho phép (a) danh sách WEB_ORIGIN, (b) mọi origin mạng nội bộ (chia sẻ
// qua IP LAN), (c) Cloudflare tunnel (*.trycloudflare.com) và cả link cố định
// (*.cloudflared.com / tên miền riêng). App nội bộ, mọi endpoint vẫn cần JWT.
// Khi request cùng-gốc (web + /api cùng một URL, qua Vite proxy), browser vẫn
// gửi header Origin — nên origin hợp lệ cần được chấp nhận, không thì 500.
const allowedOrigins = env.WEB_ORIGIN.split(',').map(o => o.trim()).filter(Boolean)
function isLanHost(host: string): boolean {
  return (
    host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local') ||
    /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(host) ||
    host.includes(':') // IPv6
  )
}
function isAllowedOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname
    return (
      allowedOrigins.includes(origin) || isLanHost(host) ||
      host.endsWith('.trycloudflare.com') || host.endsWith('.cloudflared.com')
    )
  } catch { return false }
}
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    // origin thiếu => non-browser (cùng-gốc / server-to-server) => cho qua.
    // Origin lạ: không throw (tránh 500) — trả false để CORS bỏ qua;
    // request cùng-gốc vẫn chạy, request cross-origin bị trình duyệt chặn.
    callback(null, !origin || isAllowedOrigin(origin))
  },
}))
app.use(express.json({ limit: '10mb' }))

const userCount = get<{ count: number }>('SELECT COUNT(*) AS count FROM users')?.count ?? 0
if (userCount === 0) console.warn('[danguy] No users seeded. Run "npm run seed" once in apps/api.')

app.get('/health', (_req, res) => { res.json({ ok: true, ai: hasRealAi() ? 'configured' : 'demo', version: '1.0.0' }) })
app.use('/api/auth', authRouter)
app.use('/api/members', membersRouter)
app.use('/api/meetings', meetingsRouter)
app.use('/api/absences', absencesRouter)
app.use('/api/recordings', recordingsRouter)
app.use('/api/face', faceRouter)
app.use('/api/face-requests', faceRequestsRouter)
app.use('/api/attendance-history', attendanceHistoryRouter)
app.use('/api/users', usersRouter)
app.use('/api/activities', activitiesRouter)
app.use('/api/dashboard', dashboardRouter)
app.use('/api/documents', documentsRouter)
app.use('/api/audit-logs', auditRouter)
app.use('/api/notifications', notificationsRouter)
app.use('/api/meetings', minutesExportRouter)

app.use((req, res) => { res.status(404).json({ error: 'NOT_FOUND', message: `Không tìm thấy ${req.method} ${req.path}` }) })

app.listen(env.PORT, () => {
  console.log(`[danguy] API running on http://localhost:${env.PORT}`)
  console.log(`[danguy] AI mode: ${hasRealAi() ? 'production (OpenAI transcription + summary)' : 'demo (OPENAI_API_KEY not set)'}`)
})
