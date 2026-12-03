import { useEffect, useRef, useState } from 'react'
import { Calendar, Clock3, Check } from 'lucide-react'

// Helper: tính số ngày trong tháng
function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

interface DatePickerProps {
  value: string // 'DD/MM/YYYY'
  onChange: (val: string) => void
  minYear?: number
  maxYear?: number
  placeholder?: string
  className?: string
}

export function DatePicker({
  value,
  onChange,
  minYear = 2020,
  maxYear = 2035,
  placeholder = 'Chọn ngày/tháng/năm',
  className = '',
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  // Parse ngày/tháng/năm từ value (hỗ trợ cả DD/MM/YYYY và YYYY-MM-DD)
  const parseParts = () => {
    const today = new Date()
    let d = today.getDate()
    let m = today.getMonth() + 1
    let y = today.getFullYear()

    if (value) {
      if (value.includes('/')) {
        const parts = value.split('/').map(Number)
        if (parts[0]) d = parts[0]
        if (parts[1]) m = parts[1]
        if (parts[2]) y = parts[2]
      } else if (value.includes('-')) {
        const parts = value.split('-').map(Number)
        if (parts[0]) y = parts[0]
        if (parts[1]) m = parts[1]
        if (parts[2]) d = parts[2]
      }
    }
    return { day: d, month: m, year: y }
  }

  const { day, month, year } = parseParts()
  const daysCount = getDaysInMonth(year, month)
  const validDay = Math.min(day, daysCount)

  const days = Array.from({ length: daysCount }, (_, i) => i + 1)
  const months = Array.from({ length: 12 }, (_, i) => i + 1)
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i)

  // Đóng khi click ngoài
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const setPart = (newDay: number, newMonth: number, newYear: number) => {
    const maxDays = getDaysInMonth(newYear, newMonth)
    const safeDay = Math.min(newDay, maxDays)
    const formatted = `${String(safeDay).padStart(2, '0')}/${String(newMonth).padStart(2, '0')}/${newYear}`
    onChange(formatted)
  }

  const handleSetToday = () => {
    const now = new Date()
    setPart(now.getDate(), now.getMonth() + 1, now.getFullYear())
  }

  const displayValue = value
    ? `${String(validDay).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`
    : ''

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Input hiển thị */}
      <div
        onClick={() => setOpen(!open)}
        className="form-input flex cursor-pointer items-center justify-between gap-2 select-none"
      >
        <span className={displayValue ? 'text-ink font-medium' : 'text-muted'}>
          {displayValue || placeholder}
        </span>
        <Calendar size={16} className="text-muted shrink-0" />
      </div>

      {/* Bảng chọn 3 cột dạng thanh cuộn */}
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-[320px] rounded-2xl border border-line bg-white p-3 shadow-float animate-in">
          <div className="flex items-center justify-between border-b border-line px-2 pb-2 text-xs font-semibold text-navy">
            <span>Chọn ngày / tháng / năm</span>
            <button
              type="button"
              onClick={handleSetToday}
              className="text-[11px] font-medium text-red hover:underline"
            >
              Hôm nay
            </button>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
            {/* Cột Ngày */}
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">Ngày</p>
              <div className="h-44 overflow-y-auto rounded-xl border border-line/60 bg-canvas/50 p-1 space-y-0.5 scrollbar-thin">
                {days.map(d => {
                  const active = d === validDay
                  return (
                    <button
                      type="button"
                      key={d}
                      onClick={() => setPart(d, month, year)}
                      className={`w-full py-1.5 text-xs font-medium rounded-lg transition ${
                        active
                          ? 'bg-red text-white font-bold shadow-sm'
                          : 'text-ink hover:bg-white hover:text-navy'
                      }`}
                    >
                      {String(d).padStart(2, '0')}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Cột Tháng */}
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">Tháng</p>
              <div className="h-44 overflow-y-auto rounded-xl border border-line/60 bg-canvas/50 p-1 space-y-0.5 scrollbar-thin">
                {months.map(m => {
                  const active = m === month
                  return (
                    <button
                      type="button"
                      key={m}
                      onClick={() => setPart(validDay, m, year)}
                      className={`w-full py-1.5 text-xs font-medium rounded-lg transition ${
                        active
                          ? 'bg-red text-white font-bold shadow-sm'
                          : 'text-ink hover:bg-white hover:text-navy'
                      }`}
                    >
                      {String(m).padStart(2, '0')}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Cột Năm */}
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">Năm</p>
              <div className="h-44 overflow-y-auto rounded-xl border border-line/60 bg-canvas/50 p-1 space-y-0.5 scrollbar-thin">
                {years.map(y => {
                  const active = y === year
                  return (
                    <button
                      type="button"
                      key={y}
                      onClick={() => setPart(validDay, month, y)}
                      className={`w-full py-1.5 text-xs font-medium rounded-lg transition ${
                        active
                          ? 'bg-red text-white font-bold shadow-sm'
                          : 'text-ink hover:bg-white hover:text-navy'
                      }`}
                    >
                      {y}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="mt-3 flex justify-end border-t border-line pt-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="primary-btn text-xs py-1 px-3"
            >
              <Check size={12} /> Xong
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

interface TimePicker24hProps {
  value: string // 'HH:MM' (24h)
  onChange: (val: string) => void
  placeholder?: string
  className?: string
}

export function TimePicker24h({
  value,
  onChange,
  placeholder = 'Chọn giờ (24h)',
  className = '',
}: TimePicker24hProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const parseTime = () => {
    let h = 8
    let m = 0
    if (value && value.includes(':')) {
      const parts = value.split(':').map(Number)
      if (parts[0] !== undefined && !Number.isNaN(parts[0])) h = Math.min(23, Math.max(0, parts[0]))
      if (parts[1] !== undefined && !Number.isNaN(parts[1])) m = Math.min(59, Math.max(0, parts[1]))
    }
    return { hour: h, minute: m }
  }

  const { hour, minute } = parseTime()
  const hours = Array.from({ length: 24 }, (_, i) => i) // 00 -> 23
  const minutes = Array.from({ length: 60 }, (_, i) => i) // 00 -> 59

  // Đóng khi click ngoài
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const setPart = (newHour: number, newMinute: number) => {
    const formatted = `${String(newHour).padStart(2, '0')}:${String(newMinute).padStart(2, '0')}`
    onChange(formatted)
  }

  const handleSetCurrentTime = () => {
    const now = new Date()
    setPart(now.getHours(), now.getMinutes())
  }

  const displayValue = value
    ? `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    : ''

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Input hiển thị */}
      <div
        onClick={() => setOpen(!open)}
        className="form-input flex cursor-pointer items-center justify-between gap-2 select-none"
      >
        <span className={displayValue ? 'text-ink font-medium' : 'text-muted'}>
          {displayValue || placeholder}
        </span>
        <Clock3 size={16} className="text-muted shrink-0" />
      </div>

      {/* Bảng chọn 2 cột dạng thanh cuộn (24h) */}
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-[220px] rounded-2xl border border-line bg-white p-3 shadow-float animate-in">
          <div className="flex items-center justify-between border-b border-line px-2 pb-2 text-xs font-semibold text-navy">
            <span>Giờ bắt đầu (24h)</span>
            <button
              type="button"
              onClick={handleSetCurrentTime}
              className="text-[11px] font-medium text-red hover:underline"
            >
              Hiện tại
            </button>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 text-center">
            {/* Cột Giờ (00 -> 23) */}
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">Giờ (24h)</p>
              <div className="h-44 overflow-y-auto rounded-xl border border-line/60 bg-canvas/50 p-1 space-y-0.5 scrollbar-thin">
                {hours.map(h => {
                  const active = h === hour
                  return (
                    <button
                      type="button"
                      key={h}
                      onClick={() => setPart(h, minute)}
                      className={`w-full py-1.5 text-xs font-medium rounded-lg transition ${
                        active
                          ? 'bg-red text-white font-bold shadow-sm'
                          : 'text-ink hover:bg-white hover:text-navy'
                      }`}
                    >
                      {String(h).padStart(2, '0')}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Cột Phút (00 -> 59) */}
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">Phút</p>
              <div className="h-44 overflow-y-auto rounded-xl border border-line/60 bg-canvas/50 p-1 space-y-0.5 scrollbar-thin">
                {minutes.map(m => {
                  const active = m === minute
                  return (
                    <button
                      type="button"
                      key={m}
                      onClick={() => setPart(hour, m)}
                      className={`w-full py-1.5 text-xs font-medium rounded-lg transition ${
                        active
                          ? 'bg-red text-white font-bold shadow-sm'
                          : 'text-ink hover:bg-white hover:text-navy'
                      }`}
                    >
                      {String(m).padStart(2, '0')}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="mt-3 flex justify-end border-t border-line pt-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="primary-btn text-xs py-1 px-3"
            >
              <Check size={12} /> Xong
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
