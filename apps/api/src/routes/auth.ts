import { Router, type Request, type Response } from 'express'
import { randomUUID } from 'node:crypto'
import { get, run } from '../db.js'
import { AuthedRequest, authRequired, hashPassword, publicUser, signToken, verifyPassword } from '../auth.js'
import { logAudit, requestIp } from '../audit.js'
import { sendOtpEmail } from '../mailer.js'

export const authRouter = Router()

authRouter.post('/login', async (req: Request, res: Response) => {
  const { username, password } = req.body ?? {}
  if (typeof username !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'VALIDATION', message: 'Thiếu username hoặc password.' })
  const ip = requestIp(req)
  const row = get('SELECT * FROM users WHERE username = ?', username.trim().toLowerCase())
  if (!row || !verifyPassword(password, String(row.password_hash))) {
    logAudit({ actor: null, action: 'login_failed', resourceType: 'user', resourceId: row ? String(row.id) : null, ip, detail: { username: username.trim().toLowerCase() } })
    return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Tên đăng nhập hoặc mật khẩu không đúng.' })
  }
  if (!row.active) {
    logAudit({ actor: { id: String(row.id), name: String(row.name) }, action: 'login_failed', resourceType: 'user', resourceId: String(row.id), ip, detail: { username: username.trim().toLowerCase(), reason: 'disabled' } })
    return res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'Tài khoản đã bị khóa.' })
  }
  const user = publicUser(row)
  const profile = get('SELECT avatar_url FROM member_profiles WHERE user_id = ?', user.id)
  const token = await signToken(user)
  logAudit({ actor: user, action: 'login', resourceType: 'user', resourceId: user.id, ip, detail: { username: user.username } })
  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      initials: user.initials,
      role: user.role,
      roleLabel: user.role === 'admin' ? 'Quản trị viên' : user.role === 'chair' ? 'Chủ trì cuộc họp' : 'Đảng viên',
      unit: user.unit,
      firstLogin: user.firstLogin,
      avatarUrl: profile?.avatar_url != null ? String(profile.avatar_url) : null,
    },
  })
})

authRouter.get('/me', authRequired, (req: AuthedRequest, res) => {
  const row = get('SELECT id, username, name, initials, role, unit, first_login FROM users WHERE id = ?', req.user!.id)
  if (!row) return res.status(404).json({ error: 'NOT_FOUND' })
  const profile = get('SELECT avatar_url FROM member_profiles WHERE user_id = ?', row.id)
  res.json({
    user: {
      id: String(row.id),
      name: String(row.name),
      initials: String(row.initials),
      role: row.role,
      roleLabel: row.role === 'admin' ? 'Quản trị viên' : row.role === 'chair' ? 'Chủ trì cuộc họp' : 'Đảng viên',
      unit: String(row.unit),
      firstLogin: Boolean(row.first_login),
      avatarUrl: profile?.avatar_url != null ? String(profile.avatar_url) : null,
    },
  })
})

// Đổi mật khẩu (dùng cho lần đăng nhập đầu tiên hoặc đổi trong phần cài đặt)
authRouter.post('/change-password', authRequired, (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {}
  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(400).json({ error: 'VALIDATION', message: 'Mật khẩu mới phải có ít nhất 8 ký tự.' })
  }
  const row = get('SELECT * FROM users WHERE id = ?', req.user!.id)
  if (!row) return res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy tài khoản.' })
  if (currentPassword && !verifyPassword(currentPassword, String(row.password_hash))) {
    return res.status(400).json({ error: 'INVALID_PASSWORD', message: 'Mật khẩu hiện tại không đúng.' })
  }

  run('UPDATE users SET password_hash = ?, first_login = 0 WHERE id = ?', hashPassword(newPassword), req.user!.id)
  logAudit({
    actor: req.user!,
    action: 'password_change',
    resourceType: 'user',
    resourceId: req.user!.id,
    ip: requestIp(req),
    detail: { firstLogin: Boolean(row.first_login) },
  })

  res.json({ ok: true, message: 'Đổi mật khẩu thành công.' })
})

// Quên mật khẩu - Bước 1: Yêu cầu mã OTP qua Gmail đã đăng ký
authRouter.post('/forgot-password', async (req: Request, res: Response) => {
  const { email } = req.body ?? {}
  if (!email || typeof email !== 'string' || !email.trim()) {
    return res.status(400).json({ error: 'VALIDATION', message: 'Vui lòng nhập Gmail/Email đã đăng ký.' })
  }
  const cleanEmail = email.trim().toLowerCase()
  const row = get<{ id: string; username: string; name: string; active: number }>(`
    SELECT u.id, u.username, u.name, u.active
    FROM member_profiles mp
    JOIN users u ON u.id = mp.user_id
    WHERE LOWER(TRIM(mp.email)) = ?
  `, cleanEmail)

  if (!row) {
    return res.status(404).json({
      error: 'NOT_FOUND',
      message: 'Không tìm thấy tài khoản nào gắn với Gmail này. Vui lòng kiểm tra lại hoặc liên hệ Quản trị viên.',
    })
  }
  if (!row.active) {
    return res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'Tài khoản của đồng chí đang bị khóa.' })
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString()
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
  const resetId = randomUUID()

  run('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0', row.id)
  run('INSERT INTO password_resets (id, user_id, email, otp, expires_at, used) VALUES (?, ?, ?, ?, ?, 0)',
    resetId, row.id, cleanEmail, otp, expiresAt)

  console.log(`\n========================================\n[OTP GMAIL] Gửi mã xác nhận đến: ${cleanEmail}\nMã OTP: ${otp} (Hiệu lực 15 phút)\nTài khoản: ${row.username} (${row.name})\n========================================\n`)

  const mailResult = await sendOtpEmail(cleanEmail, otp, row.name)

  logAudit({
    actor: { id: row.id, name: row.name },
    action: 'password_reset_request',
    resourceType: 'user',
    resourceId: row.id,
    ip: requestIp(req),
    detail: { email: cleanEmail, mailSent: mailResult.sent },
  })

  res.json({
    ok: true,
    message: mailResult.sent
      ? `Mã OTP đã được gửi về Gmail của đồng chí (${cleanEmail}). Vui lòng kiểm tra hộp thư (cả mục Spam/Thư rác)!`
      : `Mã OTP xác thực đã được tạo cho ${cleanEmail}. (Máy chủ chưa cấu hình tài khoản gửi thư SMTP, mã hiển thị trên màn hình để kiểm tra).`,
    previewOtp: mailResult.sent ? undefined : otp,
    mailSent: mailResult.sent,
    mailMessage: mailResult.sent ? undefined : (mailResult as { message?: string }).message,
  })
})

// Quên mật khẩu - Bước 2: Xác nhận mã OTP
authRouter.post('/verify-otp', (req: Request, res: Response) => {
  const { email, otp } = req.body ?? {}
  if (!email || !otp) {
    return res.status(400).json({ error: 'VALIDATION', message: 'Thiếu email hoặc mã OTP.' })
  }
  const cleanEmail = String(email).trim().toLowerCase()
  const cleanOtp = String(otp).trim()

  const reset = get<{ id: string; user_id: string; expires_at: string }>(`
    SELECT id, user_id, expires_at
    FROM password_resets
    WHERE LOWER(TRIM(email)) = ? AND otp = ? AND used = 0
    ORDER BY created_at DESC
    LIMIT 1
  `, cleanEmail, cleanOtp)

  if (!reset) {
    return res.status(400).json({ error: 'INVALID_OTP', message: 'Mã OTP không chính xác hoặc đã được sử dụng.' })
  }

  if (new Date(reset.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'OTP_EXPIRED', message: 'Mã OTP đã hết hạn (quá 15 phút). Vui lòng yêu cầu mã mới.' })
  }

  res.json({ ok: true, resetId: reset.id, message: 'Xác thực mã OTP thành công.' })
})

// Quên mật khẩu - Bước 3: Đổi mật khẩu mới sau khi xác thực OTP thành công
authRouter.post('/reset-password', (req: Request, res: Response) => {
  const { email, otp, resetId, newPassword } = req.body ?? {}
  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(400).json({ error: 'VALIDATION', message: 'Mật khẩu mới phải có ít nhất 8 ký tự.' })
  }
  const cleanEmail = String(email || '').trim().toLowerCase()
  const cleanOtp = String(otp || '').trim()

  const reset = get<{ id: string; user_id: string; expires_at: string }>(`
    SELECT id, user_id, expires_at
    FROM password_resets
    WHERE (id = ? OR (LOWER(TRIM(email)) = ? AND otp = ?)) AND used = 0
    ORDER BY created_at DESC
    LIMIT 1
  `, resetId || '', cleanEmail, cleanOtp)

  if (!reset) {
    return res.status(400).json({ error: 'INVALID_REQUEST', message: 'Yêu cầu không hợp lệ hoặc mã OTP đã được sử dụng.' })
  }
  if (new Date(reset.expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'OTP_EXPIRED', message: 'Phiên đặt lại mật khẩu đã hết hạn. Vui lòng thực hiện lại.' })
  }

  run('UPDATE users SET password_hash = ?, first_login = 0 WHERE id = ?', hashPassword(newPassword), reset.user_id)
  run('UPDATE password_resets SET used = 1 WHERE id = ?', reset.id)

  const user = get<{ username: string; name: string }>('SELECT username, name FROM users WHERE id = ?', reset.user_id)
  logAudit({
    actor: { id: reset.user_id, name: user?.name || 'User' },
    action: 'password_reset_completed',
    resourceType: 'user',
    resourceId: reset.user_id,
    ip: requestIp(req),
    detail: { username: user?.username },
  })

  res.json({ ok: true, message: 'Đổi mật khẩu thành công. Đồng chí có thể đăng nhập bằng mật khẩu mới.' })
})
