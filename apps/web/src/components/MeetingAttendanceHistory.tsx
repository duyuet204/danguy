import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  MapPin,
  ScanFace,
  X,
  FileText,
} from 'lucide-react'
import { api } from '../lib/api'
import { Avatar, Badge, Card, PageIntro, formatMeetingDate } from './ui'
import type { Meeting, MeetingStatus, MeetingWindow, AbsenceReport } from '../types'

interface AttendanceEntry {
  userId: string
  name: string
  initials: string
  method: string
  confidence: number | null
  distanceMeters?: number | null
  time: string
  role: string
}

const roleLabels: Record<string, string> = { admin: 'Quản trị viên', chair: 'Chủ trì', member: 'Đảng viên' }

function fmtTime(value: string) {
  const d = new Date(value.replace(' ', 'T') + 'Z')
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

function windowLabel(win: MeetingWindow) {
  if (!win) return null
  const status = win.status
  return status === 'open' ? 'Đang mở' : status === 'not-open' ? `Mở lúc ${fmtTime(win.opensAt)}` : `Đóng lúc ${fmtTime(win.closesAt)}`
}

export function MeetingAttendanceHistory() {
  const [meetings, setMeetings] = useState<Meeting[] | null>(null)
  const [filter, setFilter] = useState<'all' | MeetingStatus>('all')
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [attendance, setAttendance] = useState<AttendanceEntry[] | null>(null)
  const [absences, setAbsences] = useState<AbsenceReport[]>([])
  const [members, setMembers] = useState<{ id: string; name: string; initials: string; role: string }[] | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const load = () => {
    api<{ meetings: Meeting[] }>('/api/meetings').then(result => {
      if (result.ok && result.data) setMeetings(result.data.meetings)
      else if (result.offline) setError('Không kết nối được server. Kiểm tra backend (npm run dev).')
      else setError(result.error ?? 'Không tải được danh sách cuộc họp.')
    })
  }
  useEffect(load, [])

  const loadDetail = (meeting: Meeting) => {
    setLoadingDetail(true)
    setSelectedId(meeting.id)
    setAttendance(null)
    setMembers(null)
    setAbsences([])
    Promise.all([
      api<{ attendance: AttendanceEntry[]; absences?: AbsenceReport[] }>(`/api/meetings/${meeting.id}/attendance`).then(r => {
        if (r.ok && r.data) {
          setAttendance(r.data.attendance)
          setAbsences(r.data.absences ?? [])
        }
      }),
      api<{ members: { id: string; name: string; initials: string; role: string }[] }>('/api/members').then(r => { if (r.ok && r.data) setMembers(r.data.members) }),
    ]).finally(() => setLoadingDetail(false))
  }

  const updateAbsenceStatus = async (id: string, status: AbsenceReport['status']) => {
    const result = await api(`/api/absences/reports/${id}`, 'PATCH', { status })
    if (result.ok) {
      setAbsences(current => current.map(item => item.id === id ? { ...item, status } : item))
    }
  }

  const toggleStatus = async (meeting: Meeting, next: 'live' | 'completed') => {
    const endpoint = next === 'live' ? 'start-attendance' : 'end-attendance'
    const result = await api(`/api/meetings/${meeting.id}/${endpoint}`, 'POST')
    if (result.ok) load()
  }

  const selected = (meetings ?? []).find(m => m.id === selectedId) ?? null
  const attendedIds = new Set((attendance ?? []).map(a => a.userId))
  const absentMembers = (members ?? []).filter(m => !attendedIds.has(m.id))

  const shown = (meetings ?? []).filter(m => (filter === 'all' ? true : m.status === filter))

  return (
    <div className="animate-in">
      {selected ? (
        <>
          <PageIntro
            eyebrow="QUẢN LÝ ĐIỂM DANH"
            title="Chi tiết điểm danh"
            description={`Theo dõi danh sách điểm danh và đảng viên vắng mặt cho cuộc họp: ${selected.title}`}
            action={
              <button onClick={() => setSelectedId(null)} className="secondary-btn">
                <ArrowLeft size={16} /> Danh sách cuộc họp
              </button>
            }
          />
          {error && <Card className="mb-5 p-4 text-xs text-red">{error}</Card>}
          <MeetingDetail
            meeting={selected}
            attendance={attendance}
            absences={absences}
            members={members}
            absentMembers={absentMembers}
            loadingDetail={loadingDetail}
            onBack={() => setSelectedId(null)}
            onToggle={next => void toggleStatus(selected, next)}
            onUpdateAbsence={updateAbsenceStatus}
          />
        </>
      ) : (
        <>
          <PageIntro
            eyebrow="QUẢN LÝ ĐIỂM DANH"
            title="Lịch sử điểm danh"
            description="Xem điểm danh từng cuộc họp. Khung giờ điểm danh mở 15 phút trước và đóng 15 phút sau khi họp bắt đầu."
          />

          <div className="mb-5 flex flex-wrap gap-2">
            {[
              ['all', 'Tất cả'],
              ['upcoming', 'Sắp tới'],
              ['live', 'Đang diễn ra'],
              ['completed', 'Đã kết thúc'],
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

          {error && <Card className="mb-5 p-4 text-xs text-red">{error}</Card>}

          <div className="space-y-3">
            {shown.map(m => (
              <Card
                key={m.id}
                className="p-5 cursor-pointer transition hover:shadow-float"
                onClick={() => loadDetail(m)}
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-navy">{m.title}</h3>
                      <MeetingStatusBadge status={m.status} />
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-xs text-muted">{m.agenda || 'Chưa có ghi chú nội dung'}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted">
                      <span className="font-semibold text-navy flex items-center">
                        <Calendar size={13} className="mr-1.5 text-red shrink-0" />
                        {formatMeetingDate(m.date)}
                      </span>
                      <span className="flex items-center">
                        <Clock3 size={13} className="mr-1 text-muted shrink-0" />
                        {m.time}
                      </span>
                      <span className="flex items-center">
                        <MapPin size={13} className="mr-1 text-muted shrink-0" />
                        {m.location}
                      </span>
                      <span>
                        Chủ trì: <strong className="font-medium text-navy">{m.chair}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 md:justify-end border-t border-line/60 md:border-0">
                    <div className="mr-2 text-right hidden sm:block">
                      <p className="text-xs font-semibold">{m.presentCount}/{m.attendeeCount}</p>
                      <p className="text-[10px] text-muted">{m.window ? windowLabel(m.window) : 'đã điểm danh'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation()
                        loadDetail(m)
                      }}
                      className="secondary-btn text-xs py-1.5 px-3"
                    >
                      Chi tiết điểm danh <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              </Card>
            ))}

            {meetings !== null && shown.length === 0 && (
              <Card className="p-8 text-center text-xs text-muted">Không có cuộc họp nào trong mục này.</Card>
            )}

            {meetings === null && !error && (
              <Card className="p-8 text-center text-xs text-muted">Đang tải danh sách cuộc họp...</Card>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function MeetingStatusBadge({ status }: { status: Meeting['status'] }) {
  return status === 'live' ? (
    <Badge tone="red" className="border-2 border-red/40 bg-red-100 px-3 py-1.5 font-bold shadow-sm shadow-red/20 animate-pulse"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-red" />Đang diễn ra</Badge>
  ) : status === 'upcoming' ? (
    <Badge tone="gold" className="border-2 border-gold/50 bg-gold/20 px-3 py-1.5 font-bold shadow-sm shadow-gold/20"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-gold" />Sắp diễn ra</Badge>
  ) : (
    <Badge tone="emerald">Đã kết thúc</Badge>
  )
}

function isPastAttendanceWindow(meeting: Meeting): boolean {
  if (meeting.status === 'completed') return true
  if (meeting.window?.status === 'closed') return true
  if (meeting.window?.status === 'open' || meeting.window?.status === 'not-open') return false

  try {
    let day = 1, month = 1, year = 2026
    const dateText = meeting.date || ''
    if (dateText.includes('/')) {
      const parts = dateText.split('/').map(Number)
      day = parts[0] || 1
      month = parts[1] || 1
      year = parts[2] || 2026
    } else if (dateText.includes('-')) {
      const parts = dateText.split('-').map(Number)
      year = parts[0] || 2026
      month = parts[1] || 1
      day = parts[2] || 1
    }
    const [h, m] = (meeting.time || '00:00').split(':').map(Number)
    const startMs = new Date(year, month - 1, day, h || 0, m || 0).getTime()
    return Date.now() > startMs + 15 * 60_000
  } catch {
    return false
  }
}

function MeetingDetail({
  meeting,
  attendance,
  absences,
  members,
  absentMembers,
  loadingDetail,
  onBack,
  onToggle,
  onUpdateAbsence,
}: {
  meeting: Meeting
  attendance: AttendanceEntry[] | null
  absences: AbsenceReport[]
  members: { id: string; name: string; initials: string; role: string }[] | null
  absentMembers: { id: string; name: string; initials: string; role: string }[]
  loadingDetail: boolean
  onBack: () => void
  onToggle: (next: 'live' | 'completed') => void
  onUpdateAbsence: (id: string, status: AbsenceReport['status']) => void
}) {
  const win = meeting.window
  const isLive = meeting.status === 'live'
  const canStart = !isLive && meeting.status !== 'completed' && win?.status === 'not-open'
  const isClosed = isPastAttendanceWindow(meeting)

  return (
    <div className="space-y-6">
      {/* Header card identical in size and style to MeetingCard */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-navy">{meeting.title}</h3>
              <MeetingStatusBadge status={meeting.status} />
            </div>
            <p className="mt-1.5 line-clamp-1 text-xs text-muted">{meeting.agenda || 'Chưa có ghi chú nội dung'}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted">
              <span className="font-semibold text-navy flex items-center">
                <Calendar size={13} className="mr-1.5 text-red shrink-0" />
                {formatMeetingDate(meeting.date)}
              </span>
              <span className="flex items-center">
                <Clock3 size={13} className="mr-1 text-muted shrink-0" />
                {meeting.time}
              </span>
              <span className="flex items-center">
                <MapPin size={13} className="mr-1 text-muted shrink-0" />
                {meeting.location}
              </span>
              <span>
                Chủ trì: <strong className="font-medium text-navy">{meeting.chair}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <div className="mr-2 text-right hidden sm:block">
              <p className="text-xs font-semibold">{meeting.presentCount}/{meeting.attendeeCount}</p>
              <p className="text-[10px] text-muted">{meeting.window ? windowLabel(meeting.window) : 'đã điểm danh'}</p>
            </div>
            {meeting.status === 'upcoming' && canStart && (
              <button onClick={() => onToggle('live')} className="primary-btn text-xs py-1.5 px-3">
                <CheckCircle2 size={14} /> Mở điểm danh
              </button>
            )}
            {isLive && (
              <button onClick={() => onToggle('completed')} className="secondary-btn text-xs py-1.5 px-3 text-red">
                <X size={14} /> Kết thúc điểm danh
              </button>
            )}
          </div>
        </div>

        {win && (
          <div className="mt-4 pt-3 border-t border-line/80 flex items-center gap-2 text-[11px] text-muted">
            <Clock3 size={13} />
            <span>Khung giờ điểm danh: mở 15 phút trước {meeting.time}, đóng 15 phút sau.</span>
            <Badge tone={win.status === 'open' ? 'emerald' : win.status === 'not-open' ? 'gold' : 'red'}>
              {win.status === 'open' ? 'Đang mở' : win.status === 'not-open' ? `Mở lúc ${fmtTime(win.opensAt)}` : `Đóng lúc ${fmtTime(win.closesAt)}`}
            </Badge>
          </div>
        )}
      </Card>

      {/* Two columns for attendance & absent members */}
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {/* List of attended members */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-navy">Đã điểm danh</h3>
                <p className="text-[11px] text-muted mt-0.5">Danh sách các đồng chí đã có mặt</p>
              </div>
              <Badge tone="emerald">{(attendance ?? []).length} / {meeting.attendeeCount}</Badge>
            </div>

            <div className="px-5 py-3">
              {loadingDetail && <p className="py-6 text-center text-xs text-muted">Đang tải dữ liệu điểm danh...</p>}
              {!loadingDetail && (attendance ?? []).length === 0 && (
                <p className="rounded-xl border border-dashed border-line p-6 text-center text-xs text-muted my-2">
                  Chưa có đảng viên nào điểm danh trong cuộc họp này.
                </p>
              )}
              {(attendance ?? []).map((entry, i) => (
                <div key={i} className="flex items-center gap-3 border-b border-line py-3 last:border-0">
                  <Avatar initials={entry.initials} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-navy">{entry.name}</p>
                    <p className="truncate text-[11px] text-muted">
                      {roleLabels[entry.role] ?? entry.role} · Điểm danh lúc {fmtTime(entry.time)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {entry.distanceMeters !== null && entry.distanceMeters !== undefined && (
                      <Badge tone="emerald" title={`Khoảng cách GPS: ${entry.distanceMeters}m`}>
                        <MapPin size={10} className="mr-0.5 inline" />{entry.distanceMeters}m
                      </Badge>
                    )}
                    {entry.method === 'face' ? (
                      <Badge tone="navy">
                        <ScanFace size={11} className="mr-1 inline" />
                        {entry.confidence !== null ? `${Math.round(entry.confidence * 100)}%` : 'Khuôn mặt'}
                      </Badge>
                    ) : (
                      <Badge tone="gold">Thủ công</Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* List of absent / not yet attended members */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-navy">
                  {isClosed ? 'Danh sách vắng mặt & Báo vắng' : 'Chưa điểm danh & Báo vắng'}
                </h3>
                <p className="text-[11px] text-muted mt-0.5">
                  {isClosed
                    ? 'Các đồng chí vắng mặt trong cuộc họp'
                    : 'Đang trong khung giờ mở điểm danh (hoặc có đơn xin vắng)'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {absences.filter(a => a.status === 'approved').length > 0 && (
                  <Badge tone="emerald">{absences.filter(a => a.status === 'approved').length} có phép</Badge>
                )}
                {absences.filter(a => a.status === 'pending').length > 0 && (
                  <Badge tone="gold">{absences.filter(a => a.status === 'pending').length} chờ duyệt</Badge>
                )}
                <Badge tone={isClosed ? 'red' : 'gold'}>
                  {absentMembers.length} {isClosed ? 'vắng mặt' : 'chưa điểm danh'}
                </Badge>
              </div>
            </div>

            {absentMembers.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-muted">Tất cả đảng viên đã điểm danh đầy đủ.</p>
            ) : (
              <div className="divide-y divide-line px-5 py-2">
                {absentMembers.map(m => {
                  const absence = absences.find(a => a.userId === m.id)
                  return (
                    <div key={m.id} className="py-3">
                      <div className="flex items-center gap-3">
                        <Avatar initials={m.initials} size={32} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-navy">{m.name}</p>
                          <p className="truncate text-[11px] text-muted">{roleLabels[m.role] ?? m.role}</p>
                        </div>
                        {absence ? (
                          <Badge tone={absence.status === 'approved' ? 'emerald' : absence.status === 'rejected' ? 'red' : 'gold'}>
                            {absence.status === 'approved' ? 'Vắng có phép' : absence.status === 'rejected' ? (isClosed ? 'Từ chối phép (Vắng)' : 'Từ chối phép') : 'Chờ duyệt phép'}
                          </Badge>
                        ) : isClosed ? (
                          <Badge tone="red">Vắng không phép</Badge>
                        ) : (
                          <Badge tone="gold">Chưa điểm danh</Badge>
                        )}
                      </div>

                      {/* Hiển thị lý do kê khai vắng */}
                      {absence && (
                        <div className="mt-2.5 ml-11 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs">
                          <div className="flex items-center gap-1.5 font-semibold text-amber-950 text-[11px]">
                            <FileText size={13} className="text-amber-800" />
                            <span>Lý do kê khai vắng:</span>
                          </div>
                          <p className="mt-1 font-medium italic text-amber-900 leading-relaxed whitespace-pre-wrap">
                            "{absence.reason}"
                          </p>
                          <div className="mt-2.5 flex items-center justify-between border-t border-amber-200/60 pt-2 text-[11px]">
                            <span className="text-amber-800/80">
                              Trạng thái: <strong className="text-navy">{absence.status === 'approved' ? 'Đã duyệt có phép' : absence.status === 'rejected' ? 'Đã từ chối' : 'Chờ Ban Chi bộ duyệt'}</strong>
                            </span>
                            <div className="flex items-center gap-2">
                              {absence.status === 'pending' ? (
                                <>
                                  <button
                                    onClick={() => onUpdateAbsence(absence.id, 'rejected')}
                                    className="rounded-lg border border-red/40 bg-white px-2 py-0.5 text-xs font-semibold text-red hover:bg-red-50 transition"
                                  >
                                    Từ chối
                                  </button>
                                  <button
                                    onClick={() => onUpdateAbsence(absence.id, 'approved')}
                                    className="rounded-lg bg-emerald-600 px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                                  >
                                    Duyệt có phép
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => onUpdateAbsence(absence.id, absence.status === 'approved' ? 'rejected' : 'approved')}
                                  className="text-xs text-red hover:underline font-medium"
                                >
                                  Đổi thành {absence.status === 'approved' ? 'Từ chối' : 'Có phép'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Sidebar Info */}
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex items-center gap-2 border-b border-line pb-3">
              <CalendarDays size={16} className="text-navy" />
              <h3 className="text-sm font-semibold text-navy">Thông tin cuộc họp</h3>
            </div>
            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <p className="text-[11px] text-muted">Thời gian</p>
                <p className="mt-0.5 font-medium text-navy">{meeting.date} · {meeting.time}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted">Địa điểm</p>
                <p className="mt-0.5 font-medium text-navy">{meeting.location}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted">Chủ trì</p>
                <p className="mt-0.5 font-medium text-navy">{meeting.chair}</p>
              </div>
              {meeting.requireGps && (
                <div>
                  <p className="text-[11px] text-muted">Định vị GPS</p>
                  <p className="mt-0.5 font-medium text-emerald-700">
                    Bắt buộc trong bán kính {meeting.radiusMeters ?? 200}m
                    {meeting.lat != null && ` (${meeting.lat.toFixed(4)}, ${meeting.lng?.toFixed(4)})`}
                  </p>
                </div>
              )}
              {meeting.agenda && (
                <div>
                  <p className="text-[11px] text-muted">Nội dung dự kiến</p>
                  <p className="mt-0.5 font-medium text-navy whitespace-pre-wrap">{meeting.agenda}</p>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

