import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { authRequired, AuthedRequest, requireRole } from '../auth.js'
import { get, q, run } from '../db.js'
import { validateMeetingGps } from '../gps.js'
import { auditActor, logAudit, requestIp } from '../audit.js'

export const meetingsRouter = Router()
meetingsRouter.use(authRequired)

// Attendance window: opens 15 minutes before the meeting time and
// closes 15 minutes after it starts. date_text is 'dd/mm/yyyy', time_text 'HH:MM' (local).
const WINDOW_BEFORE_MIN = 15
const WINDOW_AFTER_MIN = 15

export type WindowStatus = 'not-open' | 'open' | 'closed'
export interface MeetingWindow {
  status: WindowStatus
  opensAt: string // ISO
  closesAt: string // ISO
}

export function parseMeetingStartMs(dateText: string, timeText: string): number {
  if (!dateText) return NaN
  let day = 1, month = 1, year = 2026
  if (dateText.includes('/')) {
    const parts = dateText.split('/').map(Number)
    day = parts[0] || 1
    month = parts[1] || 1
    year = parts[2] || 2026
  } else if (dateText.includes('-')) {
    const parts = dateText.split('-').map(Number)
    year = parts[0] || 2026
    month = parts[1] || 1
    day = parts[2] || 1
  }
  const [hour, minute] = (timeText ?? '00:00').split(':').map(Number)
  return new Date(year, month - 1, day, hour || 0, minute || 0).getTime()
}

export function parseMeetingTimeMs(dateText: string, timeText: string | null | undefined, fallbackToStartMs: number): number {
  if (!timeText || !timeText.trim()) return NaN
  const ms = parseMeetingStartMs(dateText, timeText)
  // Giờ kết thúc hợp lệ phải sau giờ bắt đầu; nếu không (ví dụ họp quá nửa đêm) coi là sai -> dùng mặc định
  if (!Number.isNaN(ms) && ms <= fallbackToStartMs) return NaN
  return ms
}

export function autoUpdateMeetingStatuses() {
  const nowMs = Date.now()
  const rows = q<{ id: string; date_text: string; time_text: string; end_time_text: string | null; status: string }>(
    "SELECT id, date_text, time_text, end_time_text, status FROM meetings WHERE status != 'completed'"
  )
  for (const m of rows) {
    const startMs = parseMeetingStartMs(m.date_text, m.time_text)
    if (Number.isNaN(startMs)) continue
    // Nếu đã có giờ kết thúc và quá giờ kết thúc -> tự động 'completed';
    // nếu không có giờ kết thúc, dùng mặc định 2 tiếng kể từ giờ bắt đầu.
    const endMs = parseMeetingTimeMs(m.date_text, m.end_time_text, startMs)
    const completeMs = Number.isNaN(endMs) ? startMs + 120 * 60_000 : endMs
    if (nowMs > completeMs) {
      run("UPDATE meetings SET status = 'completed' WHERE id = ?", m.id)
    } else if (nowMs >= startMs - WINDOW_BEFORE_MIN * 60_000 && m.status === 'upcoming') {
      // Nếu đã tới khung giờ họp (trước giờ họp 15 phút) -> Tự động chuyển thành 'live'
      run("UPDATE meetings SET status = 'live' WHERE id = ?", m.id)
    }
  }
}

function meetingWindow(dateText: string, timeText: string, nowMs = Date.now()): MeetingWindow {
  const startMs = parseMeetingStartMs(dateText, timeText)
  if (Number.isNaN(startMs)) return { status: 'closed', opensAt: '', closesAt: '' }
  const opensAt = new Date(startMs - WINDOW_BEFORE_MIN * 60_000).toISOString()
  const closesAt = new Date(startMs + WINDOW_AFTER_MIN * 60_000).toISOString()
  const status: WindowStatus = nowMs < startMs - WINDOW_BEFORE_MIN * 60_000 ? 'not-open' : nowMs > startMs + WINDOW_AFTER_MIN * 60_000 ? 'closed' : 'open'
  return { status, opensAt, closesAt }
}

function meetingRow(row: Record<string, unknown>) {
  const presentCount = get<{ count: number }>('SELECT COUNT(DISTINCT user_id) AS count FROM attendance WHERE meeting_id = ?', row.id)?.count ?? 0
  const inviteCount = get<{ count: number }>('SELECT COUNT(*) AS count FROM meeting_invites WHERE meeting_id = ?', row.id)?.count ?? 0
  const expectedCount = inviteCount > 0
    ? (get<{ count: number }>(
        `SELECT COUNT(DISTINCT user_id) AS count FROM (
           SELECT chair_user_id AS user_id FROM meetings WHERE id = ?
           UNION
           SELECT user_id FROM meeting_invites WHERE meeting_id = ?
         ) WHERE user_id IS NOT NULL`,
        row.id,
        row.id,
      )?.count ?? 0)
    : (get<{ count: number }>("SELECT COUNT(*) AS count FROM users WHERE active = 1 AND role != 'admin'")?.count ?? 0)
  const attendeeCount = Math.max(expectedCount, presentCount)
  const win = meetingWindow(String(row.date_text), String(row.time_text))
  return {
    id: String(row.id), title: String(row.title), date: String(row.date_text), time: String(row.time_text),
    endTime: row.end_time_text != null && String(row.end_time_text).trim() ? String(row.end_time_text).trim() : undefined,
    location: String(row.location), chair: String(row.chair_name), attendeeCount, presentCount,
    status: String(row.status), agenda: row.agenda ?? undefined, hasMinutes: Boolean(row.has_minutes),
    window: win,
    requireGps: Boolean(row.require_gps ?? 1),
    lat: row.lat != null ? Number(row.lat) : null,
    lng: row.lng != null ? Number(row.lng) : null,
    radiusMeters: row.radius_meters != null && Number(row.radius_meters) > 0 ? Number(row.radius_meters) : 200,
  }
}

meetingsRouter.get('/', (req, res) => {
  autoUpdateMeetingStatuses()
  const rows = q('SELECT * FROM meetings ORDER BY date_text DESC, time_text DESC')
  res.json({ meetings: rows.map(meetingRow) })
})

meetingsRouter.post('/', requireRole('admin', 'chair'), (req: AuthedRequest, res) => {
  const { title, date, time, endTime, location, chair, agenda, requireGps, lat, lng, radiusMeters } = req.body ?? {}
  if (typeof title !== 'string' || !title.trim()) return res.status(400).json({ error: 'VALIDATION', message: 'Tên cuộc họp là bắt buộc.' })
  const id = randomUUID()
  const chairUserId = get<{ id: string }>('SELECT id FROM users WHERE name = ?', chair ?? req.user!.name)?.id ?? req.user!.id
  const reqGps = requireGps === false ? 0 : 1
  const validLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : null
  const validLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : null
  const rad = typeof radiusMeters === 'number' && radiusMeters > 0 ? radiusMeters : 200

  run(
    'INSERT INTO meetings (id, title, date_text, time_text, end_time_text, location, chair_user_id, chair_name, agenda, require_gps, lat, lng, radius_meters) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, title.trim(), date ?? '', time ?? '', typeof endTime === 'string' && endTime.trim() ? endTime.trim() : null, location ?? '', chairUserId, chair ?? req.user!.name, agenda ?? null, reqGps, validLat, validLng, rad,
  )
  if (Array.isArray(req.body?.invites)) for (const invitedName of req.body.invites) {
    const invited = get<{ id: string }>('SELECT id FROM users WHERE name = ?', invitedName)
    if (invited) run('INSERT OR IGNORE INTO meeting_invites (meeting_id, user_id) VALUES (?, ?)', id, invited.id)
  }
  logAudit({ actor: auditActor(req), action: 'meeting_create', resourceType: 'meeting', resourceId: id, ip: requestIp(req) })
  res.status(201).json({ meeting: meetingRow(get('SELECT * FROM meetings WHERE id = ?', id)!) })
})

meetingsRouter.patch('/:id', requireRole('admin', 'chair'), (req: AuthedRequest, res) => {
  const meeting = get('SELECT id, chair_user_id FROM meetings WHERE id = ?', req.params.id)
  if (!meeting) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy cuộc họp.' })

  const { title, date, time, endTime, location, chair, agenda, requireGps, lat, lng, radiusMeters, status } = req.body ?? {}

  const changed: string[] = []
  if (typeof title === 'string' && title.trim()) { run('UPDATE meetings SET title = ? WHERE id = ?', title.trim(), req.params.id); changed.push('title') }
  if (typeof date === 'string') { run('UPDATE meetings SET date_text = ? WHERE id = ?', date.trim(), req.params.id); changed.push('date') }
  if (typeof time === 'string') { run('UPDATE meetings SET time_text = ? WHERE id = ?', time.trim(), req.params.id); changed.push('time') }
  if (endTime !== undefined) {
    run('UPDATE meetings SET end_time_text = ? WHERE id = ?', typeof endTime === 'string' && endTime.trim() ? endTime.trim() : null, req.params.id)
    changed.push('endTime')
  }
  if (typeof location === 'string') { run('UPDATE meetings SET location = ? WHERE id = ?', location.trim(), req.params.id); changed.push('location') }
  if (typeof chair === 'string' && chair.trim()) {
    const chairUser = get<{ id: string }>('SELECT id FROM users WHERE name = ?', chair.trim())
    if (chairUser) {
      run('UPDATE meetings SET chair_user_id = ?, chair_name = ? WHERE id = ?', chairUser.id, chair.trim(), req.params.id)
    } else {
      run('UPDATE meetings SET chair_name = ? WHERE id = ?', chair.trim(), req.params.id)
    }
    changed.push('chair')
  }
  if (agenda !== undefined) {
    run('UPDATE meetings SET agenda = ? WHERE id = ?', typeof agenda === 'string' && agenda.trim() ? agenda.trim() : null, req.params.id)
    changed.push('agenda')
  }
  if (typeof requireGps === 'boolean') {
    run('UPDATE meetings SET require_gps = ? WHERE id = ?', requireGps ? 1 : 0, req.params.id)
    changed.push('requireGps')
  }
  if (lat !== undefined) {
    run('UPDATE meetings SET lat = ? WHERE id = ?', typeof lat === 'number' && Number.isFinite(lat) ? lat : null, req.params.id)
    changed.push('lat')
  }
  if (lng !== undefined) {
    run('UPDATE meetings SET lng = ? WHERE id = ?', typeof lng === 'number' && Number.isFinite(lng) ? lng : null, req.params.id)
    changed.push('lng')
  }
  if (typeof radiusMeters === 'number' && radiusMeters > 0) {
    run('UPDATE meetings SET radius_meters = ? WHERE id = ?', radiusMeters, req.params.id)
    changed.push('radiusMeters')
  }
  if (typeof status === 'string' && ['upcoming', 'live', 'completed'].includes(status)) {
    run('UPDATE meetings SET status = ? WHERE id = ?', status, req.params.id)
    changed.push('status')
  }

  logAudit({ actor: auditActor(req), action: 'meeting_update', resourceType: 'meeting', resourceId: String(req.params.id), ip: requestIp(req), detail: { changedFields: changed } })
  res.json({ meeting: meetingRow(get('SELECT * FROM meetings WHERE id = ?', req.params.id)!) })
})

meetingsRouter.delete('/:id', requireRole('admin', 'chair'), (req: AuthedRequest, res) => {
  const meeting = get('SELECT id, title FROM meetings WHERE id = ?', req.params.id)
  if (!meeting) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy cuộc họp.' })

  run('DELETE FROM meeting_invites WHERE meeting_id = ?', req.params.id)
  run('DELETE FROM attendance WHERE meeting_id = ?', req.params.id)
  run('DELETE FROM absence_reports WHERE meeting_id = ?', req.params.id)
  run('DELETE FROM minutes WHERE meeting_id = ?', req.params.id)
  run('DELETE FROM recordings WHERE meeting_id = ?', req.params.id)
  run('DELETE FROM meetings WHERE id = ?', req.params.id)
  logAudit({ actor: auditActor(req), action: 'meeting_delete', resourceType: 'meeting', resourceId: String(req.params.id), ip: requestIp(req), detail: { title: String(meeting.title) } })

  res.status(204).end()
})

meetingsRouter.patch('/:id/location', requireRole('admin', 'chair'), (req, res) => {
  const { lat, lng, radiusMeters, requireGps, location } = req.body ?? {}
  const meeting = get('SELECT id FROM meetings WHERE id = ?', req.params.id)
  if (!meeting) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy cuộc họp.' })

  if (typeof lat === 'number' && Number.isFinite(lat)) run('UPDATE meetings SET lat = ? WHERE id = ?', lat, req.params.id)
  if (typeof lng === 'number' && Number.isFinite(lng)) run('UPDATE meetings SET lng = ? WHERE id = ?', lng, req.params.id)
  if (typeof radiusMeters === 'number' && radiusMeters > 0) run('UPDATE meetings SET radius_meters = ? WHERE id = ?', radiusMeters, req.params.id)
  if (typeof requireGps === 'boolean') run('UPDATE meetings SET require_gps = ? WHERE id = ?', requireGps ? 1 : 0, req.params.id)
  if (typeof location === 'string' && location.trim()) run('UPDATE meetings SET location = ? WHERE id = ?', location.trim(), req.params.id)

  res.json({ meeting: meetingRow(get('SELECT * FROM meetings WHERE id = ?', req.params.id)!) })
})

meetingsRouter.post(['/:id/start', '/:id/start-attendance'], requireRole('admin', 'chair'), (req, res) => {
  run("UPDATE meetings SET status = 'live' WHERE id = ?", req.params.id)
  logAudit({ actor: auditActor(req), action: 'meeting_start', resourceType: 'meeting', resourceId: String(req.params.id), ip: requestIp(req) })
  res.json({ status: 'live' })
})

meetingsRouter.post(['/:id/end', '/:id/end-attendance'], requireRole('admin', 'chair'), (req, res) => {
  run("UPDATE meetings SET status = 'completed' WHERE id = ?", req.params.id)
  logAudit({ actor: auditActor(req), action: 'meeting_end', resourceType: 'meeting', resourceId: String(req.params.id), ip: requestIp(req) })
  res.json({ status: 'completed' })
})

meetingsRouter.post('/:id/attendance', (req: AuthedRequest, res) => {
  const meeting = get<{ id: string; date_text: string; time_text: string; require_gps: number; lat: number | null; lng: number | null; radius_meters: number | null }>('SELECT id, date_text, time_text, require_gps, lat, lng, radius_meters FROM meetings WHERE id = ?', req.params.id)
  if (!meeting) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy cuộc họp.' })
  const win = meetingWindow(String(meeting.date_text), String(meeting.time_text))
  if (win.status !== 'open') {
    return res.status(403).json({
      error: 'WINDOW_CLOSED',
      message: win.status === 'not-open'
        ? 'Điểm danh chưa mở. Khung giờ mở từ 15 phút trước khi họp.'
        : 'Đã kết thúc điểm danh (15 phút sau khi họp bắt đầu).',
      window: win,
    })
  }

  const userLat = typeof req.body?.lat === 'number' && Number.isFinite(req.body.lat) ? req.body.lat : null
  const userLng = typeof req.body?.lng === 'number' && Number.isFinite(req.body.lng) ? req.body.lng : null
  const gpsCheck = validateMeetingGps(meeting, userLat, userLng)
  if (!gpsCheck.valid) {
    return res.status(403).json({ error: gpsCheck.code, message: gpsCheck.error })
  }

  const method = req.body?.method === 'manual' ? 'manual' : 'face'
  const confidence = typeof req.body?.confidence === 'number' ? req.body.confidence : null
  run(
    'INSERT INTO attendance (id, meeting_id, user_id, method, confidence, lat, lng, distance_meters) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(meeting_id, user_id) DO UPDATE SET method=excluded.method, confidence=excluded.confidence, lat=excluded.lat, lng=excluded.lng, distance_meters=excluded.distance_meters',
    randomUUID(), meeting.id, req.user!.id, method, confidence, userLat, userLng, gpsCheck.distanceMeters,
  )
  if (method === 'manual') logAudit({ actor: auditActor(req), action: 'attendance_manual', resourceType: 'meeting', resourceId: meeting.id, ip: requestIp(req) })
  const attendanceCount = get<{ count: number }>('SELECT COUNT(*) AS count FROM attendance WHERE meeting_id = ?', meeting.id)?.count ?? 0
  res.json({ attended: true, attendanceCount, window: win, distanceMeters: gpsCheck.distanceMeters })
})

meetingsRouter.get('/:id/attendance', requireRole('admin', 'chair'), (req, res) => {
  const rows = q(`SELECT u.id AS user_id, u.name, u.initials, a.method, a.confidence, a.distance_meters, a.created_at, u.role AS user_role FROM attendance a JOIN users u ON u.id = a.user_id WHERE a.meeting_id = ? ORDER BY a.created_at`, req.params.id)
  const absences = q(`SELECT r.id, r.user_id, r.reason, r.status, r.created_at, u.name, u.initials, u.unit
                      FROM absence_reports r
                      JOIN users u ON u.id = r.user_id
                      WHERE r.meeting_id = ?
                      ORDER BY r.created_at DESC`, req.params.id)
  res.json({
    attendance: rows.map(row => ({
      userId: String(row.user_id),
      name: String(row.name),
      initials: String(row.initials),
      method: String(row.method),
      confidence: row.confidence === null ? null : Number(row.confidence),
      distanceMeters: row.distance_meters != null ? Number(row.distance_meters) : null,
      time: String(row.created_at),
      role: String(row.user_role),
    })),
    absences: absences.map(r => ({
      id: String(r.id),
      userId: String(r.user_id),
      name: String(r.name),
      initials: String(r.initials),
      unit: String(r.unit ?? ''),
      reason: String(r.reason),
      status: String(r.status),
      submittedAt: String(r.created_at),
    })),
  })
})

// Điểm danh của chính người dùng đang đăng nhập (member) — không lộ dữ liệu người khác.
meetingsRouter.get('/:id/attendance/me', (req: AuthedRequest, res) => {
  const meeting = get<{ id: string }>('SELECT id FROM meetings WHERE id = ?', req.params.id)
  if (!meeting) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy cuộc họp.' })
  const row = get<{ method: string; confidence: number | null; distance_meters: number | null; created_at: string }>(
    'SELECT method, confidence, distance_meters, created_at FROM attendance WHERE meeting_id = ? AND user_id = ?',
    req.params.id, req.user!.id,
  )
  if (!row) return res.json({ attendance: null })
  res.json({
    attendance: {
      userId: req.user!.id,
      name: req.user!.name,
      initials: req.user!.initials,
      method: String(row.method),
      confidence: row.confidence === null ? null : Number(row.confidence),
      distanceMeters: row.distance_meters != null ? Number(row.distance_meters) : null,
      time: String(row.created_at),
      role: req.user!.role,
    },
  })
})
