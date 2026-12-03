import { FormEvent, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Mail } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { api } from '../lib/api'

export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()

  // View state: 'login' | 'forgot'
  const [view, setView] = useState<'login' | 'forgot'>('login')

  // Login form state
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)

  // Forgot password state
  const [forgotStep, setForgotStep] = useState<'email' | 'otp' | 'password' | 'success'>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotError, setForgotError] = useState('')
  const [previewOtp, setPreviewOtp] = useState<string | null>(null)
  const [resetId, setResetId] = useState<string | null>(null)
  const [mailSent, setMailSent] = useState<boolean | null>(null)
  const [mailMessage, setMailMessage] = useState<string | null>(null)

  const submitLogin = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setNote('')
    const result = await login(username, password)
    setLoading(false)
    if (!result.ok) {
      setError(result.error ?? 'Đăng nhập thất bại.')
      if (result.demo) setNote('API chưa chạy — đang đăng nhập bằng dữ liệu demo.')
      return
    }
    navigate('/', { replace: true })
  }

  // Bước 1: Gửi mã OTP về Gmail
  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim()) {
      setForgotError('Vui lòng nhập địa chỉ Gmail / Email.')
      return
    }
    setForgotLoading(true)
    setForgotError('')
    const result = await api<{ ok: boolean; message?: string; previewOtp?: string; mailSent?: boolean; mailMessage?: string }>('/api/auth/forgot-password', 'POST', {
      email: email.trim(),
    })
    setForgotLoading(false)
    if (result.ok) {
      if (result.data?.previewOtp) setPreviewOtp(result.data.previewOtp)
      setMailSent(result.data?.mailSent ?? false)
      setMailMessage(result.data?.mailMessage ?? null)
      setForgotStep('otp')
    } else {
      setForgotError(result.error ?? 'Không thể gửi mã OTP. Vui lòng kiểm tra lại Gmail.')
    }
  }

  // Bước 2: Xác nhận mã OTP
  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault()
    if (otp.trim().length !== 6) {
      setForgotError('Mã OTP gồm 6 chữ số.')
      return
    }
    setForgotLoading(true)
    setForgotError('')
    const result = await api<{ ok: boolean; resetId?: string }>('/api/auth/verify-otp', 'POST', {
      email: email.trim(),
      otp: otp.trim(),
    })
    setForgotLoading(false)
    if (result.ok) {
      setResetId(result.data?.resetId ?? null)
      setForgotStep('password')
    } else {
      setForgotError(result.error ?? 'Mã OTP không chính xác hoặc đã hết hạn.')
    }
  }

  // Bước 3: Đổi mật khẩu mới
  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      setForgotError('Mật khẩu mới phải có tối thiểu 8 ký tự.')
      return
    }
    if (newPassword !== confirmPassword) {
      setForgotError('Xác nhận mật khẩu mới không khớp.')
      return
    }
    setForgotLoading(true)
    setForgotError('')
    const result = await api<{ ok: boolean; message?: string }>('/api/auth/reset-password', 'POST', {
      email: email.trim(),
      otp: otp.trim(),
      resetId,
      newPassword,
    })
    setForgotLoading(false)
    if (result.ok) {
      setForgotStep('success')
    } else {
      setForgotError(result.error ?? 'Không thể đổi mật khẩu. Vui lòng thử lại.')
    }
  }

  const resetForgotState = () => {
    setView('login')
    setForgotStep('email')
    setEmail('')
    setOtp('')
    setNewPassword('')
    setConfirmPassword('')
    setForgotError('')
    setPreviewOtp(null)
    setResetId(null)
  }

  return (
    <div className="flex min-h-screen bg-canvas">
      <div className="hidden w-[43%] flex-col justify-between overflow-hidden bg-navy p-12 text-white lg:flex">
        <div>
          <div className="flex items-center gap-3">
            <div className="brand-logo h-14"><img src="/logo-bua-liem.png" alt="Logo" /></div>
          </div>
          <div className="mt-28 max-w-sm">
            <p className="eyebrow text-gold">NỀN TẢNG SINH HOẠT SỐ</p>
            <h1 className="mt-4 font-serif text-5xl leading-[1.15]">
              Kết nối,<br />
              <span className="text-gold">sinh hoạt</span><br />
              và cống hiến.
            </h1>
            <p className="mt-6 text-sm leading-7 text-white/60">
              Quản lý cuộc họp, điểm danh tự động và lưu trữ nội dung sinh hoạt Đảng trong một không gian thống nhất.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col">
        <div className="w-full">
          <img
            src="/landing-welcome.webp"
            alt="Chào mừng đồng chí"
            className="block w-full h-auto lg:max-h-60 lg:object-cover"
          />
        </div>

        <div className="flex flex-1 items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-[400px]">
            <div className="mb-6 flex flex-col items-center lg:hidden">
            <div className="brand-logo h-24"><img src="/logo-bua-liem.png" alt="Logo" /></div>
          </div>

          {view === 'login' ? (
            /* --- FORM ĐĂNG NHẬP --- */
            <div>
              <div className="text-center">
                <p className="eyebrow">CHÀO MỪNG ĐỒNG CHÍ</p>
                <h2 className="mt-2 font-sans text-3xl font-bold text-navy">ĐĂNG NHẬP HỆ THỐNG</h2>
              </div>

              <form onSubmit={submitLogin} className="mt-8 space-y-5">
                <label className="form-label">
                  Tên đăng nhập
                  <input
                    value={username}
                    onChange={e => { setUsername(e.target.value); setError('') }}
                    className="form-input"
                    placeholder="Nhập tên đăng nhập"
                    autoComplete="username"
                    required
                  />
                </label>

                <label className="form-label">
                  Mật khẩu
                  <div className="relative">
                    <input
                      value={password}
                      onChange={e => { setPassword(e.target.value); setError('') }}
                      type={showPassword ? 'text' : 'password'}
                      className="form-input pr-11"
                      placeholder="Nhập mật khẩu"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-navy"
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </label>

                {error && <p className="rounded-xl bg-red-50 px-3 py-2.5 text-xs text-red border border-red/20">{error}</p>}
                {note && <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-700">{note}</p>}

                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 text-muted cursor-pointer">
                    <input type="checkbox" className="accent-navy rounded" /> Ghi nhớ đăng nhập
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setView('forgot')
                      setForgotStep('email')
                      setForgotError('')
                    }}
                    className="font-semibold text-red hover:underline"
                  >
                    Quên mật khẩu?
                  </button>
                </div>

                <button type="submit" disabled={loading} className="primary-btn w-full py-3 justify-center">
                  {loading ? 'Đang xác thực...' : 'Đăng nhập'} {!loading && <ArrowRight size={16} />}
                </button>
              </form>
            </div>
          ) : (
            /* --- LUỒNG QUÊN MẬT KHẨU --- */
            <div className="animate-in">
              {forgotStep === 'email' && (
                <div>
                  <button
                    type="button"
                    onClick={resetForgotState}
                    className="mb-6 flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-navy transition"
                  >
                    <ArrowLeft size={15} /> Quay lại đăng nhập
                  </button>
                  <div className="text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red">
                      <Mail size={22} />
                    </div>
                    <p className="eyebrow text-gold">KHÔI PHỤC TÀI KHOẢN</p>
                    <h2 className="mt-1 font-sans text-2xl font-bold text-navy">Quên mật khẩu</h2>
                    <p className="mt-2 text-xs text-muted leading-relaxed">
                      Nhập địa chỉ Gmail đã đăng ký trong hệ thống để nhận mã xác thực OTP đổi mật khẩu.
                    </p>
                  </div>

                  <form onSubmit={handleSendOtp} className="mt-6 space-y-4">
                    <label className="form-label">
                      Gmail / Email đã đăng ký
                      <input
                        type="email"
                        value={email}
                        onChange={e => { setEmail(e.target.value); setForgotError('') }}
                        className="form-input"
                        placeholder="vd: nguyenvana@gmail.com"
                        autoFocus
                        required
                      />
                    </label>

                    {forgotError && (
                      <p className="rounded-xl bg-red-50 px-3 py-2.5 text-xs text-red border border-red/20">
                        {forgotError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="primary-btn w-full py-3 justify-center"
                    >
                      {forgotLoading ? 'Đang gửi mã...' : 'Gửi mã OTP về Gmail'}
                    </button>
                  </form>
                </div>
              )}

              {forgotStep === 'otp' && (
                <div>
                  <button
                    type="button"
                    onClick={() => { setForgotStep('email'); setForgotError('') }}
                    className="mb-6 flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-navy transition"
                  >
                    <ArrowLeft size={15} /> Nhập email khác
                  </button>
                  <div className="text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                      <KeyRound size={22} />
                    </div>
                    <p className="eyebrow text-gold">BƯỚC XÁC THỰC</p>
                    <h2 className="mt-1 font-sans text-2xl font-bold text-navy">Nhập mã OTP</h2>
                    <p className="mt-2 text-xs text-muted leading-relaxed">
                      Mã xác nhận 6 chữ số đã được gửi tới Gmail:<br />
                      <strong className="text-navy font-semibold">{email}</strong>
                    </p>
                  </div>

                  {mailSent === true ? (
                    <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center text-xs text-emerald-800 leading-relaxed">
                      Đã gửi email thành công tới <strong className="text-emerald-900">{email}</strong>. Vui lòng kiểm tra hộp thư đến (hoặc hòm thư rác/Spam)!
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-xs text-amber-900 leading-relaxed">
                      <p className="font-semibold text-amber-950 mb-1">Máy chủ cục bộ chưa kết nối tài khoản SMTP Gmail</p>
                      <p className="text-[11px] text-amber-800 mb-2">
                        Để thư bay vào hộp thư Gmail thật, máy chủ cần cấu hình Mật khẩu ứng dụng (App Password) của Google. Trong lúc này, mã OTP của đồng chí được cấp ngay tại đây:
                      </p>
                      <div className="inline-flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-amber-300 shadow-sm">
                        <span className="text-[11px] text-muted font-medium">Mã OTP:</span>
                        <strong className="font-mono text-base tracking-widest text-red">{previewOtp}</strong>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                    <label className="form-label">
                      Mã OTP (6 chữ số)
                      <input
                        type="text"
                        value={otp}
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 6)
                          setOtp(val)
                          setForgotError('')
                        }}
                        className="form-input text-center text-xl font-mono tracking-widest"
                        placeholder="••••••"
                        autoFocus
                        required
                      />
                    </label>

                    {forgotError && (
                      <p className="rounded-xl bg-red-50 px-3 py-2.5 text-xs text-red border border-red/20">
                        {forgotError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={forgotLoading || otp.length !== 6}
                      className="primary-btn w-full py-3 justify-center"
                    >
                      {forgotLoading ? 'Đang kiểm tra...' : 'Xác nhận mã OTP'}
                    </button>

                    <div className="text-center pt-2">
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={forgotLoading}
                        className="text-xs font-semibold text-muted hover:text-red transition"
                      >
                        Chưa nhận được mã? Gửi lại
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {forgotStep === 'password' && (
                <div>
                  <div className="text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red">
                      <KeyRound size={22} />
                    </div>
                    <p className="eyebrow text-gold">BƯỚC CUỐI CÙNG</p>
                    <h2 className="mt-1 font-sans text-2xl font-bold text-navy">Đổi mật khẩu mới</h2>
                    <p className="mt-2 text-xs text-muted leading-relaxed">
                      Thiết lập mật khẩu mới (tối thiểu 8 ký tự) cho tài khoản gắn với <strong>{email}</strong>.
                    </p>
                  </div>

                  <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
                    <label className="form-label">
                      Mật khẩu mới
                      <div className="relative">
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          value={newPassword}
                          onChange={e => { setNewPassword(e.target.value); setForgotError('') }}
                          className="form-input pr-11"
                          placeholder="Tối thiểu 8 ký tự"
                          autoFocus
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-navy"
                        >
                          {showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                    </label>

                    <label className="form-label">
                      Nhập lại mật khẩu mới
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={e => { setConfirmPassword(e.target.value); setForgotError('') }}
                          className="form-input pr-11"
                          placeholder="Nhập lại mật khẩu mới"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-navy"
                        >
                          {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                    </label>

                    {forgotError && (
                      <p className="rounded-xl bg-red-50 px-3 py-2.5 text-xs text-red border border-red/20">
                        {forgotError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="primary-btn w-full py-3 justify-center"
                    >
                      {forgotLoading ? 'Đang cập nhật...' : 'Xác nhận đổi mật khẩu'}
                    </button>
                  </form>
                </div>
              )}

              {forgotStep === 'success' && (
                <div className="text-center py-4">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-50 text-emerald-700">
                    <CheckCircle2 size={36} />
                  </div>
                  <h2 className="font-sans text-2xl font-bold text-navy">Đổi mật khẩu thành công!</h2>
                  <p className="mt-2 text-xs text-muted leading-relaxed">
                    Mật khẩu mới đã được cập nhật. Đồng chí có thể sử dụng mật khẩu mới này để đăng nhập vào hệ thống ngay bây giờ.
                  </p>

                  <button
                    type="button"
                    onClick={resetForgotState}
                    className="primary-btn w-full mt-6 py-3 justify-center"
                  >
                    Đăng nhập ngay <ArrowRight size={16} />
                  </button>
                </div>
              )}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  )
}

