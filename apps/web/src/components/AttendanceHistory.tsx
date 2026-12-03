import { useEffect, useState } from 'react'
import { CalendarClock, MapPin, ScanFace, UserCheck } from 'lucide-react'
import { api } from '../lib/api'
import { Avatar, Badge, Card } from './ui'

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

const roleLabels: Record<string, string> = { admin: 'Quản trị viên', chair: 'Chủ trì', member: 'Đảng viên' }

function formatTime(iso: string) {
  // iso looks like "2026-11-17 01:26:22" (UTC from sqlite)
  const d = new Date(iso.replace(' ', 'T') + 'Z')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

/**
 * Real attendance history pulled from the API.
 * scope 'me'  → my own entries (any role can call)
 * scope 'all' → every user's entries (admin/chair only, enforced server-side)
 */
export function AttendanceHistory({ scope, title }: { scope: 'me' | 'all'; title: string }) {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null)
  const [error, setError] = useState('')

  const load = () => {
    api<{ history: HistoryEntry[] }>(`/api/attendance-history/${scope}`).then(result => {
      if (result.ok && result.data) setEntries(result.data.history)
      else if (result.offline) setError('Không kết nối được server. Kiểm tra backend (npm run dev).')
      else setError(result.error ?? 'Không tải được lịch sử.')
    })
  }
  useEffect(load, [])

  return <Card className="overflow-hidden">
    <div className="flex items-center justify-between border-b border-line px-4 py-3">
      <div className="flex items-center gap-2"><CalendarClock size={16} className="text-navy" /><h3 className="text-sm font-semibold">{title}</h3></div>
      <button onClick={load} className="text-[11px] font-semibold text-red hover:underline">Làm mới</button>
    </div>
    {error && <p className="px-4 py-3 text-xs text-red">{error}</p>}
    {!error && entries === null && <p className="px-4 py-6 text-center text-xs text-muted">Đang tải lịch sử...</p>}
    {!error && entries !== null && entries.length === 0 && <p className="px-4 py-6 text-center text-xs text-muted">Chưa có lịch sử điểm danh nào.</p>}
    {!error && entries && entries.length > 0 && <div className="max-h-[265px] overflow-y-auto">
      {entries.map((entry, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
          <Avatar initials={entry.initials} size={30} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">{entry.userName}{scope === 'all' && <span className="ml-1.5 font-normal text-muted">· {roleLabels[entry.role] ?? entry.role}</span>}</p>
            <p className="truncate text-[10px] text-muted">{entry.meetingTitle} · {entry.meetingDate} {entry.meetingTime}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {entry.distanceMeters !== null && entry.distanceMeters !== undefined && (
              <Badge tone="emerald" title={`Khoảng cách GPS tới điểm họp: ${entry.distanceMeters}m`}>
                <MapPin size={10} className="mr-0.5 inline" />{entry.distanceMeters}m
              </Badge>
            )}
            {entry.method === 'face' ? <Badge tone="navy"><ScanFace size={11} className="mr-1 inline" />{entry.confidence !== null ? `${Math.round(entry.confidence * 100)}%` : 'Khuôn mặt'}</Badge>
              : <Badge tone="gold"><UserCheck size={11} className="mr-1 inline" />Thủ công</Badge>}
            <span className="text-[10px] text-muted">{formatTime(entry.time)}</span>
          </div>
        </div>
      ))}
    </div>}
  </Card>
}
