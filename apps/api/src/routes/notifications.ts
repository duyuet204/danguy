import { Router } from 'express'
import { authRequired, AuthedRequest } from '../auth.js'
import { q, get, run } from '../db.js'

export const notificationsRouter = Router()
notificationsRouter.use(authRequired)

export interface NotificationItem {
  id: string
  title: string
  description: string
  time: string
  rawTime: string
  type: 'meeting' | 'approval' | 'system'
  unread: boolean
}

function formatRelativeTime(dateStr: string): string {
  try {
    const d = new Date(dateStr.endsWith('Z') || dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T') + 'Z')
    const now = new Date()
    const diffMs = now.getTime() - d.getTime()
    const diffSec = Math.floor(diffMs / 1000)
    const diffMin = Math.floor(diffSec / 60)
    const diffHour = Math.floor(diffMin / 60)
    const diffDay = Math.floor(diffHour / 24)

    if (diffMin < 1) return 'Vừa xong'
    if (diffMin < 60) return `${diffMin} phút trước`
    if (diffHour < 24 && now.getDate() === d.getDate()) {
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    }
    if (diffDay === 1 || (diffDay === 0 && now.getDate() !== d.getDate())) return 'Hôm qua'
    if (diffDay < 7) return `${diffDay} ngày trước`

    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
  } catch {
    return dateStr
  }
}

// Lấy 3 thông báo thực tế gần nhất theo tài khoản đang đăng nhập
notificationsRouter.get('/', (req: AuthedRequest, res) => {
  const user = req.user!
  const items: Array<{
    id: string
    title: string
    description: string
    rawTime: string
    type: 'meeting' | 'approval' | 'system'
    priority?: number
  }> = []

  // 1. Kiểm tra trạng thái khuôn mặt cá nhân
  const faceEmb = get<{ id: string }>('SELECT id FROM face_embeddings WHERE user_id = ?', user.id)
  if (!faceEmb) {
    const faceReq = get<{ status: string; created_at: string }>(
      'SELECT status, created_at FROM face_requests WHERE user_id = ?',
      user.id
    )
    if (faceReq && faceReq.status === 'pending') {
      items.push({
        id: `face-pending-${user.id}`,
        title: 'Đăng ký khuôn mặt đang chờ duyệt',
        description: 'Dữ liệu khuôn mặt của đồng chí đã gửi, đang chờ Chi ủy xét duyệt.',
        rawTime: faceReq.created_at,
        type: 'system',
        priority: 2,
      })
    } else {
      items.push({
        id: `face-req-${user.id}`,
        title: 'Yêu cầu đăng ký khuôn mặt',
        description: 'Đồng chí chưa đăng ký khuôn mặt. Vui lòng vào Hồ sơ để quét mặt điểm danh.',
        rawTime: new Date().toISOString(),
        type: 'system',
        priority: 3,
      })
    }
  }

  // 2. Các đơn xin vắng họp
  if (user.role === 'admin' || user.role === 'chair') {
    const pendingAbsences = q<{
      id: string
      reason: string
      created_at: string
      user_name: string
      meeting_title: string
    }>(
      `SELECT r.id, r.reason, r.created_at, u.name AS user_name, m.title AS meeting_title
       FROM absence_reports r
       JOIN users u ON u.id = r.user_id
       JOIN meetings m ON m.id = r.meeting_id
       WHERE r.status = 'pending'
       ORDER BY r.created_at DESC LIMIT 3`
    )
    for (const pa of pendingAbsences) {
      items.push({
        id: `abs-pending-${pa.id}`,
        title: 'Đơn xin vắng họp cần duyệt',
        description: `${pa.user_name} xin vắng: "${pa.meeting_title}" · Lý do: ${pa.reason}`,
        rawTime: pa.created_at,
        type: 'approval',
        priority: 2,
      })
    }
  } else {
    const myAbsences = q<{
      id: string
      reason: string
      status: string
      created_at: string
      meeting_title: string
    }>(
      `SELECT r.id, r.reason, r.status, r.created_at, m.title AS meeting_title
       FROM absence_reports r
       JOIN meetings m ON m.id = r.meeting_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC LIMIT 2`,
      user.id
    )
    for (const ma of myAbsences) {
      const statusLabel =
        ma.status === 'approved'
          ? 'Đã được phê duyệt'
          : ma.status === 'rejected'
            ? 'Không được phê duyệt'
            : 'Đang chờ xem xét'
      items.push({
        id: `abs-${ma.id}`,
        title: `Đơn xin vắng họp (${statusLabel})`,
        description: `Cuộc họp: "${ma.meeting_title}" · Lý do: ${ma.reason}`,
        rawTime: ma.created_at,
        type: 'approval',
        priority: 1,
      })
    }
  }

  // 3. Cuộc họp mới / sắp tới trong hệ thống
  const meetings = q<{
    id: string
    title: string
    date_text: string
    time_text: string
    location: string
    status: string
    created_at: string
  }>(
    'SELECT id, title, date_text, time_text, location, status, created_at FROM meetings ORDER BY created_at DESC LIMIT 5'
  )
  for (const m of meetings) {
    const statusNote = m.status === 'in_progress' ? ' (Đang diễn ra)' : ''
    items.push({
      id: `mtg-${m.id}`,
      title: `${m.title}${statusNote}`,
      description: `Lịch họp: ${m.time_text} ngày ${m.date_text} · ${m.location}`,
      rawTime: m.created_at,
      type: 'meeting',
      priority: m.status === 'in_progress' ? 2 : 1,
    })
  }

  // 4. Biên bản cuộc họp đã sẵn sàng
  const minutes = q<{
    id: string
    meeting_title: string
    created_at: string
  }>(
    `SELECT min.id, min.created_at, m.title AS meeting_title
     FROM minutes min
     JOIN meetings m ON m.id = min.meeting_id
     WHERE min.status = 'ready'
     ORDER BY min.created_at DESC LIMIT 2`
  )
  for (const min of minutes) {
    items.push({
      id: `min-${min.id}`,
      title: `Biên bản: ${min.meeting_title}`,
      description: 'Biên bản và kết luận cuộc họp đã được ban hành.',
      rawTime: min.created_at,
      type: 'approval',
      priority: 1,
    })
  }

  // 5. Tài liệu sinh hoạt mới
  const documents = q<{
    id: string
    title: string
    category: string
    created_at: string
  }>(
    'SELECT id, title, category, created_at FROM documents ORDER BY created_at DESC LIMIT 2'
  )
  for (const d of documents) {
    items.push({
      id: `doc-${d.id}`,
      title: `Tài liệu mới: ${d.title}`,
      description: `Tài liệu sinh hoạt chuyên đề (${d.category}) vừa được tải lên.`,
      rawTime: d.created_at,
      type: 'approval',
      priority: 1,
    })
  }

  // Lấy danh sách ID đã đọc của user
  const readRows = q<{ notif_id: string }>(
    'SELECT notif_id FROM notification_reads WHERE user_id = ?',
    user.id
  )
  const readSet = new Set(readRows.map(r => r.notif_id))

  // Sắp xếp: Ưu tiên sự kiện cần xử lý, sau đó xếp theo thời gian mới nhất
  items.sort((a, b) => {
    const unreadA = readSet.has(a.id) ? 0 : 1
    const unreadB = readSet.has(b.id) ? 0 : 1
    if (unreadA !== unreadB) return unreadB - unreadA

    const prioDiff = (b.priority ?? 1) - (a.priority ?? 1)
    if (prioDiff !== 0) return prioDiff

    return b.rawTime.localeCompare(a.rawTime)
  })

  // Lấy đúng 3 thông báo gần nhất theo yêu cầu
  const top3 = items.slice(0, 3).map(item => ({
    id: item.id,
    title: item.title,
    description: item.description,
    time: formatRelativeTime(item.rawTime),
    type: item.type,
    unread: !readSet.has(item.id),
  }))

  res.json({ notifications: top3 })
})

// Đánh dấu đã đọc thông báo
notificationsRouter.post('/mark-read', (req: AuthedRequest, res) => {
  const user = req.user!
  const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : []

  if (ids.length > 0) {
    for (const notifId of ids) {
      run(
        'INSERT INTO notification_reads (user_id, notif_id) VALUES (?, ?) ON CONFLICT(user_id, notif_id) DO NOTHING',
        user.id,
        notifId
      )
    }
  } else {
    // Nếu không truyền ID cụ thể: đánh dấu tất cả các thông báo hiện có của user
    const topItems = q<{ notif_id: string }>(
      'SELECT notif_id FROM notification_reads WHERE user_id = ?',
      user.id
    )
    // Gọi trực tiếp các id tương ứng
    const allRecentIds = [
      `face-req-${user.id}`,
      `face-pending-${user.id}`,
      ...q<{ id: string }>('SELECT id FROM meetings ORDER BY created_at DESC LIMIT 5').map(m => `mtg-${m.id}`),
      ...q<{ id: string }>('SELECT id FROM absence_reports ORDER BY created_at DESC LIMIT 5').map(r => `abs-pending-${r.id}`),
      ...q<{ id: string }>('SELECT id FROM absence_reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 3', user.id).map(r => `abs-${r.id}`),
      ...q<{ id: string }>('SELECT id FROM minutes WHERE status = \'ready\' ORDER BY created_at DESC LIMIT 3').map(m => `min-${m.id}`),
      ...q<{ id: string }>('SELECT id FROM documents ORDER BY created_at DESC LIMIT 3').map(d => `doc-${d.id}`),
    ]

    for (const notifId of allRecentIds) {
      run(
        'INSERT INTO notification_reads (user_id, notif_id) VALUES (?, ?) ON CONFLICT(user_id, notif_id) DO NOTHING',
        user.id,
        notifId
      )
    }
  }

  res.json({ ok: true })
})
