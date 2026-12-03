import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Eye, EyeOff, KeyRound, LogOut, ShieldAlert } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../auth'

export function FirstLoginModal() {
  const { user, updateUser, logout } = useAuth()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (!user || !user.firstLogin) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (newPassword.length < 8) {
      setError('Mật khẩu mới phải có tối thiểu 8 ký tự.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới không trùng khớp.')
      return
    }

    setLoading(true)
    const result = await api<{ ok: boolean; message?: string }>('/api/auth/change-password', 'POST', {
      newPassword,
    })
    setLoading(false)

    if (result.ok) {
      updateUser({ firstLogin: false })
      window.alert('Đổi mật khẩu thành công! Chào mừng đồng chí đến với hệ thống Đảng ủy.')
    } else {
      setError(result.error ?? 'Không thể đổi mật khẩu. Vui lòng thử lại.')
    }
  }

  return createPortal(
    <div className="modal-backdrop items-center justify-center">
      <div
        className="w-full max-w-[480px] rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-line"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <KeyRound size={24} />
          </div>
          <div>
            <p className="eyebrow text-gold">BẢO MẬT TÀI KHOẢN</p>
            <h3 className="text-xl font-bold text-navy">Đổi mật khẩu lần đầu</h3>
          </div>
        </div>

        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 leading-relaxed flex items-start gap-2.5">
          <ShieldAlert size={18} className="shrink-0 text-amber-700 mt-0.5" />
          <span>
            Đây là lần đầu tiên đồng chí đăng nhập vào hệ thống. Để đảm bảo an toàn và bảo mật thông tin, đồng chí vui lòng thiết lập <strong>mật khẩu mới</strong> trước khi tiếp tục.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="form-label">
            Mật khẩu mới
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={newPassword}
                onChange={e => { setNewPassword(e.target.value); setError('') }}
                placeholder="Tối thiểu 8 ký tự"
                className="form-input pr-10"
                autoFocus
                required
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-navy"
              >
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>

          <label className="form-label">
            Xác nhận mật khẩu mới
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => { setConfirmPassword(e.target.value); setError('') }}
                placeholder="Nhập lại mật khẩu mới"
                className="form-input pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-navy"
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red border border-red/20">
              {error}
            </p>
          )}

          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <button
              type="submit"
              disabled={loading}
              className="primary-btn flex-1 py-2.5 justify-center"
            >
              {loading ? 'Đang cập nhật...' : 'Xác nhận đổi mật khẩu'}
            </button>
            <button
              type="button"
              onClick={logout}
              className="secondary-btn py-2.5 justify-center text-muted hover:text-red"
              title="Đăng xuất khỏi hệ thống"
            >
              <LogOut size={15} /> Đăng xuất
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
