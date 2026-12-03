import { useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  MapPin,
  Paperclip,
  ScanFace,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { api, downloadFile } from '../lib/api'
import { Avatar, Badge, Card, formatMeetingDate } from './ui'
import { MeetingRecorder } from './MeetingRecorder'
import type { AbsenceReport, DocumentItem, Meeting, MeetingWindow, MinutesSections } from '../types'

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

const roleLabels: Record<string, string> = {
  admin: 'Quản trị viên',
  chair: 'Chủ trì',
  member: 'Đảng viên',
}

function fmtTime(value: string) {
  if (!value) return '—'
  const d = new Date(value.replace(' ', 'T') + 'Z')
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

function formatSubmitted(value: string) {
  if (!value) return ''
  const d = new Date(value.replace(' ', 'T') + 'Z')
  if (Number.isNaN(d.getTime())) return value
  return `${d.toLocaleDateString('vi-VN')} · ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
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

export type MeetingDetailTab = 'attendance' | 'minutes' | 'absences' | 'documents'

function formatFileSize(bytes?: number | null) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function MeetingItemDetail({
  meeting,
  canManage,
  isMember = false,
  initialTab,
  onMeetingUpdated,
}: {
  meeting: Meeting
  canManage: boolean
  isMember?: boolean
  initialTab?: MeetingDetailTab
  onMeetingUpdated?: () => void
}) {
  const defaultTab: MeetingDetailTab = isMember ? 'minutes' : (initialTab ?? 'attendance')
  const [activeTab, setActiveTab] = useState<MeetingDetailTab>(defaultTab)

  // Attendance & Absences state
  const [attendance, setAttendance] = useState<AttendanceEntry[] | null>(null)
  const [absences, setAbsences] = useState<AbsenceReport[]>([])
  const [members, setMembers] = useState<{ id: string; name: string; initials: string; role: string }[] | null>(null)
  const [loadingAttendance, setLoadingAttendance] = useState(false)
  const [updatingAbsenceId, setUpdatingAbsenceId] = useState<string | null>(null)

  // Minutes state
  const [minutes, setMinutes] = useState<MinutesSections | null>(null)
  const [minutesStatus, setMinutesStatus] = useState<string>('')
  const [rawSummary, setRawSummary] = useState<string>('')
  const [loadingMinutes, setLoadingMinutes] = useState(false)
  const [exporting, setExporting] = useState<'docx' | 'pdf' | null>(null)

  // Documents state
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [uploadingDoc, setUploadingDoc] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Load Attendance & Absences
  const loadAttendanceData = () => {
    if (isMember) return
    setLoadingAttendance(true)
    Promise.all([
      api<{ attendance: AttendanceEntry[]; absences?: AbsenceReport[] }>(`/api/meetings/${meeting.id}/attendance`).then(r => {
        if (r.ok && r.data) {
          setAttendance(r.data.attendance)
          setAbsences(r.data.absences ?? [])
        }
      }),
      api<{ members: { id: string; name: string; initials: string; role: string }[] }>('/api/members').then(r => {
        if (r.ok && r.data) setMembers(r.data.members)
      }),
    ]).finally(() => setLoadingAttendance(false))
  }

  // Load Minutes
  const loadMinutesData = () => {
    setLoadingMinutes(true)
    api<{ minutes: import('../types').MinutesRecord }>(`/api/recordings/${meeting.id}/minutes`).then(r => {
      setLoadingMinutes(false)
      if (r.ok && r.data?.minutes) {
        const m = r.data.minutes
        setMinutes(m.sections ?? null)
        setMinutesStatus(m.status ?? '')
        setRawSummary(m.summary ?? '')
      }
    }).catch(() => setLoadingMinutes(false))
  }

  // Load Documents
  const loadDocuments = () => {
    setLoadingDocs(true)
    api<{ documents: DocumentItem[] }>(`/api/documents?meetingId=${meeting.id}`)
      .then(r => {
        setLoadingDocs(false)
        if (r.ok && r.data) {
          setDocuments(r.data.documents)
        }
      })
      .catch(() => setLoadingDocs(false))
  }

  useEffect(() => {
    if (!isMember) loadAttendanceData()
    loadMinutesData()
    loadDocuments()
  }, [meeting.id, isMember])

  const handleUploadDocument = async (file: File) => {
    setUploadingDoc(true)
    const formData = new FormData()
    formData.append('file', file)
    formData.append('title', file.name)
    formData.append('category', 'van_ban')
    formData.append('meetingId', meeting.id)
    const result = await api<{ document: DocumentItem }>('/api/documents', 'POST', undefined, formData)
    setUploadingDoc(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (result.ok) {
      loadDocuments()
    } else {
      window.alert(result.error ?? 'Không thể tải lên tài liệu.')
    }
  }

  const handleDownloadDocument = async (doc: DocumentItem) => {
    const result = await downloadFile(`/api/documents/${doc.id}/download`, doc.fileName)
    if (!result.ok) window.alert(result.error ?? 'Không tải về được.')
  }

  const handleDeleteDocument = async (docId: string) => {
    if (!window.confirm('Xác nhận xóa tài liệu này?')) return
    const result = await api(`/api/documents/${docId}`, 'DELETE')
    if (result.ok) {
      setDocuments(prev => prev.filter(d => d.id !== docId))
    } else {
      window.alert(result.error ?? 'Không xóa được tài liệu.')
    }
  }

  const handleUpdateAbsence = async (id: string, status: AbsenceReport['status']) => {
    setUpdatingAbsenceId(id)
    const result = await api(`/api/absences/reports/${id}`, 'PATCH', { status })
    setUpdatingAbsenceId(null)
    if (result.ok) {
      setAbsences(current => current.map(item => item.id === id ? { ...item, status } : item))
      onMeetingUpdated?.()
    } else {
      window.alert(result.error ?? 'Không thể cập nhật đơn xin vắng.')
    }
  }

  const handleExportMinutes = async (kind: 'docx' | 'pdf') => {
    setExporting(kind)
    const result = await downloadFile(
      `/api/meetings/${meeting.id}/minutes/${kind}`,
      `bien-ban-${meeting.title.replace(/[^\w .-]/g, '').slice(0, 60)}.${kind}`
    )
    setExporting(null)
    if (!result.ok) window.alert(result.error ?? 'Không xuất được biên bản.')
  }

  const isClosed = isPastAttendanceWindow(meeting)
  const attendedIds = new Set((attendance ?? []).map(a => a.userId))
  const absentMembers = (members ?? []).filter(m => !attendedIds.has(m.id))
  const pendingAbsenceCount = absences.filter(a => a.status === 'pending').length
  const approvedAbsenceCount = absences.filter(a => a.status === 'approved').length
  const win = meeting.window

  return (
    <div className="space-y-4 animate-in">
      {/* Tab Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
        {!isMember && (
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'attendance'
                ? 'bg-navy text-white shadow-sm'
                : 'bg-canvas text-navy hover:bg-navy/5'
            }`}
          >
            <Users size={14} />
            <span>Lịch sử điểm danh</span>
            <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
              activeTab === 'attendance' ? 'bg-white/20 text-white' : 'bg-line text-muted'
            }`}>
              {(attendance ?? []).length}/{meeting.attendeeCount}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('minutes')}
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'minutes'
              ? 'bg-navy text-white shadow-sm'
              : 'bg-canvas text-navy hover:bg-navy/5'
          }`}
        >
          <FileText size={14} />
          <span>Văn bản &amp; Biên bản cuộc họp</span>
          {meeting.hasMinutes && (
            <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
              activeTab === 'minutes' ? 'bg-emerald-500 text-white' : 'bg-emerald-50 text-emerald-700'
            }`}>
              Có biên bản
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('documents')}
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'documents'
              ? 'bg-navy text-white shadow-sm'
              : 'bg-canvas text-navy hover:bg-navy/5'
          }`}
        >
          <Paperclip size={14} />
          <span>Tài liệu liên quan</span>
          {documents.length > 0 && (
            <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
              activeTab === 'documents' ? 'bg-white/20 text-white' : 'bg-line text-muted'
            }`}>
              {documents.length}
            </span>
          )}
        </button>

        {!isMember && (
          <button
            type="button"
            onClick={() => setActiveTab('absences')}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'absences'
                ? 'bg-navy text-white shadow-sm'
                : 'bg-canvas text-navy hover:bg-navy/5'
            }`}
          >
            <Clock3 size={14} />
            <span>Đơn xin vắng</span>
            {absences.length > 0 && (
              <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                pendingAbsenceCount > 0
                  ? (activeTab === 'absences' ? 'bg-amber-400 text-navy' : 'bg-amber-100 text-amber-800')
                  : (activeTab === 'absences' ? 'bg-white/20 text-white' : 'bg-line text-muted')
              }`}>
                {pendingAbsenceCount > 0 ? `${pendingAbsenceCount} chờ duyệt` : absences.length}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Tab 1: Lịch sử điểm danh (chỉ dành cho Ban Chi bộ / Quản trị) */}
      {!isMember && activeTab === 'attendance' && (
        <div className="pt-4 space-y-4">
          {/* Timing & Summary Bar */}
          {win && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas/80 p-3 text-xs border border-line/60">
              <div className="flex items-center gap-2 text-muted">
                <Clock3 size={14} className="text-navy" />
                <span>Khung giờ điểm danh: mở 15 phút trước {meeting.time}, đóng 15 phút sau giờ bắt đầu.</span>
              </div>
              <Badge tone={win.status === 'open' ? 'emerald' : win.status === 'not-open' ? 'gold' : 'red'}>
                {win.status === 'open' ? 'Đang mở điểm danh' : win.status === 'not-open' ? `Mở lúc ${fmtTime(win.opensAt)}` : `Đã đóng lúc ${fmtTime(win.closesAt)}`}
              </Badge>
            </div>
          )}

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-white p-3">
              <p className="text-[11px] text-muted">Đã có mặt</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">{(attendance ?? []).length} / {meeting.attendeeCount}</p>
            </div>
            <div className="rounded-xl border border-line bg-white p-3">
              <p className="text-[11px] text-muted">Vắng có phép</p>
              <p className="mt-1 text-lg font-bold text-navy">{approvedAbsenceCount}</p>
            </div>
            <div className="rounded-xl border border-line bg-white p-3">
              <p className="text-[11px] text-muted">{isClosed ? 'Vắng không phép' : 'Chưa điểm danh'}</p>
              <p className={`mt-1 text-lg font-bold ${isClosed ? 'text-red' : 'text-amber-700'}`}>
                {absentMembers.length - approvedAbsenceCount > 0 ? absentMembers.length - approvedAbsenceCount : 0}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-white p-3">
              <p className="text-[11px] text-muted">Tỷ lệ tham dự</p>
              <p className="mt-1 text-lg font-bold text-navy">
                {meeting.attendeeCount > 0 ? `${Math.round(((attendance ?? []).length / meeting.attendeeCount) * 100)}%` : '0%'}
              </p>
            </div>
          </div>

          {/* Attendance Lists */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* List 1: Present */}
            <div className="rounded-2xl border border-line bg-white overflow-hidden shadow-xs">
              <div className="flex items-center justify-between border-b border-line px-4 py-3 bg-canvas/40">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-navy">Đã điểm danh (Có mặt)</h4>
                  <p className="text-[10px] text-muted">Ghi nhận có mặt tại phiên họp</p>
                </div>
                <Badge tone="emerald">{(attendance ?? []).length} có mặt</Badge>
              </div>

              <div className="divide-y divide-line/70 max-h-[360px] overflow-y-auto px-4 py-1">
                {loadingAttendance && <p className="py-6 text-center text-xs text-muted">Đang tải dữ liệu điểm danh...</p>}
                {!loadingAttendance && (attendance ?? []).length === 0 && (
                  <p className="py-6 text-center text-xs text-muted">Chưa có đảng viên nào điểm danh.</p>
                )}
                {(attendance ?? []).map((entry, i) => (
                  <div key={i} className="flex items-center gap-3 py-2.5">
                    <Avatar initials={entry.initials} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-navy">{entry.name}</p>
                      <p className="truncate text-[10px] text-muted">
                        {roleLabels[entry.role] ?? entry.role} · Lúc {fmtTime(entry.time)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {entry.distanceMeters !== null && entry.distanceMeters !== undefined && (
                        <Badge tone="emerald" title={`Khoảng cách GPS: ${entry.distanceMeters}m`}>
                          <MapPin size={9} className="mr-0.5 inline" />{entry.distanceMeters}m
                        </Badge>
                      )}
                      {entry.method === 'face' ? (
                        <Badge tone="navy" title="Điểm danh bằng AI nhận diện khuôn mặt">
                          <ScanFace size={10} className="mr-0.5 inline" />
                          {entry.confidence !== null ? `${Math.round(entry.confidence * 100)}%` : 'Khuôn mặt'}
                        </Badge>
                      ) : (
                        <Badge tone="gold">Thủ công</Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* List 2: Absent / Pending */}
            <div className="rounded-2xl border border-line bg-white overflow-hidden shadow-xs">
              <div className="flex items-center justify-between border-b border-line px-4 py-3 bg-canvas/40">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-navy">
                    {isClosed ? 'Danh sách vắng mặt & Báo vắng' : 'Chưa điểm danh & Báo vắng'}
                  </h4>
                  <p className="text-[10px] text-muted">
                    {isClosed ? 'Các đồng chí vắng mặt trong cuộc họp' : 'Đang trong khung giờ mở điểm danh'}
                  </p>
                </div>
                <Badge tone={isClosed ? 'red' : 'gold'}>
                  {absentMembers.length} {isClosed ? 'vắng mặt' : 'chưa điểm danh'}
                </Badge>
              </div>

              <div className="divide-y divide-line/70 max-h-[360px] overflow-y-auto px-4 py-1">
                {loadingAttendance && <p className="py-6 text-center text-xs text-muted">Đang kiểm tra danh sách vắng...</p>}
                {!loadingAttendance && absentMembers.length === 0 && (
                  <p className="py-6 text-center text-xs text-muted">Tất cả đảng viên đã điểm danh đầy đủ.</p>
                )}
                {absentMembers.map(m => {
                  const absence = absences.find(a => a.userId === m.id)
                  return (
                    <div key={m.id} className="flex items-center gap-3 py-2.5">
                      <Avatar initials={m.initials} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-navy">{m.name}</p>
                        <p className="truncate text-[10px] text-muted">
                          {roleLabels[m.role] ?? m.role}
                          {absence && <span className="ml-1 text-amber-700 italic">· Lý do: "{absence.reason}"</span>}
                        </p>
                      </div>
                      <div>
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
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Biên bản cuộc họp */}
      {activeTab === 'minutes' && (
        <div className="pt-4 space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold text-navy">Biên bản sinh hoạt chi bộ</h4>
                {meeting.hasMinutes ? (
                  <Badge tone="emerald">Đã có biên bản</Badge>
                ) : (
                  <Badge tone="neutral">Chưa có file biên bản</Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-muted">
                {meeting.title} · Chủ trì: {meeting.chair} · {meeting.date}
              </p>
            </div>

            {meeting.hasMinutes && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExportMinutes('docx')}
                  className="secondary-btn text-xs py-1.5 px-3"
                >
                  <Download size={13} /> {exporting === 'docx' ? 'Đang xuất...' : 'Xuất .docx'}
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExportMinutes('pdf')}
                  className="secondary-btn text-xs py-1.5 px-3"
                >
                  <Download size={13} /> {exporting === 'pdf' ? 'Đang xuất...' : 'Xuất .pdf'}
                </button>
              </div>
            )}
          </div>

          {canManage && !isMember && (
            <MeetingRecorder meetingId={meeting.id} onUploaded={() => {
              setMinutesStatus('processing')
              loadMinutesData()
            }} />
          )}

          {loadingMinutes && <p className="py-8 text-center text-xs text-muted">Đang tải nội dung biên bản...</p>}

          {!loadingMinutes && minutesStatus === 'processing' && (
            <div className="flex items-center gap-2 rounded-xl bg-canvas p-4 text-xs font-medium text-muted">
              <span className="processing-dot" /> Đang xử lý ghi âm &amp; tóm tắt biên bản...
            </div>
          )}

          {!loadingMinutes && minutesStatus === 'failed' && (
            <div className="rounded-xl bg-red-50 p-4 text-xs font-medium text-red">
              Xử lý biên bản tự động gặp lỗi. Hãy thử tải lại file ghi âm hoặc liên hệ quản trị viên.
            </div>
          )}

          {!loadingMinutes && minutes ? (
            <div className="space-y-4 rounded-2xl border border-line bg-white p-5">
              {minutes.noiDungChinh && (
                <div>
                  <h5 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-navy">
                    I. Nội dung sinh hoạt chính
                  </h5>
                  <p className="rounded-xl bg-canvas/70 p-3.5 text-xs leading-6 text-ink whitespace-pre-wrap">
                    {minutes.noiDungChinh}
                  </p>
                </div>
              )}

              {minutes.ketLuan && (
                <div>
                  <h5 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-navy">
                    II. Ý kiến thảo luận &amp; Kết luận của chủ trì
                  </h5>
                  <p className="rounded-xl bg-canvas/70 p-3.5 text-xs leading-6 text-ink whitespace-pre-wrap">
                    {minutes.ketLuan}
                  </p>
                </div>
              )}

              {minutes.nhiemVu && minutes.nhiemVu.length > 0 && (
                <div>
                  <h5 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-navy">
                    III. Phân công nhiệm vụ
                  </h5>
                  <div className="overflow-hidden rounded-xl border border-line">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-canvas text-[10px] font-bold uppercase tracking-wider text-muted">
                        <tr>
                          <th className="px-3.5 py-2.5">Người phụ trách</th>
                          <th className="px-3.5 py-2.5">Nhiệm vụ</th>
                          <th className="px-3.5 py-2.5">Hạn hoàn thành</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {minutes.nhiemVu.map((t, idx) => (
                          <tr key={idx} className="hover:bg-canvas/40">
                            <td className="px-3.5 py-2.5 font-medium text-navy">{t.nhanVien || '—'}</td>
                            <td className="px-3.5 py-2.5">{t.nhiemVu || '—'}</td>
                            <td className="px-3.5 py-2.5 text-muted">{t.hanChien || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : !loadingMinutes && rawSummary ? (
            <div className="rounded-2xl border border-line bg-white p-5">
              <h5 className="mb-2 text-xs font-bold uppercase tracking-wider text-navy">Tóm tắt nội dung cuộc họp</h5>
              <div className="rounded-xl bg-canvas/70 p-4 text-xs leading-6 text-ink whitespace-pre-wrap">
                {rawSummary}
              </div>
            </div>
          ) : !loadingMinutes && (
            <div className="rounded-2xl border border-dashed border-line bg-white p-8 text-center">
              <FileText size={32} className="mx-auto text-muted/60" />
              <p className="mt-3 text-xs font-medium text-navy">Chưa có nội dung biên bản</p>
              <p className="mt-1 text-[11px] text-muted max-w-[480px] mx-auto leading-5">
                Biên bản được tạo tự động từ file ghi âm sinh hoạt chi bộ khi đồng chí chủ trì tải lên, hoặc được đồng bộ từ hệ thống quản lý.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Tab: Tài liệu liên quan */}
      {activeTab === 'documents' && (
        <div className="pt-4 space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h4 className="text-sm font-semibold text-navy">Tài liệu &amp; Văn bản liên quan</h4>
              <p className="mt-1 text-xs text-muted">
                Nghị quyết, báo cáo, hướng dẫn và các văn bản đính kèm phục vụ cuộc họp này.
              </p>
            </div>

            {canManage && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={e => {
                    const file = e.target.files?.[0]
                    if (file) handleUploadDocument(file)
                  }}
                  className="hidden"
                  id="meeting-doc-upload"
                />
                <label
                  htmlFor="meeting-doc-upload"
                  className="primary-btn text-xs py-1.5 px-3 cursor-pointer flex items-center gap-1.5 font-medium shadow-xs"
                >
                  <Upload size={13} /> {uploadingDoc ? 'Đang tải lên...' : 'Tải lên tài liệu'}
                </label>
              </div>
            )}
          </div>

          {loadingDocs && <p className="py-8 text-center text-xs text-muted">Đang tải danh sách tài liệu...</p>}

          {!loadingDocs && documents.length === 0 && (
            <div className="rounded-2xl border border-dashed border-line bg-white p-8 text-center">
              <Paperclip size={32} className="mx-auto text-muted/60" />
              <p className="mt-3 text-xs font-medium text-navy">Chưa có tài liệu đính kèm</p>
              <p className="mt-1 text-[11px] text-muted max-w-[460px] mx-auto leading-relaxed">
                {canManage
                  ? 'Đồng chí có thể tải lên các văn bản, dự thảo nghị quyết hoặc báo cáo liên quan đến phiên họp để đảng viên theo dõi.'
                  : 'Hiện chưa có văn bản hay tài liệu nào được đính kèm cho cuộc họp này.'}
              </p>
            </div>
          )}

          {!loadingDocs && documents.length > 0 && (
            <div className="space-y-2.5">
              {documents.map(doc => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4 hover:border-line/80 transition shadow-xs"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy/5 text-navy">
                      <FileText size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-navy truncate">{doc.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted truncate">
                        {doc.fileName} {doc.size ? `· ${formatFileSize(doc.size)}` : ''} · Người đăng: {doc.uploadedByName || 'Ban Chi bộ'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownloadDocument(doc)}
                      className="secondary-btn text-xs py-1.5 px-3 flex items-center gap-1.5 font-medium hover:border-navy hover:text-navy transition"
                      title="Tải tài liệu về máy"
                    >
                      <Download size={13} />
                      <span>Tải về</span>
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDeleteDocument(doc.id)}
                        className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red transition"
                        title="Xóa tài liệu này"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Đơn xin vắng (chỉ dành cho Ban Chi bộ / Quản trị) */}
      {!isMember && activeTab === 'absences' && (
        <div className="pt-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs text-muted">
              Tổng số <strong className="text-navy">{absences.length}</strong> đơn xin vắng mặt trong cuộc họp này.
            </p>
            {pendingAbsenceCount > 0 && (
              <Badge tone="gold">{pendingAbsenceCount} đơn đang chờ duyệt</Badge>
            )}
          </div>

          {absences.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white p-8 text-center">
              <Clock3 size={32} className="mx-auto text-muted/60" />
              <p className="mt-3 text-xs font-medium text-navy">Không có đơn xin vắng nào</p>
              <p className="mt-1 text-[11px] text-muted">Chưa có đồng chí nào gửi kê khai vắng mặt cho cuộc họp này.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {absences.map(report => (
                <div key={report.id} className="rounded-2xl border border-line bg-white p-4 shadow-xs">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3">
                      <Avatar initials={report.initials} size={36} />
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-navy">{report.name}</p>
                          <Badge tone={report.status === 'pending' ? 'gold' : report.status === 'approved' ? 'emerald' : 'red'}>
                            {report.status === 'pending' ? 'Chờ duyệt' : report.status === 'approved' ? 'Vắng có phép' : 'Từ chối'}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {report.unit || 'Đảng viên'} · Gửi lúc {formatSubmitted(report.submittedAt)}
                        </p>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex shrink-0 items-center gap-2">
                        {report.status === 'pending' ? (
                          <>
                            <button
                              type="button"
                              disabled={updatingAbsenceId === report.id}
                              onClick={() => handleUpdateAbsence(report.id, 'rejected')}
                              className="rounded-xl border border-red/30 bg-red-50/60 px-3 py-1.5 text-xs font-semibold text-red hover:bg-red-100 transition"
                            >
                              Từ chối
                            </button>
                            <button
                              type="button"
                              disabled={updatingAbsenceId === report.id}
                              onClick={() => handleUpdateAbsence(report.id, 'approved')}
                              className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition shadow-xs"
                            >
                              Xác nhận lý do (Duyệt)
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={updatingAbsenceId === report.id}
                            onClick={() => handleUpdateAbsence(report.id, report.status === 'approved' ? 'rejected' : 'approved')}
                            className="text-xs text-navy/70 hover:text-red hover:underline transition"
                          >
                            Đổi thành {report.status === 'approved' ? 'Từ chối phép' : 'Duyệt có phép'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 rounded-xl border border-amber-200/70 bg-amber-50/60 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-900">Lý do xin vắng:</p>
                    <p className="mt-1 text-xs leading-5 text-amber-950 font-medium whitespace-pre-wrap">
                      "{report.reason}"
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
