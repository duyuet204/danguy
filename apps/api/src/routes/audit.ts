import { Router } from 'express'
import { authRequired, requireRole } from '../auth.js'
import { q } from '../db.js'

export const auditRouter = Router()
auditRouter.use(authRequired, requireRole('admin'))

const ACTIONS = new Set([
  'login', 'login_failed', 'face_register_self', 'face_register_admin', 'face_review', 'attendance_face',
  'attendance_manual', 'absence_report', 'absence_review', 'meeting_create', 'meeting_update',
  'meeting_delete', 'meeting_start', 'meeting_end', 'user_create', 'user_delete', 'user_status',
  'document_upload', 'document_download', 'document_delete', 'minutes_export',
])

function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
}

auditRouter.get('/', (req, res) => {
  const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 100
  const limit = Number.isInteger(limitRaw) ? Math.max(1, Math.min(500, limitRaw)) : 100
  const cursorRaw = typeof req.query.offset === 'string' ? Number(req.query.offset) : 0
  const offset = Number.isInteger(cursorRaw) ? Math.max(0, Math.min(1_000_000, cursorRaw)) : 0
  const action = typeof req.query.action === 'string' && ACTIONS.has(req.query.action) ? req.query.action : null
  const actorId = typeof req.query.actorId === 'string' && req.query.actorId.length <= 128 ? req.query.actorId : null
  const resourceType = typeof req.query.resourceType === 'string' && req.query.resourceType.length <= 64 ? req.query.resourceType : null
  const from = validDate(req.query.from) ? req.query.from : null
  const to = validDate(req.query.to) ? req.query.to : null

  const clauses: string[] = []
  const params: (string | number)[] = []
  if (action) { clauses.push('action = ?'); params.push(action) }
  if (actorId) { clauses.push('actor_id = ?'); params.push(actorId) }
  if (resourceType) { clauses.push('resource_type = ?'); params.push(resourceType) }
  if (from) { clauses.push("created_at >= ?"); params.push(`${from} 00:00:00`) }
  if (to) { clauses.push("created_at < datetime(?, '+1 day')"); params.push(`${to} 00:00:00`) }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
  const logs = q<Record<string, unknown>>(
    `SELECT id, actor_id, actor_name, action, resource_type, resource_id, ip, detail, created_at
     FROM audit_logs ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  )
  const count = q<{ total: number }>(`SELECT COUNT(*) AS total FROM audit_logs ${where}`, ...params)[0]?.total ?? 0
  res.json({ logs, pagination: { limit, offset, total: Number(count), hasMore: offset + logs.length < Number(count) } })
})
