import { Router } from 'express'
import crypto from 'node:crypto'
import { authRequired, AuthedRequest } from '../auth.js'
import { get, run } from '../db.js'
import { matchEmbedding } from '../face.js'
import { embedImage } from '../face-service.js'
import { validateMeetingGps } from '../gps.js'
import { auditActor, logAudit, requestIp } from '../audit.js'

export const faceRouter = Router()
faceRouter.use(authRequired)

faceRouter.post('/match', async (req: AuthedRequest, res) => {
  const image = req.body?.image
  const meetingId = typeof req.body?.meetingId === 'string' ? req.body.meetingId : null
  const userLat = typeof req.body?.lat === 'number' && Number.isFinite(req.body.lat) ? req.body.lat : null
  const userLng = typeof req.body?.lng === 'number' && Number.isFinite(req.body.lng) ? req.body.lng : null

  if (typeof image !== 'string') {
    return res.status(400).json({ error: 'VALIDATION', message: 'Thiếu ảnh khuôn mặt.' })
  }

  // 1. Lấy embedding từ ảnh qua face service (InsightFace ArcFace 512-d)
  const outcome = await embedImage(image)
  if (!outcome.ok) {
    const status = outcome.code === 'SERVICE_DOWN' || outcome.code === 'NOT_READY' ? 503 : 422
    return res.status(status).json({ matched: false, confidence: 0, error: outcome.code, message: outcome.message })
  }
  const vector = outcome.embedding

  // 2. GPS check (giữ nguyên như cũ)
  let distanceMeters: number | null = null
  if (meetingId) {
    const meeting = get<{ id: string; require_gps: number; lat: number | null; lng: number | null; radius_meters: number | null }>(
      'SELECT id, require_gps, lat, lng, radius_meters FROM meetings WHERE id = ?',
      meetingId,
    )
    if (meeting) {
      const gpsCheck = validateMeetingGps(meeting, userLat, userLng)
      if (!gpsCheck.valid) {
        return res.status(403).json({
          matched: false,
          confidence: 0,
          error: gpsCheck.code,
          message: gpsCheck.error,
        })
      }
      distanceMeters = gpsCheck.distanceMeters
    }
  }

  // 3. Khớp 1:N trong face_embeddings (v2)
  const match = matchEmbedding(vector)
  const user = match.userId ? get('SELECT id, name, initials, role FROM users WHERE id = ?', match.userId) : null
  if (user && meetingId) {
    run(
      'INSERT INTO attendance (id, meeting_id, user_id, method, confidence, lat, lng, distance_meters) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(meeting_id, user_id) DO UPDATE SET method=excluded.method, confidence=excluded.confidence, lat=excluded.lat, lng=excluded.lng, distance_meters=excluded.distance_meters',
      crypto.randomUUID(), meetingId, String(user.id), 'face', match.confidence, userLat, userLng, distanceMeters,
    )
    logAudit({ actor: auditActor(req), action: 'attendance_face', resourceType: 'meeting', resourceId: meetingId, ip: requestIp(req), detail: { matchedUserId: String(user.id), confidence: match.confidence, distanceMeters } })
  }
  res.json({
    matched: Boolean(user),
    confidence: match.confidence,
    user: user ? { id: String(user.id), name: String(user.name), initials: String(user.initials), role: String(user.role) } : null,
    attended: Boolean(user && meetingId),
    distanceMeters,
  })
})

faceRouter.get('/status', (req: AuthedRequest, res) => {
  const row = get('SELECT COUNT(*) AS count FROM face_embeddings WHERE user_id = ? AND model_version = ?', req.user!.id, 'v2')
  res.json({ registered: Boolean(row?.count) })
})
