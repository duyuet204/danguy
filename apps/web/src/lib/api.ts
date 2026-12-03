// Base URL API: mặc định cùng nguồn (relative). Dev thì Vite proxy /api ->
// localhost:4000; production build được serve cùng host với API. Override bằng
// VITE_API_URL nếu web và API ở 2 host khác nhau.
const API_URL: string = import.meta.env.VITE_API_URL ?? ''
const TOKEN_KEY = 'danguy-token'

export { API_URL }
export const isApiConfigured = () => Boolean(API_URL && API_URL !== 'http://localhost:4000' || true)

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

// Handler đăng ký khi API trả 401 (token hết hạn / phiên demo không hợp lệ) —
// auth.tsx đăng ký để tự động đưa về trang đăng nhập thay vì kẹt "Đang tải".
type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null
export function onUnauthorized(handler: UnauthorizedHandler) {
  unauthorizedHandler = handler
}

export interface ApiResult<T> {
  ok: boolean
  data?: T
  error?: string
  offline?: boolean
  unauthorized?: boolean
}

export async function api<T>(path: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET', body?: unknown, formData?: FormData): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined && !formData) headers['Content-Type'] = 'application/json'
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
    })
    if (res.status === 204) return { ok: true }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (res.status === 401 && !path.endsWith('/auth/login')) unauthorizedHandler?.()
      return { ok: false, error: String(data.message ?? `Lỗi HTTP ${res.status}`), unauthorized: res.status === 401 }
    }
    return { ok: true, data }
  } catch {
    return { ok: false, offline: true, error: `Không kết nối được API tại ${API_URL}. Chạy backend: npm run dev:api` }
  }
}

export interface DownloadResult { ok: boolean; error?: string; offline?: boolean }

/**
 * Tải một file (blob) từ API (dùng cho export .docx/.pdf, download tài liệu).
 * Lấy Authorization, nhận blob, trigger tải xuống trên trình duyệt.
 */
export async function downloadFile(path: string, filename: string): Promise<DownloadResult> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, { headers })
  } catch {
    return { ok: false, offline: true, error: `Không kết nối được API tại ${API_URL}. Chạy backend: npm run dev:api` }
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    return { ok: false, error: String(data.message ?? `Lỗi HTTP ${res.status}`) }
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return { ok: true }
}
