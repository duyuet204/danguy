import { useEffect, useState } from 'react'
import { Calendar, CheckCircle2, Clock3, ChevronLeft, ChevronRight } from 'lucide-react'
import { api } from '../lib/api'
import { Badge, Card, PageIntro, formatMeetingDate } from './ui'

export interface HistoryEntry {
  meetingId: string
  meetingTitle: string
  meetingDate: string
  meetingTime: string
  userId: string
  userName: string
  initials: string
  role: string
  method: string
  confidence: number | null
  distanceMeters?: number | null
  time: string
}

export interface AbsentEntry {
  meetingId: string
  meetingTitle: string
  meetingDate: string
  meetingTime: string
  reason: string | null
  reportStatus: 'pending' | 'approved' | 'rejected' | null
}

function fmtTime(iso: string) {
  const d = new Date(iso.replace(' ', 'T') + 'Z')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

export function MyAttendanceHistory() {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null)
  const [absentEntries, setAbsentEntries] = useState<AbsentEntry[]>([])
  const [tab, setTab] = useState<'attended' | 'absent'>('attended')
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const load = () => {
    api<{ history: HistoryEntry[]; absent?: AbsentEntry[] }>('/api/attendance-history/me').then(result => {
      if (result.ok && result.data) {
        setEntries(result.data.history)
        setAbsentEntries(result.data.absent ?? [])
      }
      else if (result.offline) setError('Không kết nối được server. Kiểm tra backend (npm run dev).')
      else setError(result.error ?? 'Không tải được lịch sử điểm danh.')
    })
  }
  useEffect(load, [])

  const allEntries = entries ?? []
  const attendedMeetingIds = new Set(allEntries.map(entry => entry.meetingId))
  const totalMeetings = attendedMeetingIds.size + absentEntries.length
  const attendedMeetings = allEntries.length

  const activeList = tab === 'attended' ? allEntries : absentEntries
  const pageSize = 3
  const totalPages = Math.max(1, Math.ceil(activeList.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const shownAttended = allEntries.slice((safePage - 1) * pageSize, safePage * pageSize)
  const shownAbsent = absentEntries.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="animate-in">
      <PageIntro
        eyebrow="LỊCH SỬ THAM GIA"
        title="Lịch sử điểm danh"
      />

      {error && <Card className="mb-5 p-4 text-xs text-red">{error}</Card>}

      {/* Overview Stats */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card className="p-4 flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy/5 text-navy">
            <Calendar size={22} />
          </div>
          <div>
            <p className="text-[11px] text-muted">Tổng số cuộc họp</p>
            <p className="text-xl font-bold text-navy">{totalMeetings}</p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <p className="text-[11px] text-muted">Cuộc họp đã tham gia</p>
            <p className="text-xl font-bold text-navy">{attendedMeetings}</p>
          </div>
        </Card>
      </div>

      {/* Meeting History Section */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-serif text-2xl font-bold text-navy">Lịch sử cuộc họp</h2>
        <div className="inline-flex rounded-xl border border-line bg-white p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setTab('attended')
              setPage(1)
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'attended'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-muted hover:text-navy'
            }`}
          >
            Đã tham gia ({allEntries.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('absent')
              setPage(1)
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'absent'
                ? 'bg-red text-white shadow-xs'
                : 'text-muted hover:text-navy'
            }`}
          >
            Vắng mặt ({absentEntries.length})
          </button>
        </div>
      </div>

      {/* List of Meetings */}
      <div className="space-y-3">
        {tab === 'attended' && shownAttended.map((entry, idx) => (
          <Card key={`${entry.meetingId}-${idx}`} className="p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-navy">{entry.meetingTitle}</h3>
                  <Badge tone="emerald">Có mặt</Badge>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted">
                  <span className="font-semibold text-navy flex items-center">
                    <Calendar size={13} className="mr-1.5 text-red shrink-0" />
                    {formatMeetingDate(entry.meetingDate)}
                  </span>
                  <span className="flex items-center">
                    <Clock3 size={13} className="mr-1 text-muted shrink-0" />
                    Giờ họp: {entry.meetingTime}
                  </span>
                  <span className="flex items-center">
                    Thời gian điểm danh: {fmtTime(entry.time)}
                  </span>
                </div>
              </div>
            </div>
          </Card>
        ))}

        {tab === 'absent' && shownAbsent.map(entry => (
          <Card key={entry.meetingId} className="p-5">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-navy">{entry.meetingTitle}</h3>
                <Badge tone="red">Vắng mặt</Badge>
                {entry.reportStatus === 'approved' && <Badge tone="emerald">Đã duyệt vắng</Badge>}
                {entry.reportStatus === 'pending' && <Badge tone="gold">Chờ duyệt lý do</Badge>}
                {entry.reportStatus === 'rejected' && <Badge tone="red">Từ chối lý do</Badge>}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted">
                <span className="font-semibold text-navy flex items-center">
                  <Calendar size={13} className="mr-1.5 text-red shrink-0" />
                  {formatMeetingDate(entry.meetingDate)}
                </span>
                <span className="flex items-center">
                  <Clock3 size={13} className="mr-1 text-muted shrink-0" />
                  Giờ họp: {entry.meetingTime}
                </span>
              </div>

              <p className="text-xs text-muted">
                Lý do: <span className="text-ink">{entry.reason ?? 'Chưa gửi lý do vắng mặt'}</span>
              </p>
            </div>
          </Card>
        ))}

        {entries !== null && activeList.length === 0 && (
          <Card className="p-8 text-center text-xs text-muted">
            {tab === 'attended'
              ? 'Chưa có cuộc họp nào đã tham gia.'
              : 'Không có cuộc họp nào vắng mặt.'}
          </Card>
        )}

        {entries === null && !error && (
          <Card className="p-8 text-center text-xs text-muted">Đang tải lịch sử điểm danh...</Card>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4">
            <button
              type="button"
              onClick={() => setPage(page => Math.max(1, page - 1))}
              disabled={safePage === 1}
              title="Trang trước"
              aria-label="Trang trước"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-navy disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button
                  type="button"
                  key={p}
                  onClick={() => setPage(p)}
                  className={`h-8 w-8 rounded-lg text-xs font-semibold ${p === safePage ? 'bg-navy text-white' : 'border border-line text-muted'}`}
                >
                  {p}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPage(page => Math.min(totalPages, page + 1))}
              disabled={safePage === totalPages}
              title="Trang sau"
              aria-label="Trang sau"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-navy disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
