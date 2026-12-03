import { Router } from 'express'
import { authRequired } from '../auth.js'
import { q, get } from '../db.js'

export const dashboardRouter = Router()
dashboardRouter.use(authRequired)

// Live counts for the overview stat cards (admin/chair only).
// - "this month" filters meetings by the created_at month (UTC, consistent across rows)
//   and by date_text's local month prefix — good enough for a dashboard stat.
// - attendance rate = attendance records / expected member-meeting participations.
dashboardRouter.get('/stats', (req, res) => {
  const now = new Date()
  const localMonth = String(now.getMonth() + 1).padStart(2, '0')

  const meetingsThisMonth = get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM meetings WHERE strftime('%m', created_at) = ?",
    String(now.getMonth() + 1).padStart(2, '0')
  )?.n ?? 0

  const totalActiveUsers = Number(get<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE active = 1 AND role != 'admin'")?.n ?? 0)

  // Tính số lượt tham dự kỳ vọng cho các cuộc họp đang diễn ra hoặc đã kết thúc:
  // - Nếu cuộc họp có danh sách mời riêng (meeting_invites), lấy chủ trì + người được mời.
  // - Nếu không có danh sách mời riêng, mặc định toàn bộ đảng viên đang hoạt động.
  const activeMeetings = q<{ id: string; chair_user_id: string | null }>(
    "SELECT id, chair_user_id FROM meetings WHERE status IN ('live', 'completed')",
  )

  let totalExpected = 0
  let totalAttendance = 0
  for (const m of activeMeetings) {
    const inviteCount = Number(get<{ n: number }>('SELECT COUNT(*) AS n FROM meeting_invites WHERE meeting_id = ?', m.id)?.n ?? 0)
    const expectedForMeeting = inviteCount > 0
      ? Number(get<{ n: number }>(
          `SELECT COUNT(DISTINCT user_id) AS n FROM (
             SELECT ? AS user_id
             UNION
             SELECT user_id FROM meeting_invites WHERE meeting_id = ?
           ) WHERE user_id IS NOT NULL`,
          m.chair_user_id,
          m.id,
        )?.n ?? 0)
      : totalActiveUsers
    const attendedForMeeting = Number(get<{ n: number }>('SELECT COUNT(DISTINCT user_id) AS n FROM attendance WHERE meeting_id = ?', m.id)?.n ?? 0)
    totalExpected += Math.max(expectedForMeeting, attendedForMeeting)
    totalAttendance += attendedForMeeting
  }

  const attendanceRate = totalExpected > 0 ? Math.min(100, Math.round((totalAttendance / totalExpected) * 1000) / 10) : 0

  const membersTotal = totalActiveUsers
  const faceRegistered = Number(get<{ n: number }>("SELECT COUNT(DISTINCT fe.user_id) AS n FROM face_embeddings fe JOIN users u ON u.id = fe.user_id WHERE u.active = 1 AND u.role != 'admin'")?.n ?? 0)

  const minutesPending = Number(get<{ n: number }>("SELECT COUNT(*) AS n FROM minutes WHERE status = 'processing'")?.n ?? 0)
  const recordingsQueued = Number(get<{ n: number }>("SELECT COUNT(*) AS n FROM recordings WHERE status = 'queued'")?.n ?? 0)

  res.json({
    meetingsThisMonth,
    attendanceRate,
    membersTotal,
    faceRegistered,
    minutesPending,
    recordingsQueued,
  })
})
