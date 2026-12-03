import { Router } from 'express'
import { authRequired, AuthedRequest, requireRole } from '../auth.js'
import { get, run, q } from '../db.js'
import { submitFaceRequest, listFaceRequests, reviewFaceRequest, myFaceRequestStatus } from '../face.js'
import { embedImage } from '../face-service.js'
import { auditActor, logAudit, requestIp } from '../audit.js'

export const faceRequestsRouter = Router()
faceRequestsRouter.use(authRequired)

// Party members register their own face — creates a pending request
faceRequestsRouter.post('/self', async (req: AuthedRequest, res) => {
  const image = req.body?.image
  if (typeof image !== 'string' || image.length < 200) return res.status(400).json({ error: 'VALIDATION', message: 'Ảnh khuôn mặt không hợp lệ.' })
  const outcome = await embedImage(image)
  if (!outcome.ok) return res.status(outcome.code === 'SERVICE_DOWN' || outcome.code === 'NOT_READY' ? 503 : 422).json({ error: outcome.code, message: outcome.message })
  submitFaceRequest(req.user!.id, outcome.embedding)
  logAudit({ actor: auditActor(req), action: 'face_register_self', resourceType: 'user', resourceId: req.user!.id, ip: requestIp(req) })
  res.status(201).json({ status: 'pending' })
})

faceRequestsRouter.get('/self', (req: AuthedRequest, res) => {
  const status = myFaceRequestStatus(req.user!.id)
  res.json(status)
})

// Admin/chair review the queue
faceRequestsRouter.get('/', requireRole('admin', 'chair'), (_req, res) => {
  const rows = q(`
    SELECT r.id, r.status, r.created_at, r.reviewed_at, u.name, u.initials, u.role AS user_role, u.unit, u.username
    FROM face_requests r JOIN users u ON u.id = r.user_id
    ORDER BY r.created_at DESC
  `)
  res.json({ requests: rows.map(row => ({
    id: String(row.id),
    status: String(row.status),
    createdAt: String(row.created_at),
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    user: { id: String(row.user_id), name: String(row.name), initials: String(row.initials), role: String(row.user_role), unit: String(row.unit), username: String(row.username) },
  })) })
})

faceRequestsRouter.patch('/:id', requireRole('admin', 'chair'), (req: AuthedRequest, res) => {
  const approve = req.body?.approve === true
  try {
    reviewFaceRequest(req.params.id!, approve, req.user!.id)
    logAudit({ actor: auditActor(req), action: 'face_review', resourceType: 'face_request', resourceId: req.params.id!, ip: requestIp(req), detail: { decision: approve ? 'approved' : 'rejected' } })
    res.json({ status: approve ? 'approved' : 'rejected' })
  } catch {
    res.status(400).json({ error: 'ALREADY_REVIEWED', message: 'Yêu cầu không tồn tại hoặc đã được xử lý.' })
  }
})
