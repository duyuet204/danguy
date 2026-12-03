import { Router, type Response } from 'express'
import { authRequired, AuthedRequest, requireRole } from '../auth.js'
import { get } from '../db.js'
import { buildMinutesDocument } from '../export/minutes-doc.js'
import { renderMinutesDocx } from '../export/docx.js'
import { renderMinutesPdf } from '../export/pdf.js'
import { auditActor, logAudit, requestIp } from '../audit.js'

export const minutesExportRouter = Router()
// authRequired applies to every route on this router; the role check is added
// per-route (below) so that other /api/meetings paths that fall through here
// (e.g. /:id/attendance/me, handled by meetingsRouter) aren't blocked for members.
minutesExportRouter.use(authRequired)

// ASCII-only filename: the Content-Disposition header value must not contain
// non-ASCII characters (Node rejects them with ERR_INVALID_CHAR).
function safeFilename(title: string, ext: string): string {
  const base = title.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'bien-ban'
  return `${base}.${ext}`
}

async function guardMinutes(req: AuthedRequest, res: Response): Promise<string | null> {
  // Only export when a finished minute actually exists.
  const row = get<{ id: string; status: string }>('SELECT id, status FROM minutes WHERE meeting_id = ? ORDER BY created_at DESC LIMIT 1', req.params.id)
  if (!row || row.status === 'processing') {
    res.status(404).json({ error: 'NO_MINUTES', message: 'Chưa có biên bản để xuất cho cuộc họp này.' })
    return null
  }
  if (row.status === 'failed') {
    res.status(409).json({ error: 'MINUTES_FAILED', message: 'Biên bản đang lỗi, không thể xuất.' })
    return null
  }
  return row.id
}

minutesExportRouter.get('/:id/minutes/docx', requireRole('admin', 'chair'), async (req: AuthedRequest, res: Response) => {
  if (await guardMinutes(req, res) === null) return
  const doc = buildMinutesDocument(String(req.params.id))
  if (!doc) { res.status(404).json({ error: 'NO_MINUTES' }); return }
  const buffer = await renderMinutesDocx(doc)
  logAudit({ actor: auditActor(req), action: 'minutes_export', resourceType: 'meeting', resourceId: String(req.params.id), ip: requestIp(req), detail: { format: 'docx' } })
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(doc.tieuDe, 'docx')}"`)
  res.send(buffer)
})

minutesExportRouter.get('/:id/minutes/pdf', requireRole('admin', 'chair'), async (req: AuthedRequest, res: Response) => {
  if (await guardMinutes(req, res) === null) return
  const doc = buildMinutesDocument(String(req.params.id))
  if (!doc) { res.status(404).json({ error: 'NO_MINUTES' }); return }
  const buffer = await renderMinutesPdf(doc)
  logAudit({ actor: auditActor(req), action: 'minutes_export', resourceType: 'meeting', resourceId: String(req.params.id), ip: requestIp(req), detail: { format: 'pdf' } })
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(doc.tieuDe, 'pdf')}"`)
  res.send(buffer)
})
