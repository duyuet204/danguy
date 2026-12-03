import { useState } from 'react'
import { createPortal } from 'react-dom'
import { MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import { api } from '../lib/api'
import { Avatar, Badge, Card, PageIntro } from './ui'

interface ManagedUser {
  id: string
  username: string
  name: string
  initials: string
  role: 'admin' | 'chair' | 'member'
  unit: string
  active: number
  phone?: string | null
  email?: string | null
}
const roleLabels = { admin: 'Quản trị viên', chair: 'Chủ trì cuộc họp', member: 'Đảng viên' }

export function UserManagement() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [loaded, setLoaded] = useState(false)
  const load = async () => { const result = await api<{ users: ManagedUser[] }>('/api/users'); if (result.ok && result.data) { setUsers(result.data.users); setLoaded(true) } else setMessage(result.error ?? 'Không tải được tài khoản.') }
  if (!loaded) void load()
  const toggle = async (user: ManagedUser) => { const result = await api<{ active: boolean }>(`/api/users/${user.id}/status`, 'PATCH', { active: !user.active }); if (result.ok) setUsers(current => current.map(item => item.id === user.id ? { ...item, active: result.data?.active ? 1 : 0 } : item)) }
  const remove = async (user: ManagedUser) => { if (!window.confirm(`Xóa tài khoản ${user.username}?`)) return; const result = await api(`/api/users/${user.id}`, 'DELETE'); if (result.ok) { setUsers(current => current.filter(item => item.id !== user.id)); setMessage('Đã xóa tài khoản ' + user.username) } else setMessage(result.error ?? 'Không xóa được.') }
  return (
    <div className="animate-in">
      <PageIntro
        eyebrow="QUẢN TRỊ HỆ THỐNG"
        title="Tài khoản người dùng"
        description="Tạo tài khoản và phân quyền truy cập cho cán bộ, đảng viên."
        action={
          <button onClick={() => setOpen(true)} className="primary-btn">
            <Plus size={17} /> Tạo tài khoản
          </button>
        }
      />
      {message && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-700">{message}</p>}
      <FaceRequestReview onReviewed={() => load()} />
      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[1.5fr_1.2fr_1.3fr_1fr_60px] border-b border-line bg-canvas px-5 py-3 text-[10px] font-bold uppercase tracking-wider text-muted md:grid">
          <span>Tài khoản</span>
          <span>Họ và tên</span>
          <span>Đơn vị</span>
          <span>Vai trò</span>
          <span></span>
        </div>
        {users.map(user => (
          <div
            key={user.id}
            className="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-0 md:grid md:grid-cols-[1.5fr_1.2fr_1.3fr_1fr_60px] md:items-center"
          >
            <div className="flex items-center gap-3">
              <Avatar initials={user.initials} size={36} />
              <div>
                <p className="text-sm font-semibold">{user.username}</p>
                <p className="text-[11px] text-muted">{user.name}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium">{user.name}</p>
              {(user.phone || user.email) && (
                <p className="text-[11px] text-muted truncate">
                  {[user.phone, user.email].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            <p className="text-xs text-muted">{user.unit}</p>
            <p>
              <Badge tone={user.role === 'admin' ? 'red' : user.role === 'chair' ? 'gold' : 'navy'}>
                {roleLabels[user.role]}
              </Badge>
            </p>
            <div className="flex justify-end">
              <button
                onClick={() => remove(user)}
                title="Xóa tài khoản"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-red/70 hover:bg-red-50 hover:text-red transition"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </Card>
      {open && <CreateAccount onClose={() => setOpen(false)} onCreated={user => { setUsers(current => [user, ...current]); setOpen(false) }} />}
    </div>
  )
}

function CreateAccount({ onClose, onCreated }: { onClose: () => void; onCreated: (user: ManagedUser) => void }) {
  const [form, setForm] = useState({
    username: '',
    password: '',
    name: '',
    role: 'member' as ManagedUser['role'],
    unit: '',
    phone: '',
    email: '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const update = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))
  const submit = async () => {
    setSaving(true)
    setError('')
    const result = await api<{ user: ManagedUser }>('/api/users', 'POST', form)
    setSaving(false)
    if (!result.ok || !result.data) {
      setError(result.error ?? 'Không tạo được tài khoản.')
      return
    }
    onCreated(result.data.user)
  }
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="my-auto w-full max-w-[560px] rounded-2xl bg-white p-6 shadow-float animate-in" onClick={e => e.stopPropagation()}>
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="eyebrow">TÀI KHOẢN MỚI</p>
            <h3 className="mt-1 text-xl font-semibold">Tạo tài khoản</h3>
          </div>
          <button onClick={onClose} className="icon-btn"><MoreHorizontal size={18} /></button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tên đăng nhập" value={form.username} onChange={v => update('username', v)} placeholder="vd: nguyenvana" />
          <Field label="Mật khẩu tạm thời" value={form.password} onChange={v => update('password', v)} type="password" placeholder="Tối thiểu 8 ký tự" />
          <Field label="Họ và tên" value={form.name} onChange={v => update('name', v)} placeholder="Nguyễn Văn A" />
          <Field label="Đơn vị / Chi bộ" value={form.unit} onChange={v => update('unit', v)} placeholder="Chi bộ Văn phòng" />
          <Field label="Số điện thoại" value={form.phone} onChange={v => update('phone', v)} placeholder="vd: 0912 345 678" />
          <Field label="Gmail / Email" value={form.email} onChange={v => update('email', v)} type="email" placeholder="vd: nguyenvana@gmail.com" />
          <label className="form-label sm:col-span-2">
            Vai trò
            <select value={form.role} onChange={e => update('role', e.target.value)} className="form-input">
              <option value="member">Đảng viên</option>
              <option value="chair">Chủ trì cuộc họp</option>
              <option value="admin">Quản trị viên</option>
            </select>
          </label>
        </div>
        {error && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2.5 text-xs text-red">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} className="secondary-btn">Hủy</button>
          <button onClick={submit} disabled={saving} className="primary-btn">{saving ? 'Đang tạo...' : 'Tạo tài khoản'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
function Field({ label, value, onChange, placeholder, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; type?: string }) { return <label className="form-label">{label}<input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="form-input" /></label> }

interface FaceRequest {
  id: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
  user: { id: string; name: string; initials: string; role: string; unit: string }
}

function FaceRequestReview({ onReviewed }: { onReviewed: () => void }) {
  const [requests, setRequests] = useState<FaceRequest[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const load = async () => { const result = await api<{ requests: FaceRequest[] }>('/api/face-requests'); if (result.ok && result.data) setRequests(result.data.requests) }
  if (requests === null) void load()
  const review = async (id: string, approve: boolean) => {
    setBusy(id + (approve ? '-ok' : '-no'))
    const result = await api<{ status: string }>(`/api/face-requests/${id}`, 'PATCH', { approve })
    setBusy(null)
    if (result.ok) { setRequests(current => (current ?? []).map(item => item.id === id ? { ...item, status: result.data?.status as FaceRequest['status'] } : item)); onReviewed() }
  }
  if (!requests) return null
  const pendingRequests = requests.filter(r => r.status === 'pending')
  if (pendingRequests.length === 0) return <Card className="mb-6 p-5"><p className="text-xs text-muted">Không có yêu cầu đăng ký khuôn mặt nào đang chờ duyệt. Khi đảng viên tự quét khuôn mặt trong Hồ sơ của họ, yêu cầu sẽ xuất hiện ở đây để đồng chí duyệt.</p></Card>
  return <Card className="mb-6 overflow-hidden"><div className="flex items-center justify-between border-b border-line px-5 py-4"><div><h3 className="text-sm font-semibold">Yêu cầu đăng ký khuôn mặt</h3><p className="mt-1 text-[11px] text-muted">Đảng viên tự quét khuôn mặt và chờ quản trị duyệt</p></div><Badge tone="gold">{pendingRequests.length} chờ duyệt</Badge></div>{pendingRequests.map(request => <div key={request.id} className="flex items-center gap-3 border-b border-line px-5 py-3.5 last:border-0"><Avatar initials={request.user.initials} size={34} /><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{request.user.name}</p><p className="text-[11px] text-muted">{request.user.unit} · {roleLabels[request.user.role as keyof typeof roleLabels] ?? request.user.role}</p></div><div className="flex gap-2"><button onClick={() => review(request.id, false)} disabled={busy !== null} className={`secondary-btn text-red ${busy === request.id + '-no' ? 'opacity-50' : ''}`}>{busy === request.id + '-no' ? 'Đang xử lý...' : 'Từ chối'}</button><button onClick={() => review(request.id, true)} disabled={busy !== null} className={`primary-btn ${busy === request.id + '-ok' ? 'opacity-50' : ''}`}>{busy === request.id + '-ok' ? 'Đang xử lý...' : 'Duyệt'}</button></div></div>)}</Card>
}
