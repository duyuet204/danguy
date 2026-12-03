import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { authRequired, AuthedRequest, requireRole } from '../auth.js'
import { get, q, run } from '../db.js'
import { saveEmbedding } from '../face.js'
import { embedImage } from '../face-service.js'
import { auditActor, logAudit, requestIp } from '../audit.js'

export const membersRouter = Router()
membersRouter.use(authRequired)

function profileFor(userId: string) {
  const user = get('SELECT id, username, name, initials, role, unit, active FROM users WHERE id = ?', userId)
  if (!user) return null
  const profile = get('SELECT dob, joined_date, phone, email, party_badge, avatar_url FROM member_profiles WHERE user_id = ?', userId)
  const awards = q('SELECT id, name, year, image_url AS imageUrl FROM awards WHERE user_id = ? ORDER BY year DESC', userId)
  const faceCount = get<{ count: number }>('SELECT COUNT(*) AS count FROM face_embeddings WHERE user_id = ?', userId)?.count ?? 0
  return {
    ...user,
    dob: profile?.dob ?? null,
    joinedDate: profile?.joined_date ?? null,
    phone: profile?.phone ?? null,
    email: profile?.email ?? null,
    partyBadge: profile?.party_badge ?? null,
    avatarUrl: profile?.avatar_url ?? null,
    awards,
    faceRegistered: faceCount > 0,
  }
}

membersRouter.get('/', requireRole('admin', 'chair'), (_req, res) => {
  const rows = q<{ id: string }>("SELECT id FROM users WHERE active = 1 AND role != 'admin' ORDER BY name")
  res.json({ members: rows.map(row => profileFor(row.id)) })
})

membersRouter.get('/me', (req: AuthedRequest, res) => {
  const member = profileFor(req.user!.id)
  res.json({ member })
})

membersRouter.get('/:id', (req, res) => {
  const member = profileFor(req.params.id)
  if (!member) return res.status(404).json({ error: 'NOT_FOUND' })
  res.json({ member })
})

membersRouter.patch('/me', (req: AuthedRequest, res) => {
  const { name, dob, joinedDate, phone, email, partyBadge } = req.body ?? {}
  if (typeof name === 'string' && name.trim()) run('UPDATE users SET name = ?, initials = ? WHERE id = ?', name.trim(), name.trim().split(/\s+/).map((part: string) => part[0]).join('').slice(-2).toUpperCase(), req.user!.id)
  run(`INSERT INTO member_profiles (user_id, dob, joined_date, phone, email, party_badge) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET dob=excluded.dob, joined_date=excluded.joined_date, phone=excluded.phone, email=excluded.email, party_badge=excluded.party_badge`, req.user!.id, dob ?? null, joinedDate ?? null, phone ?? null, email ?? null, partyBadge ?? null)
  res.json({ member: profileFor(req.user!.id) })
})

membersRouter.post('/me/avatar', (req: AuthedRequest, res) => {
  const { avatarUrl } = req.body ?? {}
  if (!avatarUrl || typeof avatarUrl !== 'string') {
    return res.status(400).json({ error: 'VALIDATION', message: 'Thiếu dữ liệu ảnh đại diện.' })
  }
  run(`INSERT INTO member_profiles (user_id, avatar_url) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET avatar_url = excluded.avatar_url`, req.user!.id, avatarUrl)
  res.json({ member: profileFor(req.user!.id) })
})

membersRouter.delete('/me/avatar', (req: AuthedRequest, res) => {
  run('UPDATE member_profiles SET avatar_url = NULL WHERE user_id = ?', req.user!.id)
  res.json({ member: profileFor(req.user!.id) })
})

membersRouter.post('/:id/awards', (req: AuthedRequest, res) => {
  const targetId = req.params.id === 'me' ? req.user!.id : req.params.id
  if (req.user!.role !== 'admin' && req.user!.role !== 'chair' && req.user!.id !== targetId) {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn không có quyền thêm khen thưởng cho tài khoản này.' })
  }
  const { name, year, imageUrl } = req.body ?? {}
  if (typeof name !== 'string' || !name.trim() || typeof year !== 'string') {
    return res.status(400).json({ error: 'VALIDATION', message: 'Tên và năm khen thưởng là bắt buộc.' })
  }
  const id = randomUUID()
  const safeImageUrl = typeof imageUrl === 'string' && imageUrl.startsWith('data:image/') ? imageUrl : null
  run('INSERT INTO awards (id, user_id, name, year, added_by, image_url) VALUES (?, ?, ?, ?, ?, ?)', id, targetId, name.trim(), year, req.user!.id, safeImageUrl)
  res.status(201).json({ award: { id, name: name.trim(), year, imageUrl: safeImageUrl } })
})

membersRouter.delete('/:id/awards/:awardId', (req: AuthedRequest, res) => {
  const targetId = req.params.id === 'me' ? req.user!.id : req.params.id
  if (req.user!.role !== 'admin' && req.user!.role !== 'chair' && req.user!.id !== targetId) {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn không có quyền xóa khen thưởng của tài khoản này.' })
  }
  run('DELETE FROM awards WHERE id = ? AND user_id = ?', req.params.awardId, targetId)
  res.status(204).end()
})

membersRouter.post('/:id/face', requireRole('admin', 'chair'), async (req: AuthedRequest, res) => {
  const userId = req.params.id!
  const image = req.body?.image
  if (typeof image !== 'string' || image.length < 200) return res.status(400).json({ error: 'VALIDATION', message: 'Ảnh khuôn mặt không hợp lệ.' })
  const outcome = await embedImage(image)
  if (!outcome.ok) return res.status(outcome.code === 'SERVICE_DOWN' || outcome.code === 'NOT_READY' ? 503 : 422).json({ error: outcome.code, message: outcome.message })
  saveEmbedding(userId, outcome.embedding)
  logAudit({ actor: auditActor(req), action: 'face_register_admin', resourceType: 'user', resourceId: userId, ip: requestIp(req) })
  res.status(201).json({ registered: true })
})
