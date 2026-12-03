import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { authRequired, AuthedRequest, requireRole } from '../auth.js'
import { get, q, run } from '../db.js'
import { auditActor, logAudit, requestIp } from '../audit.js'

export const absencesRouter = Router()
absencesRouter.use(authRequired)

absencesRouter.get('/reports', requireRole('admin', 'chair'), (req, res) => {
  const meetingId = req.query.meetingId as string | undefined
  let sql = `SELECT r.id, r.meeting_id, r.user_id, r.reason, r.status, r.created_at, u.name, u.initials, u.unit, m.title AS meeting_title
             FROM absence_reports r
             JOIN users u ON u.id = r.user_id
             LEFT JOIN meetings m ON m.id = r.meeting_id`
  const params: unknown[] = []
  if (meetingId) {
    sql += ' WHERE r.meeting_id = ?'
    params.push(meetingId)
  }
  sql += ' ORDER BY r.created_at DESC'
  const rows = q(sql, ...params)
  res.json({
    reports: rows.map(row => ({
      id: String(row.id),
      meetingId: String(row.meeting_id),
      meetingTitle: String(row.meeting_title ?? ''),
      userId: String(row.user_id),
      name: String(row.name),
      initials: String(row.initials),
      unit: String(row.unit ?? ''),
      reason: String(row.reason),
      status: String(row.status),
      submittedAt: String(row.created_at),
    })),
  })
})

absencesRouter.post('/report', (req: AuthedRequest, res) => {
  const { meetingId, reason } = req.body ?? {}
  if (typeof reason !== 'string' || reason.trim().length < 10) return res.status(400).json({ error: 'VALIDATION', message: 'Lý do vắng mặt tối thiểu 10 ký tự.' })
  if (typeof meetingId !== 'string' || !get('SELECT id FROM meetings WHERE id = ?', meetingId)) return res.status(404).json({ error: 'NOT_FOUND', message: 'Cuộc họp không tồn tại.' })
  
  const existing = get<{ id: string }>('SELECT id FROM absence_reports WHERE meeting_id = ? AND user_id = ?', meetingId, req.user!.id)
  if (existing) {
    run("UPDATE absence_reports SET reason = ?, status = 'pending', created_at = datetime('now') WHERE id = ?", reason.trim(), existing.id)
  } else {
    const id = randomUUID()
    run('INSERT INTO absence_reports (id, meeting_id, user_id, reason) VALUES (?, ?, ?, ?)', id, meetingId, req.user!.id, reason.trim())
  }
  logAudit({ actor: auditActor(req), action: 'absence_report', resourceType: 'meeting', resourceId: meetingId, ip: requestIp(req) })
  res.status(201).json({ reported: true })
})

absencesRouter.patch('/reports/:id', requireRole('admin', 'chair'), (req, res) => {
  const { status } = req.body ?? {}
  if (status !== 'approved' && status !== 'rejected') return res.status(400).json({ error: 'VALIDATION', message: 'Trạng thái không hợp lệ.' })
  run('UPDATE absence_reports SET status = ? WHERE id = ?', status, req.params.id)
  logAudit({ actor: auditActor(req), action: 'absence_review', resourceType: 'absence_report', resourceId: String(req.params.id), ip: requestIp(req), detail: { status } })
  res.json({ status })
})
