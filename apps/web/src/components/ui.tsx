import { ReactNode } from 'react'

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border border-line bg-white shadow-card ${onClick ? 'cursor-pointer transition hover:shadow-float' : ''} ${className}`}
    >
      {children}
    </div>
  )
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {action}
    </div>
  )
}

export function Avatar({
  initials,
  imageUrl,
  size = 44,
  className = '',
}: {
  initials: string
  imageUrl?: string | null
  size?: number
  className?: string
}) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={initials}
        className={`rounded-full object-cover shrink-0 ${className}`}
        style={{ width: size, height: size }}
      />
    )
  }
  const hue = (initials.charCodeAt(0) * 31 + initials.charCodeAt(1) * 17) % 360
  return (
    <div
      className={`flex items-center justify-center rounded-full font-semibold text-white shrink-0 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.36, background: `linear-gradient(135deg, hsl(${hue} 45% 48%), hsl(${(hue + 40) % 360} 50% 35%))` }}
    >
      {initials}
    </div>
  )
}

export function StatusPill({ status }: { status: 'present' | 'absent' | 'pending' }) {
  const map = {
    present: { text: 'Có mặt', cls: 'bg-emerald-50 text-emerald-700' },
    absent: { text: 'Vắng', cls: 'bg-red-50 text-red-600' },
    pending: { text: 'Chưa điểm danh', cls: 'bg-amber-50 text-amber-700' },
  }[status]
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${map.cls}`}>{map.text}</span>
}

export function Badge({ children, tone = 'neutral', title, className = '' }: { children: ReactNode; tone?: 'neutral' | 'red' | 'gold' | 'emerald' | 'navy'; title?: string; className?: string }) {
  const cls = {
    neutral: 'bg-ink/5 text-ink',
    red: 'bg-red-50 text-red-600',
    gold: 'bg-gold/15 text-gold',
    emerald: 'bg-emerald-50 text-emerald-700',
    navy: 'bg-navy/5 text-navy',
  }[tone]
  return <span title={title} className={`rounded-full px-2.5 py-1 text-xs font-medium ${cls} ${className}`}>{children}</span>
}

export function EmptyState({ icon, title, description }: { icon?: ReactNode; title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white py-10 text-center">
      <div className="mb-3 text-3xl opacity-30">{icon ?? '—'}</div>
      <p className="text-sm font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-xs text-xs text-muted">{description}</p>}
    </div>
  )
}

export function toDateInputValue(d?: string | null): string {
  if (!d) return ''
  if (d.includes('-')) {
    const parts = d.split('-')
    if (parts.length === 3 && parts[0] && parts[0].length === 4) return d
  }
  if (d.includes('/')) {
    const parts = d.split('/')
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      const day = parts[0].padStart(2, '0')
      const month = parts[1].padStart(2, '0')
      const year = parts[2]
      return `${year}-${month}-${day}`
    }
  }
  return ''
}

export function fromDateInputValue(isoDate?: string | null): string {
  if (!isoDate) return ''
  if (isoDate.includes('/')) return isoDate
  const parts = isoDate.split('-')
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    const year = parts[0]
    const month = parts[1].padStart(2, '0')
    const day = parts[2].padStart(2, '0')
    return `${day}/${month}/${year}`
  }
  return isoDate
}

export function getTodayIsoValue(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatMeetingDate(dateStr: string) {
  if (!dateStr) return ''
  let day = 1, month = 0, year = 2026, display = dateStr
  if (dateStr.includes('/')) {
    const parts = dateStr.split('/')
    const p0 = parts[0]
    const p1 = parts[1]
    const p2 = parts[2]
    if (p0 && p1 && p2) {
      day = parseInt(p0, 10)
      month = parseInt(p1, 10) - 1
      year = parseInt(p2, 10)
    }
  } else if (dateStr.includes('-')) {
    const parts = dateStr.split('-')
    const p0 = parts[0]
    const p1 = parts[1]
    const p2 = parts[2]
    if (p0 && p1 && p2) {
      year = parseInt(p0, 10)
      month = parseInt(p1, 10) - 1
      day = parseInt(p2, 10)
      display = `${String(day).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${year}`
    }
  }
  const d = new Date(year, month, day)
  if (!Number.isNaN(d.getTime())) {
    const weekday = new Intl.DateTimeFormat('vi-VN', { weekday: 'long' }).format(d)
    const capWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1)
    return `${capWeekday}, ${display}`
  }
  return `Ngày ${dateStr}`
}

export function PageIntro({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-1 font-serif text-3xl font-bold text-navy">{title}</h2>
        {description && <p className="mt-2 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  )
}
