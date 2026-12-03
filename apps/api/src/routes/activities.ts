import { Router } from 'express'
import { authRequired, AuthedRequest } from '../auth.js'
import { q } from '../db.js'

export const activitiesRouter = Router()
activitiesRouter.use(authRequired)

export interface ActivityItem {
  kind: 'meeting' | 'attendance' | 'absence' | 'face' | 'recording' | 'minutes'
  title: string
  description: string
  time: string
}

activitiesRouter.get('/', (req: AuthedRequest, res) => {
  const user = req.user!
  const rows: { kind: ActivityItem['kind']; title: string; description: string; time: string }[] = []

  // Role member chỉ được xem hoạt động của chính bản thân, không xem được hoạt động của admin, chair hay đảng viên khác
  if (user.role === 'member') {
    // 1. Điểm danh của bản thân
    for (const a of q<{ title: string; created_at: string }>(
      `SELECT m.title, a.created_at
       FROM attendance a
       JOIN meetings m ON m.id = a.meeting_id
       WHERE a.user_id = ?
       ORDER BY a.created_at DESC LIMIT 30`,
      user.id,
    )) {
      rows.push({
        kind: 'attendance',
        title: 'Điểm danh cuộc họp',
        description: `Đã điểm danh · ${String(a.title)}`,
        time: String(a.created_at),
      })
    }

    // 2. Kê khai vắng mặt của bản thân
    for (const r of q<{ title: string; created_at: string }>(
      `SELECT m.title, r.created_at
       FROM absence_reports r
       JOIN meetings m ON m.id = r.meeting_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC LIMIT 30`,
      user.id,
    )) {
      rows.push({
        kind: 'absence',
        title: 'Kê khai vắng mặt',
        description: `Đã gửi báo vắng / đến muộn · ${String(r.title)}`,
        time: String(r.created_at),
      })
    }

    // 3. Đăng ký khuôn mặt của bản thân
    for (const f of q<{ status: string; created_at: string }>(
      `SELECT fr.status, fr.created_at
       FROM face_requests fr
       WHERE fr.user_id = ?
       ORDER BY fr.created_at DESC LIMIT 30`,
      user.id,
    )) {
      const title =
        f.status === 'pending'
          ? 'Đăng ký khuôn mặt (Chờ duyệt)'
          : f.status === 'approved'
            ? 'Khuôn mặt đã được duyệt'
            : 'Đăng ký khuôn mặt bị từ chối'
      rows.push({
        kind: 'face',
        title,
        description: 'Dữ liệu nhận diện khuôn mặt cá nhân',
        time: String(f.created_at),
      })
    }

    rows.sort((a, b) => b.time.localeCompare(a.time))
    return res.json({ activities: rows.slice(0, 30) })
  }

  // Admin và Chair xem toàn bộ hoạt động của đơn vị
  for (const m of q('SELECT title, created_at FROM meetings ORDER BY created_at DESC LIMIT 30')) {
    rows.push({ kind: 'meeting', title: 'Tạo cuộc họp', description: String(m.title), time: String(m.created_at) })
  }

  for (const a of q(`SELECT u.name AS actor, m.title, a.created_at FROM attendance a JOIN users u ON u.id = a.user_id JOIN meetings m ON m.id = a.meeting_id ORDER BY a.created_at DESC LIMIT 30`)) {
    rows.push({ kind: 'attendance', title: 'Điểm danh', description: `${String(a.actor)} · ${String(a.title)}`, time: String(a.created_at) })
  }

  for (const a of q(`SELECT u.name AS actor, m.title, r.created_at FROM absence_reports r JOIN users u ON u.id = r.user_id JOIN meetings m ON m.id = r.meeting_id ORDER BY r.created_at DESC LIMIT 30`)) {
    rows.push({ kind: 'absence', title: 'Kê khai vắng mặt', description: `${String(a.actor)} · ${String(a.title)}`, time: String(a.created_at) })
  }

  for (const f of q(`SELECT u.name AS actor, fr.status, fr.created_at FROM face_requests fr JOIN users u ON u.id = fr.user_id ORDER BY fr.created_at DESC LIMIT 30`)) {
    const title = f.status === 'pending' ? 'Đăng ký khuôn mặt (chờ duyệt)' : f.status === 'approved' ? 'Khuôn mặt được duyệt' : 'Đăng ký khuôn mặt bị từ chối'
    rows.push({ kind: 'face', title, description: String(f.actor), time: String(f.created_at) })
  }

  for (const r of q(`SELECT m.title, r.status, r.created_at FROM recordings r JOIN meetings m ON m.id = r.meeting_id ORDER BY r.created_at DESC LIMIT 30`)) {
    const title = r.status === 'completed' ? 'Ghi âm đã được xử lý' : r.status === 'failed' ? 'Ghi âm lỗi xử lý' : 'Ghi âm mới được tải lên'
    rows.push({ kind: 'recording', title, description: String(r.title), time: String(r.created_at) })
  }

  for (const min of q(`SELECT m.title, min.status, min.created_at FROM minutes min JOIN meetings m ON m.id = min.meeting_id ORDER BY min.created_at DESC LIMIT 30`)) {
    const title = min.status === 'ready' ? 'Biên bản đã sẵn sàng' : min.status === 'failed' ? 'Tạo biên bản thất bại' : 'Đang tạo biên bản'
    rows.push({ kind: 'minutes', title, description: String(min.title), time: String(min.created_at) })
  }

  rows.sort((a, b) => b.time.localeCompare(a.time))
  res.json({ activities: rows.slice(0, 30) })
})
