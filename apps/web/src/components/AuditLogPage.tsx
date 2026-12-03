import { useEffect, useState } from 'react'
import { Activity, ChevronLeft, ChevronRight, RefreshCw, ShieldCheck } from 'lucide-react'
import { api } from '../lib/api'
import { Badge, Card, PageIntro } from './ui'

interface AuditLog {
  id: string
  actor_id: string
  actor_name: string
  action: string
  resource_type: string | null
  resource_id: string | null
  ip: string | null
  detail: string | null
  created_at: string
}
interface AuditResponse { logs: AuditLog[]; pagination: { limit: number; offset: number; total: number; hasMore: boolean } }

const ACTION_LABELS: Record<string, string> = {
  login: 'Đăng nhập', login_failed: 'Đăng nhập thất bại', face_register_self: 'Tự đăng ký khuôn mặt',
  face_register_admin: 'Quản trị đăng ký khuôn mặt', face_review: 'Duyệt đăng ký khuôn mặt', attendance_face: 'Điểm danh bằng khuôn mặt',
  attendance_manual: 'Điểm danh thủ công', absence_report: 'Gửi báo vắng', absence_review: 'Duyệt báo vắng',
  meeting_create: 'Tạo cuộc họp', meeting_update: 'Cập nhật cuộc họp', meeting_delete: 'Xóa cuộc họp',
  meeting_start: 'Bắt đầu cuộc họp', meeting_end: 'Kết thúc cuộc họp', user_create: 'Tạo tài khoản',
  user_delete: 'Xóa tài khoản', user_status: 'Thay đổi trạng thái tài khoản', document_upload: 'Tải tài liệu lên',
  document_download: 'Tải tài liệu xuống', document_delete: 'Xóa tài liệu', minutes_export: 'Xuất biên bản',
}

const ACTION_OPTIONS = Object.entries(ACTION_LABELS)

function formatDateTime(value: string) {
  const parsed = new Date(`${value.replace(' ', 'T')}Z`)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('vi-VN')
}

function formatDetail(detail: string | null) {
  if (!detail) return '—'
  try {
    const value = JSON.parse(detail) as Record<string, unknown>
    return Object.entries(value).map(([key, item]) => `${key}: ${String(item)}`).join(' · ') || '—'
  } catch { return detail }
}

export function AuditLogPage() {
  const [data, setData] = useState<AuditResponse | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [action, setAction] = useState('')
  const [actorId, setActorId] = useState('')
  const [resourceType, setResourceType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [offset, setOffset] = useState(0)
  const limit = 50

  const load = async (nextOffset = offset) => {
    setBusy(true)
    setError('')
    const params = new URLSearchParams({ limit: String(limit), offset: String(nextOffset) })
    if (action) params.set('action', action)
    if (actorId.trim()) params.set('actorId', actorId.trim())
    if (resourceType.trim()) params.set('resourceType', resourceType.trim())
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    const result = await api<AuditResponse>(`/api/audit-logs?${params.toString()}`)
    setBusy(false)
    if (result.ok && result.data) {
      setData(result.data)
      setOffset(nextOffset)
    } else {
      setError(result.error ?? 'Không tải được nhật ký hoạt động.')
    }
  }

  useEffect(() => { void load(0) }, [])

  const applyFilters = () => { void load(0) }

  return <div className="animate-in">
    <PageIntro eyebrow="QUẢN TRỊ HỆ THỐNG" title="Nhật ký hoạt động" description="Theo dõi các thao tác quan trọng trong hệ thống. Chỉ quản trị viên được xem." action={<button onClick={() => void load()} disabled={busy} className="secondary-btn"><RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> Làm mới</button>} />

    <Card className="mb-5 p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <label className="form-label">Thao tác<select className="form-input" value={action} onChange={e => setAction(e.target.value)}><option value="">Tất cả thao tác</option>{ACTION_OPTIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="form-label">Mã người thao tác<input className="form-input" value={actorId} onChange={e => setActorId(e.target.value)} placeholder="Ví dụ: u-admin" /></label>
        <label className="form-label">Loại đối tượng<input className="form-input" value={resourceType} onChange={e => setResourceType(e.target.value)} placeholder="user, meeting, document..." /></label>
        <label className="form-label">Từ ngày<input type="date" className="form-input" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label className="form-label">Đến ngày<input type="date" className="form-input" value={to} onChange={e => setTo(e.target.value)} /></label>
      </div>
      {from && to && from > to && <p className="mt-2 text-xs text-red">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p>}
      <div className="mt-4 flex justify-end"><button disabled={busy || Boolean(from && to && from > to)} onClick={applyFilters} className="primary-btn">Lọc nhật ký</button></div>
    </Card>

    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2"><ShieldCheck size={16} className="text-navy" /><h3 className="text-sm font-semibold">Các sự kiện</h3></div>
        <Badge tone="navy">{data?.pagination.total ?? 0} bản ghi</Badge>
      </div>
      {error && <p className="m-4 rounded-xl bg-red-50 p-3 text-xs text-red">{error}</p>}
      {!error && data === null && <p className="px-4 py-8 text-center text-xs text-muted">Đang tải nhật ký...</p>}
      {!error && data && data.logs.length === 0 && <p className="px-4 py-8 text-center text-xs text-muted">Không có sự kiện phù hợp.</p>}
      {data && data.logs.length > 0 && <>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="bg-canvas text-[10px] font-bold uppercase tracking-wider text-muted"><tr><th className="px-4 py-3">Thời gian</th><th className="px-4 py-3">Người thao tác</th><th className="px-4 py-3">Thao tác</th><th className="px-4 py-3">Đối tượng</th><th className="px-4 py-3">Chi tiết</th><th className="px-4 py-3">IP</th></tr></thead>
            <tbody>{data.logs.map(log => <tr key={log.id} className="border-t border-line align-top"><td className="whitespace-nowrap px-4 py-3 text-muted">{formatDateTime(log.created_at)}</td><td className="px-4 py-3 font-medium">{log.actor_name}<span className="mt-1 block text-[10px] font-normal text-muted">{log.actor_id}</span></td><td className="px-4 py-3"><Badge tone={log.action.includes('failed') || log.action.includes('delete') ? 'red' : log.action.includes('face') ? 'gold' : 'navy'}>{ACTION_LABELS[log.action] ?? log.action}</Badge></td><td className="px-4 py-3">{log.resource_type ?? '—'}<span className="mt-1 block break-all text-[10px] text-muted">{log.resource_id ?? ''}</span></td><td className="max-w-[260px] break-words px-4 py-3 text-muted">{formatDetail(log.detail)}</td><td className="whitespace-nowrap px-4 py-3 text-muted">{log.ip ?? '—'}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="divide-y divide-line md:hidden">{data.logs.map(log => <article key={log.id} className="space-y-2 p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold">{log.actor_name}</p><p className="text-[10px] text-muted">{formatDateTime(log.created_at)}</p></div><Badge tone={log.action.includes('failed') || log.action.includes('delete') ? 'red' : 'navy'}>{ACTION_LABELS[log.action] ?? log.action}</Badge></div><p className="text-[11px] text-muted">{log.resource_type ?? '—'}{log.resource_id ? ` · ${log.resource_id}` : ''}</p><p className="break-words text-[11px] text-muted">{formatDetail(log.detail)}</p></article>)}</div>
      </>}
      <div className="flex items-center justify-between border-t border-line px-4 py-3 sm:px-5">
        <span className="text-[11px] text-muted">{data ? `${data.pagination.total === 0 ? 0 : offset + 1}–${Math.min(offset + (data?.logs.length ?? 0), data?.pagination.total ?? 0)} / ${data.pagination.total}` : ' '}</span>
        <div className="flex gap-2"><button className="secondary-btn px-2.5 py-1.5 text-xs" disabled={busy || offset === 0} onClick={() => void load(Math.max(0, offset - limit))}><ChevronLeft size={14} /> Trước</button><button className="secondary-btn px-2.5 py-1.5 text-xs" disabled={busy || !data?.pagination.hasMore} onClick={() => void load(offset + limit)}>Sau <ChevronRight size={14} /></button></div>
      </div>
    </Card>
    <p className="mt-3 flex items-center gap-1.5 text-[10px] text-muted"><Activity size={12} /> Nhật ký được lưu ở backend; không bao gồm mật khẩu, ảnh hoặc vector khuôn mặt.</p>
  </div>
}
