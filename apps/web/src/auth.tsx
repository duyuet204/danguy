import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Role } from './types'
import { api, setToken, getToken, onUnauthorized } from './lib/api'

export interface AuthUser {
  id: string
  name: string
  initials: string
  role: Role
  roleLabel: string
  unit: string
  firstLogin?: boolean
  avatarUrl?: string | null
}

export const demoUsers: Array<AuthUser & { username: string; password: string }> = [
  { id: 'u-admin', name: 'Lê Thị Minh', initials: 'LM', role: 'admin', roleLabel: 'Quản trị viên', unit: 'Đảng ủy cơ quan', username: 'admin', password: 'admin123', firstLogin: false },
  { id: 'u-chair', name: 'Nguyễn Văn An', initials: 'NA', role: 'chair', roleLabel: 'Chủ trì cuộc họp', unit: 'Chi bộ Văn phòng', username: 'chair', password: 'chair123', firstLogin: false },
  { id: 'u-member', name: 'Trần Thị Bích', initials: 'TB', role: 'member', roleLabel: 'Đảng viên', unit: 'Chi bộ Văn phòng', username: 'member', password: 'member123', firstLogin: false },
]

export type LoginResult = { ok: boolean; error?: string; demo?: boolean; firstLogin?: boolean }

interface AuthContextValue {
  user: AuthUser | null
  usingApi: boolean
  login: (username: string, password: string) => Promise<LoginResult>
  logout: () => void
  updateUser: (partial: Partial<AuthUser>) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

const ROLE_LABELS: Record<Role, string> = { admin: 'Quản trị viên', chair: 'Chủ trì cuộc họp', member: 'Đảng viên' }

function toAuthUser(source: { id: string; name: string; initials: string; role: Role; unit: string; firstLogin?: boolean; avatarUrl?: string | null }): AuthUser {
  return { id: source.id, name: source.name, initials: source.initials, role: source.role, roleLabel: ROLE_LABELS[source.role], unit: source.unit, firstLogin: source.firstLogin, avatarUrl: source.avatarUrl ?? null }
}

async function restoreSession(): Promise<AuthUser | null> {
  if (!getToken()) return null
  const result = await api<{ user: { id: string; name: string; initials: string; role: Role; unit: string; firstLogin?: boolean; avatarUrl?: string | null } }>('/api/auth/me')
  if (result.ok && result.data) return toAuthUser(result.data.user)
  setToken(null)
  return null
}

function demoLogin(username: string, password: string): LoginResult {
  const found = demoUsers.find(item => item.username === username.trim().toLowerCase() && item.password === password)
  if (!found) return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' }
  const nextUser: AuthUser = { id: found.id, name: found.name, initials: found.initials, role: found.role, roleLabel: found.roleLabel, unit: found.unit, firstLogin: false }
  localStorage.setItem('danguy-user', JSON.stringify(nextUser))
  return { ok: true, demo: true }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try { return JSON.parse(localStorage.getItem('danguy-user') ?? 'null') as AuthUser | null } catch { return null }
  })
  const [usingApi, setUsingApi] = useState(false)

  // Khi API trả 401 (token hết hạn, hoặc đang ở phiên demo không hợp lệ) —
  // tự động xóa session và đưa về trang đăng nhập, tránh các page kẹt "Đang tải".
  useEffect(() => {
    const handler = () => {
      setUser(null)
      setUsingApi(false)
      setToken(null)
      localStorage.removeItem('danguy-user')
      window.location.reload()
    }
    onUnauthorized(handler)
    return () => { onUnauthorized(() => { /* no-op */ }) }
  }, [])

  useEffect(() => {
    if (user) return
    restoreSession().then(restored => { if (restored) { setUser(restored); setUsingApi(true) } })
  }, [user])

  const value = useMemo(() => ({
    user,
    usingApi,
    updateUser: (partial: Partial<AuthUser>) => {
      setUser(prev => {
        if (!prev) return null
        const updated = { ...prev, ...partial }
        localStorage.setItem('danguy-user', JSON.stringify(updated))
        return updated
      })
    },
    login: async (username: string, password: string) => {
      const result = await api<{ token: string; user: { id: string; name: string; initials: string; role: Role; unit: string; firstLogin?: boolean; avatarUrl?: string | null } }>(
        '/api/auth/login', 'POST', { username: username.trim().toLowerCase(), password },
      )
      if (result.ok && result.data) {
        const nextUser = toAuthUser(result.data.user)
        setToken(result.data.token)
        localStorage.setItem('danguy-user', JSON.stringify(nextUser))
        setUser(nextUser)
        setUsingApi(true)
        return { ok: true, firstLogin: nextUser.firstLogin }
      }
      if (result.offline) {
        const fallback = demoLogin(username, password)
        if (fallback.ok) {
          setUser(JSON.parse(localStorage.getItem('danguy-user') ?? 'null'))
          setUsingApi(false)
          return { ...fallback, error: result.error }
        }
        return { ok: false, error: 'API không chạy và tài khoản demo không khớp.' }
      }
      return { ok: false, error: result.error }
    },
    logout: () => { setUser(null); setUsingApi(false); setToken(null); localStorage.removeItem('danguy-user') },
  }), [user, usingApi])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

export const permissions: Record<Role, string[]> = {
  admin: ['dashboard', 'meetings', 'members', 'minutes', 'settings', 'face-management', 'meeting-create', 'user-management', 'attendance-history', 'documents', 'documents-upload', 'documents-delete', 'absence-review', 'audit-log'],
  chair: ['dashboard', 'meetings', 'members', 'minutes', 'settings', 'recording', 'meeting-create', 'meeting-plans', 'meeting-invite', 'absence-review', 'profile', 'attendance-history', 'documents', 'documents-upload'],
  member: ['dashboard', 'meetings', 'minutes', 'profile', 'self-face', 'my-attendance', 'absence-report', 'documents'],
}

export function can(role: Role | undefined, permission: string) {
  return Boolean(role && permissions[role].includes(permission))
}
