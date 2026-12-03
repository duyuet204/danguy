import { Router, type Response } from 'express'
import { randomUUID } from 'node:crypto'
import { createReadStream, mkdirSync, renameSync } from 'node:fs'
import { join, extname } from 'node:path'
import multer from 'multer'
import { authRequired, AuthedRequest, requireRole } from '../auth.js'
import { get, q, run } from '../db.js'
import { env } from '../env.js'
import { auditActor, logAudit, requestIp } from '../audit.js'

const DOCS_DIR = join(env.STORAGE_DIR, 'docs')
mkdirSync(DOCS_DIR, { recursive: true })
const upload = multer({ dest: DOCS_DIR, limits: { fileSize: 50 * 1024 * 1024 } })

const CATEGORIES = ['nguy_quyet', 'bao_cao', 'thong_bao', 'van_ban'] as const
type Category = (typeof CATEGORIES)[number]

export const documentsRouter = Router()
documentsRouter.use(authRequired)

function docRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    category: String(row.category),
    fileName: String(row.file_name),
    mime: row.mime == null ? null : String(row.mime),
    size: row.size == null ? null : Number(row.size),
    uploadedByName: String(row.uploaded_by_name ?? ''),
    meetingId: row.meeting_id == null ? null : String(row.meeting_id),
    meetingTitle: row.meeting_title == null ? null : String(row.meeting_title),
    createdAt: String(row.created_at),
  }
}

// Danh sách tài liệu — mọi role được xem; lọc theo category / meeting.
documentsRouter.get('/', (req: AuthedRequest, res: Response) => {
  const category = typeof req.query.category === 'string' ? req.query.category : null
  const meetingId = typeof req.query.meetingId === 'string' ? req.query.meetingId : null
  const clauses: string[] = []
  const params: unknown[] = []
  if (category && CATEGORIES.includes(category as Category)) { clauses.push('d.category = ?'); params.push(category) }
  if (meetingId) { clauses.push('d.meeting_id = ?'); params.push(meetingId) }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
  const rows = q<Record<string, unknown>>(
    `SELECT d.*, u.name AS uploaded_by_name, m.title AS meeting_title
     FROM documents d
     LEFT JOIN users u ON u.id = d.uploaded_by
     LEFT JOIN meetings m ON m.id = d.meeting_id
     ${where}
     ORDER BY d.created_at DESC`,
    ...params,
  )
  res.json({ documents: rows.map(docRow) })
})

// Upload (admin/chair)
documentsRouter.post('/', requireRole('admin', 'chair'), upload.single('file'), (req: AuthedRequest, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'VALIDATION', message: 'Thiếu file tải lên.' })
  const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : req.file.originalname
  const category = (CATEGORIES.includes(req.body?.category as Category) ? req.body?.category : 'van_ban') as Category
  const meetingId = typeof req.body?.meetingId === 'string' ? req.body.meetingId : null
  const id = randomUUID()
  const storedName = `${Date.now()}${extname(req.file.originalname).toLowerCase() || '.file'}`
  const filePath = join(DOCS_DIR, storedName)
  // multer đã lưu vào DOCS_DIR với tên ngẫu nhiên; đổi tên file lưu cho ổn định
  renameSync(req.file.path, filePath)

  run(
    'INSERT INTO documents (id, title, category, file_path, file_name, mime, size, uploaded_by, meeting_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, title, category, filePath, req.file.originalname, req.file.mimetype, req.file.size, req.user!.id, meetingId,
  )
  logAudit({ actor: auditActor(req), action: 'document_upload', resourceType: 'document', resourceId: id, ip: requestIp(req), detail: { title, category, size: Number(req.file.size) } })
  res.status(201).json({ document: docRow(get<Record<string, unknown>>('SELECT d.*, u.name AS uploaded_by_name, m.title AS meeting_title FROM documents d LEFT JOIN users u ON u.id = d.uploaded_by LEFT JOIN meetings m ON m.id = d.meeting_id WHERE d.id = ?', id)!) })
})

// Tải về (mọi role đã đăng nhập)
documentsRouter.get('/:id/download', (req: AuthedRequest, res: Response) => {
  const row = get<{ id: string; file_path: string; file_name: string; mime: string | null }>('SELECT id, file_path, file_name, mime FROM documents WHERE id = ?', req.params.id)
  if (!row) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy tài liệu.' })
  res.setHeader('Content-Type', row.mime ?? 'application/octet-stream')
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(row.file_name)}"`)
  logAudit({ actor: auditActor(req), action: 'document_download', resourceType: 'document', resourceId: String(row.id), ip: requestIp(req) })
  createReadStream(row.file_path).pipe(res)
})

// Xóa (admin)
documentsRouter.delete('/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const row = get<{ id: string }>('SELECT id FROM documents WHERE id = ?', req.params.id)
  if (!row) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy tài liệu.' })
  run('DELETE FROM documents WHERE id = ?', req.params.id)
  logAudit({ actor: auditActor(req), action: 'document_delete', resourceType: 'document', resourceId: String(req.params.id), ip: requestIp(req) })
  res.status(204).end()
})
