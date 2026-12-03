import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import multer from 'multer'
import { authRequired, AuthedRequest, requireRole } from '../auth.js'
import { get, run } from '../db.js'
import { env } from '../env.js'
import { transcribeAndSummarize } from '../ai.js'

mkdirSync(env.STORAGE_DIR, { recursive: true })
const upload = multer({ dest: env.STORAGE_DIR, limits: { fileSize: 100 * 1024 * 1024 } })
export const recordingsRouter = Router()
recordingsRouter.use(authRequired)

recordingsRouter.post('/:meetingId/recordings', requireRole('admin', 'chair'), upload.single('audio'), async (req: AuthedRequest, res) => {
  if (!req.file) return res.status(400).json({ error: 'VALIDATION', message: 'Thiếu file audio.' })
  const meeting = get<{ id: string; title: string }>('SELECT id, title FROM meetings WHERE id = ?', req.params.meetingId)
  if (!meeting) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy cuộc họp.' })
  const recordingId = randomUUID()
  const minutesId = randomUUID()
  run('INSERT INTO recordings (id, meeting_id, user_id, status) VALUES (?, ?, ?, ?)', recordingId, meeting.id, req.user!.id, 'processing')
  run('INSERT INTO minutes (id, meeting_id, recording_id, status) VALUES (?, ?, ?, ?)', minutesId, meeting.id, recordingId, 'processing')
  res.status(202).json({ recordingId, minutesId, status: 'processing' })
  try {
    const result = await transcribeAndSummarize(req.file.path, meeting.title)
    run('UPDATE recordings SET status = ? WHERE id = ?', 'completed', recordingId)
    run('UPDATE minutes SET status = ?, transcript = ?, summary = ?, sections_json = ? WHERE id = ?', 'ready', result.transcript, JSON.stringify(result.sections), JSON.stringify(result.sections), minutesId)
    run('UPDATE meetings SET has_minutes = 1 WHERE id = ?', meeting.id)
  } catch (error) {
    console.error('recording processing failed', error)
    run('UPDATE recordings SET status = ? WHERE id = ?', 'failed', recordingId)
    run('UPDATE minutes SET status = ? WHERE id = ?', 'failed', minutesId)
  }
})

recordingsRouter.get('/:meetingId/minutes', (req, res) => {
  const row = get('SELECT id, meeting_id, recording_id, status, transcript, summary, sections_json, created_at FROM minutes WHERE meeting_id = ? ORDER BY created_at DESC LIMIT 1', req.params.meetingId)
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' })
  let sections: unknown = null
  if (row.sections_json) {
    try { sections = JSON.parse(String(row.sections_json)) } catch { sections = null }
  }
  res.json({ minutes: { ...row, sections } })
})
