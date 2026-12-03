import { useEffect, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { Avatar, Badge, Card, PageIntro } from './ui'
import { api } from '../lib/api'
import type { AbsenceReport } from '../types'

// Server returns created_at like "2026-11-17 01:26:22" (UTC) — show as local time
function formatSubmitted(value: string) {
  if (!value) return ''
  const d = new Date(value.replace(' ', 'T') + 'Z')
  if (Number.isNaN(d.getTime())) return value
  return `${d.toLocaleDateString('vi-VN')} · ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
}

// Compact card used inside /attendance
export function AbsenceReports({ meetingId, onChanged }: { meetingId?: string; onChanged?: () => void }) {
  const [reports, setReports] = useState<AbsenceReport[] | null>(null)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)

  const load = () => {
    const url = meetingId ? `/api/absences/reports?meetingId=${meetingId}` : '/api/absences/reports'
    api<{ reports: AbsenceReport[] }>(url).then(result => {
      if (result.ok && result.data) setReports(result.data.reports)
      else setError(result.offline ? 'Không kết nối được server.' : result.error ?? 'Không tải được kê khai.')
    })
  }
  useEffect(load, [meetingId])

  const updateStatus = async (id: string, status: AbsenceReport['status']) => {
    const result = await api(`/api/absences/reports/${id}`, 'PATCH', { status })
    if (result.ok) {
      setReports(current => current?.map(report => (report.id === id ? { ...report, status } : report)) ?? null)
      onChanged?.()
    }
  }

  const pendingCount = reports?.filter(r => r.status === 'pending').length ?? 0

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-navy">Lý do vắng mặt</h3>
          <p className="mt-0.5 text-[10px] text-muted">Kê khai vắng mặt của đảng viên trong cuộc họp</p>
        </div>
        <Badge tone={pendingCount > 0 ? 'red' : 'emerald'}>
          {pendingCount} chờ duyệt
        </Badge>
      </div>
      {error && <p className="px-4 py-3 text-xs text-red">{error}</p>}
      {reports === null && !error && <p className="px-4 py-6 text-center text-xs text-muted">Đang tải kê khai vắng mặt...</p>}
      {reports !== null && reports.length === 0 && (
        <p className="px-4 py-6 text-center text-xs text-muted">Chưa có đồng chí nào kê khai vắng mặt.</p>
      )}
      {reports?.map(report => (
        <div key={report.id} className="border-b border-line px-4 py-3 last:border-0 transition hover:bg-canvas/40">
          <button className="flex w-full items-center gap-3 text-left" onClick={() => setExpanded(expanded === report.id ? null : report.id)}>
            <Avatar initials={report.initials} size={30} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-navy">{report.name}</p>
              <p className="text-[10px] text-muted">{report.unit || 'Đảng viên'} · {formatSubmitted(report.submittedAt)}</p>
            </div>
            <Badge tone={report.status === 'pending' ? 'gold' : report.status === 'approved' ? 'emerald' : 'red'}>
              {report.status === 'pending' ? 'Chờ duyệt' : report.status === 'approved' ? 'Có phép' : 'Từ chối'}
            </Badge>
            <ChevronRight size={15} className={`shrink-0 text-muted transition ${expanded === report.id ? 'rotate-90' : ''}`} />
          </button>
          {expanded === report.id && (
            <div className="mt-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 animate-in">
              <p className="text-[11px] font-semibold text-amber-950">Lý do xin vắng:</p>
              <p className="mt-1 text-xs leading-5 text-amber-900 whitespace-pre-wrap font-medium">"{report.reason}"</p>
              {report.status === 'pending' ? (
                <div className="mt-3 flex justify-end gap-2 border-t border-amber-200/60 pt-2">
                  <button onClick={() => updateStatus(report.id, 'rejected')} className="rounded-lg border border-red/40 bg-white px-2.5 py-1 text-xs font-semibold text-red hover:bg-red-50">
                    Từ chối
                  </button>
                  <button onClick={() => updateStatus(report.id, 'approved')} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                    Xác nhận lý do (Duyệt)
                  </button>
                </div>
              ) : (
                <div className="mt-2.5 flex items-center justify-between border-t border-amber-200/60 pt-2 text-[11px]">
                  <span className="text-muted">
                    Trạng thái: <strong className="text-navy">{report.status === 'approved' ? 'Đã duyệt có phép' : 'Đã từ chối'}</strong>
                  </span>
                  <button
                    onClick={() => updateStatus(report.id, report.status === 'approved' ? 'rejected' : 'approved')}
                    className="text-xs text-red hover:underline"
                  >
                    Đổi thành {report.status === 'approved' ? 'Từ chối' : 'Có phép'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </Card>
  )
}

// Full page view for Admin & Chair
export function AbsenceReportsPage() {
  const [reports, setReports] = useState<AbsenceReport[] | null>(null)
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all')
  const [search, setSearch] = useState('')

  const load = () => {
    api<{ reports: AbsenceReport[] }>('/api/absences/reports').then(result => {
      if (result.ok && result.data) setReports(result.data.reports)
    })
  }
  useEffect(load, [])

  const updateStatus = async (id: string, status: AbsenceReport['status']) => {
    const result = await api(`/api/absences/reports/${id}`, 'PATCH', { status })
    if (result.ok) {
      setReports(current => current?.map(report => (report.id === id ? { ...report, status } : report)) ?? null)
    }
  }

  const shown = (reports ?? []).filter(r => {
    const matchFilter = filter === 'all' ? true : r.status === filter
    const matchSearch = r.name.toLowerCase().includes(search.toLowerCase()) ||
                        (r.meetingTitle ?? '').toLowerCase().includes(search.toLowerCase()) ||
                        r.reason.toLowerCase().includes(search.toLowerCase())
    return matchFilter && matchSearch
  })

  return (
    <div className="animate-in">
      <PageIntro
        eyebrow="QUẢN LÝ SINH HOẠT"
        title="Đơn xin vắng mặt"
        description="Xem lý do, kiểm tra và phê duyệt kê khai vắng mặt của đảng viên trong các cuộc họp."
      />

      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row">
        <div className="flex flex-wrap gap-2">
          {[
            ['all', 'Tất cả'],
            ['pending', 'Chờ duyệt'],
            ['approved', 'Đã duyệt (Có phép)'],
            ['rejected', 'Từ chối'],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key as typeof filter)}
              className={`filter-btn ${filter === key ? 'active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 sm:w-[280px]">
          <Search size={15} className="text-muted" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Tìm theo tên, cuộc họp, lý do..."
            className="w-full bg-transparent text-xs outline-none"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-line bg-canvas px-5 py-3 text-[10px] font-bold uppercase tracking-wider text-muted hidden md:grid md:grid-cols-[1.5fr_1.5fr_2fr_120px_130px]">
          <span>Đảng viên</span>
          <span>Cuộc họp</span>
          <span>Lý do vắng mặt</span>
          <span>Trạng thái</span>
          <span className="text-right">Thao tác</span>
        </div>

        {shown.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">
            {reports === null ? 'Đang tải danh sách...' : 'Không có kê khai vắng mặt nào phù hợp.'}
          </div>
        ) : (
          <div className="divide-y divide-line">
            {shown.map(report => (
              <div key={report.id} className="p-4 transition hover:bg-canvas/50 md:grid md:grid-cols-[1.5fr_1.5fr_2fr_120px_130px] md:items-center md:gap-3">
                <div className="flex items-center gap-3">
                  <Avatar initials={report.initials} size={36} />
                  <div>
                    <p className="text-sm font-semibold text-navy">{report.name}</p>
                    <p className="text-[11px] text-muted">{report.unit || 'Đảng viên'}</p>
                  </div>
                </div>

                <div className="mt-2 md:mt-0">
                  <p className="text-xs font-semibold text-ink line-clamp-1">{report.meetingTitle || 'Cuộc họp chi bộ'}</p>
                  <p className="text-[10px] text-muted">{formatSubmitted(report.submittedAt)}</p>
                </div>

                <div className="mt-2 md:mt-0">
                  <div className="rounded-lg bg-amber-50/70 border border-amber-200/70 p-2.5">
                    <p className="text-xs text-amber-900 leading-5 italic">
                      "{report.reason}"
                    </p>
                  </div>
                </div>

                <div className="mt-2 md:mt-0">
                  <Badge tone={report.status === 'pending' ? 'gold' : report.status === 'approved' ? 'emerald' : 'red'}>
                    {report.status === 'pending' ? 'Chờ duyệt' : report.status === 'approved' ? 'Vắng có phép' : 'Từ chối'}
                  </Badge>
                </div>

                <div className="mt-2 flex items-center justify-end gap-1.5 md:mt-0">
                  {report.status === 'pending' ? (
                    <>
                      <button
                        onClick={() => updateStatus(report.id, 'approved')}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                      >
                        Duyệt
                      </button>
                      <button
                        onClick={() => updateStatus(report.id, 'rejected')}
                        className="rounded-lg border border-red/40 px-2.5 py-1 text-xs font-semibold text-red hover:bg-red-50 transition"
                      >
                        Từ chối
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => updateStatus(report.id, report.status === 'approved' ? 'rejected' : 'approved')}
                      className="text-xs text-muted hover:text-navy underline"
                    >
                      Đổi trạng thái
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
