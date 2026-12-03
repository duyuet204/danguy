import { Router } from 'express'
import { authRequired, AuthedRequest, requireRole } from '../auth.js'
import { q } from '../db.js'

export const attendanceHistoryRouter = Router()
attendanceHistoryRouter.use(authRequired)

interface HistoryRow {
  meeting_id: string
  meeting_title: string
  meeting_date: string
  meeting_time: string
  user_id: string
  user_name: string
  user_initials: string
  user_role: string
  method: string
  confidence: number | null
  distance_meters: number | null
  created_at: string
}

function toEntry(row: HistoryRow) {
  return {
    meetingId: String(row.meeting_id),
    meetingTitle: String(row.meeting_title),
    meetingDate: String(row.meeting_date),
    meetingTime: String(row.meeting_time),
    userId: String(row.user_id),
    userName: String(row.user_name),
    initials: String(row.user_initials),
    role: String(row.user_role),
    method: String(row.method),
    confidence: row.confidence === null ? null : Number(row.confidence),
    distanceMeters: row.distance_meters === null ? null : Number(row.distance_meters),
    time: String(row.created_at),
  }
}

interface AbsentRow {
  meeting_id: string
  meeting_title: string
  meeting_date: string
  meeting_time: string
  absence_reason: string | null
  absence_status: string | null
}

// My attendance history
attendanceHistoryRouter.get('/me', (req: AuthedRequest, res) => {
  const userId = req.user!.id
  const rows = q<HistoryRow>(
    `SELECT a.meeting_id, m.title AS meeting_title, m.date_text AS meeting_date, m.time_text AS meeting_time,
            a.user_id, u.name AS user_name, u.initials AS user_initials, u.role AS user_role,
            a.method, a.confidence, a.distance_meters, a.created_at
     FROM attendance a
     JOIN users u ON u.id = a.user_id
     JOIN meetings m ON m.id = a.meeting_id
     WHERE a.user_id = ?
     ORDER BY m.date_text DESC, a.created_at DESC`,
    userId,
  )
  const absentRows = q<AbsentRow>(
    `SELECT m.id AS meeting_id, m.title AS meeting_title, m.date_text AS meeting_date, m.time_text AS meeting_time,
            ar.reason AS absence_reason, ar.status AS absence_status
     FROM meetings m
     LEFT JOIN absence_reports ar ON ar.meeting_id = m.id AND ar.user_id = ?
     WHERE m.status = 'completed'
       AND NOT EXISTS (
         SELECT 1 FROM attendance a WHERE a.meeting_id = m.id AND a.user_id = ?
       )
     ORDER BY m.date_text DESC`,
    userId,
    userId,
  )
  res.json({
    history: rows.map(toEntry),
    absent: absentRows.map(r => ({
      meetingId: String(r.meeting_id),
      meetingTitle: String(r.meeting_title),
      meetingDate: String(r.meeting_date),
      meetingTime: String(r.meeting_time),
      reason: r.absence_reason ? String(r.absence_reason) : null,
      reportStatus: r.absence_status ? (String(r.absence_status) as 'pending' | 'approved' | 'rejected') : null,
    })),
  })
})

// All attendance history — admin/chair only
attendanceHistoryRouter.get('/all', requireRole('admin', 'chair'), (_req, res) => {
  const rows = q<HistoryRow>(
    `SELECT a.meeting_id, m.title AS meeting_title, m.date_text AS meeting_date, m.time_text AS meeting_time,
            a.user_id, u.name AS user_name, u.initials AS user_initials, u.role AS user_role,
            a.method, a.confidence, a.distance_meters, a.created_at
     FROM attendance a
     JOIN users u ON u.id = a.user_id
     JOIN meetings m ON m.id = a.meeting_id
     ORDER BY m.date_text DESC, a.created_at DESC`,
  )
  res.json({ history: rows.map(toEntry) })
})
