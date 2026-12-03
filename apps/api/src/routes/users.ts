import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { authRequired, AuthedRequest, hashPassword, requireRole } from '../auth.js'
import { get, q, run } from '../db.js'
import { auditActor, logAudit, requestIp } from '../audit.js'

export const usersRouter = Router()
usersRouter.use(authRequired, requireRole('admin'))

usersRouter.get('/', (_req, res) => {
  const users = q(`
    SELECT u.id, u.username, u.name, u.initials, u.role, u.unit, u.active, u.created_at,
           mp.phone, mp.email
    FROM users u
    LEFT JOIN member_profiles mp ON mp.user_id = u.id
    ORDER BY u.created_at DESC
  `)
  res.json({ users })
})

usersRouter.post('/', (req: AuthedRequest, res) => {
  const { username, password, name, role, unit, initials, dob, joinedDate, phone, email, partyBadge } = req.body ?? {}
  if (![username, password, name, unit].every(value => typeof value === 'string' && value.trim())) {
    return res.status(400).json({ error: 'VALIDATION', message: 'Tên đăng nhập, mật khẩu, họ tên và đơn vị là bắt buộc.' })
  }
  if (!['admin', 'chair', 'member'].includes(role)) return res.status(400).json({ error: 'VALIDATION', message: 'Vai trò không hợp lệ.' })
  if (password.length < 8) return res.status(400).json({ error: 'VALIDATION', message: 'Mật khẩu phải có ít nhất 8 ký tự.' })
  const normalizedUsername = username.trim().toLowerCase()
  if (get('SELECT id FROM users WHERE username = ?', normalizedUsername)) return res.status(409).json({ error: 'USERNAME_EXISTS', message: 'Tên đăng nhập đã tồn tại.' })
  const id = randomUUID()
  const safeInitials = typeof initials === 'string' && initials.trim() ? initials.trim().slice(0, 3).toUpperCase() : name.trim().split(/\s+/).map((part: string) => part[0]).join('').slice(-2).toUpperCase()
  const cleanPhone = typeof phone === 'string' && phone.trim() ? phone.trim() : null
  const cleanEmail = typeof email === 'string' && email.trim() ? email.trim() : null
  run('INSERT INTO users (id, username, password_hash, name, initials, role, unit, first_login) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, normalizedUsername, hashPassword(password), name.trim(), safeInitials, role, unit.trim(), 1)
  run('INSERT INTO member_profiles (user_id, dob, joined_date, phone, email, party_badge) VALUES (?, ?, ?, ?, ?, ?)', id, dob ?? null, joinedDate ?? null, cleanPhone, cleanEmail, partyBadge ?? null)
  logAudit({ actor: auditActor(req), action: 'user_create', resourceType: 'user', resourceId: id, ip: requestIp(req), detail: { username: normalizedUsername, role } })
  res.status(201).json({
    user: {
      id,
      username: normalizedUsername,
      name: name.trim(),
      initials: safeInitials,
      role,
      unit: unit.trim(),
      phone: cleanPhone,
      email: cleanEmail,
      active: 1
    }
  })
})

usersRouter.delete('/:id', (req: AuthedRequest, res) => {
  const targetId = req.params.id!
  if (targetId === req.user!.id) return res.status(400).json({ error: 'VALIDATION', message: 'Không thể tự xóa tài khoản đang đăng nhập.' })
  const target = get('SELECT id, name FROM users WHERE id = ?', targetId)
  if (!target) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy tài khoản.' })
  run('DELETE FROM users WHERE id = ?', targetId)
  logAudit({ actor: auditActor(req), action: 'user_delete', resourceType: 'user', resourceId: targetId, ip: requestIp(req), detail: { name: String(target.name) } })
  res.status(204).end()
})

usersRouter.patch('/:id/status', (req: AuthedRequest, res) => {
  const active = req.body?.active === true ? 1 : 0
  if (req.params.id === req.user!.id && active === 0) return res.status(400).json({ error: 'VALIDATION', message: 'Không thể tự khóa tài khoản đang đăng nhập.' })
  run('UPDATE users SET active = ? WHERE id = ?', active, req.params.id)
  logAudit({ actor: auditActor(req), action: 'user_status', resourceType: 'user', resourceId: String(req.params.id), ip: requestIp(req), detail: { active: Boolean(active) } })
  res.json({ active: Boolean(active) })
})
