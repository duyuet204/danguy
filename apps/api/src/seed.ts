import { randomUUID } from 'node:crypto'
import { db, get, run } from './db.js'
import { hashPassword } from './auth.js'

const users = [
  { username: 'admin', password: 'admin123', name: 'Phạm Duy', initials: 'LM', role: 'admin', unit: 'Đảng ủy cơ quan' },
  { username: 'chair', password: 'chair123', name: 'Nguyễn Văn An', initials: 'NA', role: 'chair', unit: 'Chi bộ Văn phòng' },
  { username: 'member', password: 'member123', name: 'Trần Thị Bích', initials: 'TB', role: 'member', unit: 'Chi bộ Văn phòng' },
  { username: 'member2', password: 'member123', name: 'Hoàng Thu Hà', initials: 'TH', role: 'member', unit: 'Chi bộ Công đoàn' },
  { username: 'member3', password: 'member123', name: 'Bùi Tiến Sĩ', initials: 'TS', role: 'member', unit: 'Chi bộ Văn phòng' },
]

for (const item of users) {
  if (get('SELECT id FROM users WHERE username = ?', item.username)) continue
  const id = `u-${item.username}`
  run('INSERT INTO users (id, username, password_hash, name, initials, role, unit) VALUES (?, ?, ?, ?, ?, ?, ?)', id, item.username, hashPassword(item.password), item.name, item.initials, item.role, item.unit)
  run('INSERT INTO member_profiles (user_id, dob, joined_date, phone, party_badge) VALUES (?, ?, ?, ?, ?)', id, '08/06/1982', '22/04/2002', '0912 222 333', '20 năm tuổi Đảng')
}

const chairId = get<{ id: string }>('SELECT id FROM users WHERE username = ?', 'chair')?.id
if (chairId && !get('SELECT id FROM meetings LIMIT 1')) {
  const meetingId = 'mtg-demo-1'
  run(
    'INSERT INTO meetings (id, title, date_text, time_text, location, chair_user_id, chair_name, status, agenda, require_gps, lat, lng, radius_meters) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    meetingId, 'Sinh hoạt Chi bộ tháng 11', '16/11/2025', '08:00', 'Hội trường A, tầng 2', chairId, 'Nguyễn Văn An', 'live', 'Đánh giá công tác tháng, phổ biến nghị quyết, sinh hoạt chuyên đề',
    1, 21.028511, 105.854167, 200,
  )
  for (const username of ['member', 'member2', 'member3']) {
    const userId = get<{ id: string }>('SELECT id FROM users WHERE username = ?', username)?.id
    if (userId) run('INSERT OR IGNORE INTO meeting_invites (meeting_id, user_id) VALUES (?, ?)', meetingId, userId)
  }
}

db.close()
console.log('Database seeded.')
