import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle, ArrowLeft, Bell, Calendar, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, FileText, Home, LogOut,
  Menu, Mic, MoreHorizontal, Plus, Search, Settings, ShieldCheck, UserRound,
  Users, Video, X, CheckCircle2, Clock3, MapPin, ScanFace,
  Pencil, Trash2, Download, RotateCcw, SlidersHorizontal, XCircle, ClipboardList, CalendarPlus,
} from 'lucide-react'
import { Avatar, Badge, Card, PageIntro, SectionTitle, StatusPill, formatMeetingDate, toDateInputValue, fromDateInputValue, getTodayIsoValue } from './components/ui'
import { mockNotifications } from './lib/mock'
import { registerFaceForMember, getMyFaceRequestStatus, matchFaceOnServer } from './lib/face'
import { getCurrentPosition, calculateDistanceMeters, formatDistance, type GeoCoordinates } from './lib/geo'
import { api, downloadFile } from './lib/api'
import { FaceRegisterCard } from './components/FaceRegisterCard'
import { DocumentLibrary } from './components/DocumentLibrary'
import { DatePicker, TimePicker24h } from './components/DateTimePicker'
import type { Member, Meeting, MeetingStatus, MeetingWindow, ActivityItem, ActivityKind, MinutesSections, AbsenceReport } from './types'
import { AuthProvider, can, useAuth } from './auth'
import { Login } from './components/Login'
import { FirstLoginModal } from './components/FirstLoginModal'
import { AbsenceReports } from './components/AbsenceReports'
import { MemberProfile } from './components/MemberProfile'
import { ProfilePage } from './components/ProfilePage'
import { UserManagement } from './components/UserManagement'
import { AuditLogPage } from './components/AuditLogPage'
import { MyAttendanceHistory } from './components/MyAttendanceHistory'
import { MeetingItemDetail } from './components/MeetingItemDetail'
import { MeetingPlansPage, loadMeetingTemplates } from './components/MeetingPlansPage'
import { AttendanceCameraModal } from './components/AttendanceCameraModal'

interface NavItem { to: string; label: string; icon: typeof Home; end?: boolean; permission: string }
const navItems: NavItem[] = [
  { to: '/', label: 'Tổng quan', icon: Home, end: true, permission: 'dashboard' },
  { to: '/meetings', label: 'Cuộc họp', icon: CalendarDays, permission: 'meetings' },
  { to: '/meeting-plans', label: 'Tạo kiểu cuộc họp', icon: CalendarPlus, permission: 'meeting-plans' },
  { to: '/my-attendance', label: 'Lịch sử điểm danh', icon: ClipboardCheck, permission: 'my-attendance' },
  { to: '/members', label: 'Đảng viên', icon: Users, permission: 'members' },
  { to: '/profile', label: 'Hồ sơ của tôi', icon: UserRound, permission: 'profile' },
  { to: '/users', label: 'Tài khoản', icon: ShieldCheck, permission: 'user-management' },
  { to: '/audit-logs', label: 'Nhật ký hoạt động', icon: ClipboardList, permission: 'audit-log' },
]

function ProtectedApp() {
  const { user } = useAuth()
  if (!user) return <Login />
  return (
    <>
      <Workspace />
      <FirstLoginModal />
    </>
  )
}

function RoleRoute({ permission, children }: { permission: string; children: React.ReactNode }) {
  const { user } = useAuth()
  return user && can(user.role, permission) ? <>{children}</> : <Navigate to="/" replace />
}

function Workspace() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifications, setNotifications] = useState(mockNotifications)
  const [newMeetingOpen, setNewMeetingOpen] = useState(false)
  const [templateForNewMeeting, setTemplateForNewMeeting] = useState<{ title?: string; agenda?: string; location?: string } | null>(null)
  const notifRef = useRef<HTMLDivElement>(null)

  const handleApplyTemplate = (template: { title: string; agenda: string; location: string }) => {
    setTemplateForNewMeeting(template)
    setNewMeetingOpen(true)
  }

  const [meetings, setMeetings] = useState<Meeting[]>([])
  const loadNotifications = () => {
    api<{ notifications: typeof mockNotifications }>('/api/notifications').then(result => {
      if (result.ok && result.data?.notifications) {
        setNotifications(result.data.notifications)
      }
    })
  }

  const loadMeetings = () => {
    api<{ meetings: Meeting[] }>('/api/meetings').then(result => {
      if (result.ok && result.data) {
        setMeetings(result.data.meetings)
        loadNotifications()
      }
    })
  }
  useEffect(() => {
    loadMeetings()
    loadNotifications()
  }, [user])
  const location = useLocation()
  const visibleNav = navItems.filter(item => can(user!.role, item.permission))
  const activeMeetingsCount = meetings.filter(m => m.status === 'upcoming' || m.status === 'live').length

  const hasUnread = notifications.some(n => n.unread)
  const markNotificationsAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, unread: false })))
    api('/api/notifications/mark-read', 'POST')
  }

  // Tự động đóng dropdown thông báo, menu khi bấm chuyển mục khác / đổi trang
  useEffect(() => {
    setNotificationsOpen(false)
    setSidebarOpen(false)
  }, [location.pathname])

  // Đóng khi bấm ra ngoài
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotificationsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('touchstart', handleOutsideClick, { passive: true })
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('touchstart', handleOutsideClick)
    }
  }, [])

  const title =
    location.pathname === '/'
      ? 'Tổng quan'
      : location.pathname === '/my-attendance'
        ? 'Lịch sử điểm danh cá nhân'
        : location.pathname === '/attendance'
          ? ''
          : location.pathname.includes('meeting-plans')
            ? 'Tạo kiểu cuộc họp'
            : location.pathname.includes('members')
              ? 'Đảng viên'
            : location.pathname.includes('documents')
              ? 'Tài liệu sinh hoạt'
              : location.pathname.includes('audit-logs')
                ? 'Nhật ký hoạt động'
                : location.pathname.includes('profile')
                  ? 'Hồ sơ của tôi'
                  : location.pathname.includes('users')
                    ? 'Tài khoản'
                    : 'Cuộc họp'
  const now = new Date()
  const greeting = now.getHours() >= 19 ? 'Chào buổi tối' : now.getHours() >= 13 ? 'Chào buổi chiều' : 'Chào buổi sáng'

  return (
    <div className="relative min-h-screen bg-canvas text-ink">
      {/* Hình nền họa tiết trống đồng mờ */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 lg:left-[260px] bg-cover bg-center bg-no-repeat opacity-10"
        style={{ backgroundImage: "url('/bg-trong-dong.jpg')" }}
      />
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-line bg-white transition-transform duration-300 lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-[92px] items-center gap-3 px-7">
          <div className="brand-logo h-12"><img src="/logo-bua-liem.png" alt="Logo" /></div>
          <button
            type="button"
            aria-label="Đóng menu"
            className="ml-auto rounded-lg p-1.5 text-muted hover:bg-canvas hover:text-navy lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={19} />
          </button>
        </div>
        <div className="mx-5 border-t border-line" />
        <div className="px-4 pt-7">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Không gian làm việc</p>
          <nav className="space-y-1">
            {visibleNav.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} onClick={() => setSidebarOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <Icon size={18} strokeWidth={isActiveIcon(to, location.pathname) ? 2.2 : 1.8} />
                <span>{label}</span>
                {to === '/meetings' && activeMeetingsCount > 0 && (
                  <span className="ml-auto rounded-full bg-red px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {activeMeetingsCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="mt-auto border-t border-line p-4">
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false)
              logout()
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-red transition hover:bg-red-50"
          >
            <LogOut size={18} strokeWidth={1.8} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>
      {sidebarOpen && <button aria-label="Đóng menu" className="fixed inset-0 z-30 bg-white/60 backdrop-blur-sm lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <main className="relative z-10 lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-20 items-center justify-between gap-3 border-b border-line bg-canvas/90 px-5 backdrop-blur-md sm:px-8 lg:px-10">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="Mở menu"
              className="shrink-0 rounded-xl p-2 text-navy hover:bg-white transition lg:hidden"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>
            <div className="flex min-w-0 items-center py-1 pr-2.5" title={user!.name}>
              <span className="truncate text-base sm:text-lg font-semibold text-navy">{user!.name}</span>
            </div>
          </div>

          <div className="relative flex shrink-0 items-center" ref={notifRef}>
            <button
              className="icon-btn !h-11 !w-11"
              onClick={() => {
                const nextState = !notificationsOpen
                setNotificationsOpen(nextState)
                if (nextState) markNotificationsAsRead()
              }}
            >
              <Bell size={23} />
              {hasUnread && <span className="notification-dot" />}
            </button>
            {notificationsOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 sm:hidden"
                  onClick={() => setNotificationsOpen(false)}
                  aria-hidden="true"
                />
                <NotificationPanel
                  notifications={notifications}
                  onMarkRead={markNotificationsAsRead}
                  onClose={() => setNotificationsOpen(false)}
                  onNotificationClick={item => {
                    if (item.type === 'meeting' || item.type === 'approval') {
                      navigate('/meetings')
                    } else if (item.type === 'system') {
                      navigate('/profile')
                    }
                  }}
                />
              </>
            )}
          </div>
        </header>
        <div className="mx-auto max-w-[1440px] px-5 py-7 sm:px-8 lg:px-10">
          <Routes>
            <Route path="/" element={<Dashboard role={user!.role} meetings={meetings} onNewMeeting={() => setNewMeetingOpen(true)} greeting={greeting} />} />
            <Route path="/meetings" element={<RoleRoute permission="meetings"><Meetings meetings={meetings} canCreate={can(user!.role, 'meeting-create')} onNewMeeting={() => setNewMeetingOpen(true)} onRefresh={loadMeetings} /></RoleRoute>} />
            <Route path="/meeting-plans" element={<RoleRoute permission="meeting-plans"><MeetingPlansPage onApplyTemplate={handleApplyTemplate} /></RoleRoute>} />
            <Route path="/attendance" element={<RoleRoute permission="meetings"><Attendance /></RoleRoute>} />
            <Route path="/attendance-history" element={<Navigate to="/meetings" replace />} />
            <Route path="/absences" element={<Navigate to="/meetings" replace />} />
            <Route path="/minutes" element={<Navigate to="/meetings" replace />} />
            <Route path="/my-attendance" element={<RoleRoute permission="my-attendance"><MyAttendanceHistory /></RoleRoute>} />
            <Route path="/members" element={<RoleRoute permission="members"><Members /></RoleRoute>} />
            <Route path="/documents" element={<Navigate to="/meetings" replace />} />
            <Route path="/profile" element={<RoleRoute permission="profile"><ProfilePage user={user!} /></RoleRoute>} />
            <Route path="/users" element={<RoleRoute permission="user-management"><UserManagement /></RoleRoute>} />
            <Route path="/audit-logs" element={<RoleRoute permission="audit-log"><AuditLogPage /></RoleRoute>} />
            <Route path="*" element={<Dashboard role={user!.role} meetings={meetings} onNewMeeting={() => setNewMeetingOpen(true)} greeting={greeting} />} />
          </Routes>
        </div>
      </main>
      {newMeetingOpen && (
        <NewMeetingModal
          initialData={templateForNewMeeting ?? undefined}
          onClose={() => {
            setNewMeetingOpen(false)
            setTemplateForNewMeeting(null)
          }}
          onCreate={() => {
            loadMeetings()
            setNewMeetingOpen(false)
            setTemplateForNewMeeting(null)
          }}
        />
      )}
    </div>
  )
}

function isActiveIcon(to: string, pathname: string) { return to === '/' ? pathname === '/' : pathname.startsWith(to) }

function NotificationPanel({
  notifications,
  onMarkRead,
  onClose,
  onNotificationClick,
}: {
  notifications: typeof mockNotifications
  onMarkRead: () => void
  onClose: () => void
  onNotificationClick: (item: (typeof mockNotifications)[0]) => void
}) {
  const unreadCount = notifications.filter(n => n.unread).length

  return (
    <div className="fixed inset-x-3 top-[74px] z-50 flex max-h-[80vh] flex-col rounded-2xl border border-line bg-white p-3 shadow-xl animate-in sm:absolute sm:inset-auto sm:right-0 sm:top-12 sm:w-[360px] sm:max-h-[460px]">
      <div className="flex items-center justify-between border-b border-line/60 px-2 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-navy">Thông báo</span>
          {unreadCount > 0 && (
            <span className="rounded-full bg-red/10 px-2 py-0.5 text-[10px] font-bold text-red">
              {unreadCount} mới
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              className="text-xs font-medium text-red hover:underline active:opacity-70"
              onClick={onMarkRead}
            >
              Đánh dấu đã đọc
            </button>
          )}
          <button
            type="button"
            className="rounded-lg p-1 text-muted hover:bg-canvas hover:text-navy active:bg-slate-100 transition"
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto pt-2 space-y-1.5 touch-pan-y overscroll-contain">
        {notifications.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">Không có thông báo mới</p>
        ) : (
          notifications.map(n => (
            <div
              key={n.id}
              onClick={() => {
                onNotificationClick(n)
                onClose()
              }}
              role="button"
              tabIndex={0}
              className={`flex cursor-pointer items-start gap-3 rounded-xl p-2.5 transition hover:bg-canvas active:bg-slate-100 ${
                n.unread ? 'bg-red/[.04] border border-red/10' : 'border border-transparent'
              }`}
            >
              <div className="mt-0.5 rounded-lg bg-navy/5 p-2 text-navy shrink-0">
                {n.type === 'meeting' ? <CalendarDays size={16} /> : n.type === 'approval' ? <FileText size={16} /> : <ShieldCheck size={16} />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs font-semibold text-navy truncate">{n.title}</p>
                  {n.unread && <span className="h-1.5 w-1.5 rounded-full bg-red shrink-0" />}
                </div>
                <p className="mt-0.5 text-[11px] leading-4 text-muted line-clamp-2">{n.description}</p>
                <p className="mt-1 text-[10px] text-muted">{n.time}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function meetingDateKey(dateStr?: string): string | null {
  if (!dateStr) return null
  const clean = dateStr.trim()
  if (clean.includes('/')) {
    const [d, m, y] = clean.split('/')
    if (d && m && y) return `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  } else if (clean.includes('-')) {
    const [y, m, d] = clean.split('-')
    if (y && m && d) return `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  return null
}

function Dashboard({ role, meetings, onNewMeeting }: { role: import('./types').Role; meetings: Meeting[]; onNewMeeting: () => void; greeting: string }) {
  const navigate = useNavigate()
  const [stats, setStats] = useState<{ meetingsThisMonth: number; attendanceRate: number; membersTotal: number; faceRegistered: number; minutesPending: number; recordingsQueued: number } | null>(null)

  useEffect(() => {
    if (role === 'member') return
    api<{ meetingsThisMonth: number; attendanceRate: number; membersTotal: number; faceRegistered: number; minutesPending: number; recordingsQueued: number }>('/api/dashboard/stats').then(result => { if (result.ok && result.data) setStats(result.data) })
  }, [role])

  const weekDays = useMemo(() => {
    const now = new Date()
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const dayOfWeek = now.getDay()
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayOffset)
    const labels = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN']
    const shortLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

    const countsByDate = new Map<string, number>()
    for (const m of meetings) {
      const key = meetingDateKey(m.date)
      if (key) countsByDate.set(key, (countsByDate.get(key) ?? 0) + 1)
    }

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const count = countsByDate.get(key) ?? 0
      return {
        key,
        label: labels[i],
        shortLabel: shortLabels[i],
        dateText: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`,
        count,
        isToday: key === todayKey,
      }
    })
  }, [meetings])

  const recentMeetings = meetings
    .filter(m => m.status === 'live' || m.status === 'upcoming')
    .slice(0, 5)

  return (
    <div className="animate-in space-y-7">
      {/* Lịch cuộc họp trong tuần (Thứ 2 - Chủ nhật) */}
      <div className="grid grid-cols-7 gap-2 sm:gap-4 py-1">
        {weekDays.map(day => {
          const hasMeetings = day.count > 0
          return (
            <div
              key={day.key}
              title={`${day.label} (${day.dateText}): ${day.count} cuộc họp`}
              className="flex flex-col items-center gap-2"
            >
              <div
                className={`relative flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full ${
                  hasMeetings ? 'bg-red-50/70' : 'bg-white'
                }`}
              >
                <svg viewBox="0 0 44 44" className="absolute inset-0 h-full w-full -rotate-90">
                  <circle
                    cx="22"
                    cy="22"
                    r="19.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    className="text-line"
                  />
                  {hasMeetings && (
                    <circle
                      cx="22"
                      cy="22"
                      r="19.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeDasharray="122.5 122.5"
                      className="text-red"
                    />
                  )}
                </svg>
                <span
                  className={`relative z-10 text-sm sm:text-base font-bold ${
                    hasMeetings ? 'text-red' : 'text-muted'
                  }`}
                >
                  {day.count}
                </span>
              </div>
              <span
                className={`text-[11px] sm:text-xs tracking-tight ${
                  hasMeetings ? 'font-semibold text-red' : 'font-medium text-muted'
                }`}
              >
                <span className="sm:hidden">{day.shortLabel}</span>
                <span className="hidden sm:inline">{day.label}</span>
              </span>
            </div>
          )
        })}
      </div>

      {/* Thanh tạo cuộc họp nhanh */}
      {can(role, 'meeting-create') && (
        <button
          type="button"
          onClick={onNewMeeting}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-red/20 bg-white px-4 py-3.5 text-left shadow-xs transition hover:border-red/50 hover:bg-red-50/40"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red text-white shadow-sm">
              <CalendarPlus size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-navy">Tạo cuộc họp mới</p>
              <p className="text-[11px] text-muted truncate">Lên lịch họp, địa điểm và mở điểm danh</p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-red px-3 py-1.5 text-xs font-semibold text-white shadow-xs">
            <Plus size={14} /> Tạo mới
          </span>
        </button>
      )}

      {/* Cuộc họp gần đây chuyển lên đầu */}
      <section>
        <SectionTitle title="Cuộc họp gần đây" />
        <div className="space-y-3">
          {recentMeetings.length ? (
            recentMeetings.map(meeting => (
              <MeetingRow
                key={meeting.id}
                meeting={meeting}
                onClick={() => navigate('/meetings')}
              />
            ))
          ) : (
            <Card className="p-8 text-center text-xs text-muted">Hiện không có cuộc họp nào đang diễn ra hoặc sắp diễn ra.</Card>
          )}
        </div>
      </section>

      {/* Thống kê tổng quan */}
      {role !== 'member' && (
        <section className="pt-2">
          <SectionTitle title="Thống kê tổng quan" />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard
              label="Cuộc họp tháng này"
              value={String(stats?.meetingsThisMonth ?? 0)}
              sub="Trong tháng hiện tại"
              icon={<CalendarDays size={18} />}
              tone="navy"
              onClick={() => navigate('/meetings')}
            />
            <StatCard
              label="Tỷ lệ tham dự"
              value={`${(stats?.attendanceRate ?? 0).toLocaleString('vi-VN')}%`}
              sub="Trên tổng đảng viên"
              icon={<ClipboardCheck size={18} />}
              tone="green"
              progress={stats?.attendanceRate ?? 0}
            />
            <StatCard
              label="Đảng viên"
              value={String(stats?.membersTotal ?? 0)}
              sub={`${stats?.faceRegistered ?? 0} đã đăng ký khuôn mặt`}
              icon={<Users size={18} />}
              tone="gold"
              progress={stats?.membersTotal ? Math.round((stats.faceRegistered / stats.membersTotal) * 100) : 0}
              onClick={() => navigate('/members')}
            />
            <StatCard
              label="Biên bản chờ xử lý"
              value={String(stats?.minutesPending ?? 0)}
              sub={`${stats?.recordingsQueued ?? 0} ghi âm đang hàng đợi`}
              icon={<FileText size={18} />}
              tone={stats?.minutesPending ? 'red' : 'navy'}
            />
          </div>
        </section>
      )}
    </div>
  )
}

function StatCard({
  label,
  value,
  sub,
  icon,
  tone,
  progress,
  onClick,
}: {
  label: string
  value: string
  sub: string
  icon: React.ReactNode
  tone: string
  progress?: number
  onClick?: () => void
}) {
  const iconTone =
    tone === 'navy'
      ? 'bg-navy text-white'
      : tone === 'green'
        ? 'bg-emerald-50 text-emerald-600'
        : tone === 'gold'
          ? 'bg-gold/15 text-gold'
          : 'bg-red-50 text-red'
  const barTone =
    tone === 'green'
      ? 'bg-emerald-500'
      : tone === 'gold'
        ? 'bg-gold'
        : tone === 'red'
          ? 'bg-red'
          : 'bg-navy'

  return (
    <Card
      onClick={onClick}
      className={`relative flex flex-col justify-between overflow-hidden p-3.5 sm:p-5 ${
        onClick ? 'cursor-pointer transition hover:shadow-float' : ''
      }`}
    >
      <div>
        <div className={`mb-3 sm:mb-4 flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl ${iconTone}`}>
          {icon}
        </div>
        <p className="text-[11px] sm:text-xs text-muted line-clamp-1">{label}</p>
        <p className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-ink">{value}</p>
      </div>
      <div className="mt-2.5">
        {typeof progress === 'number' && (
          <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-canvas">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barTone}`}
              style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
            />
          </div>
        )}
        <p className={`text-[10px] sm:text-[11px] leading-snug ${tone === 'red' ? 'text-red' : 'text-muted'}`}>
          {sub}
        </p>
      </div>
      <div className="pointer-events-none absolute -right-5 -top-5 h-20 w-20 rounded-full border-[12px] border-ink/[.025]" />
    </Card>
  )
}
function MeetingRow({ meeting, onClick }: { meeting: Meeting; onClick: () => void }) {
  return (
    <Card onClick={onClick} className="p-4 transition hover:shadow-float cursor-pointer">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-navy">{meeting.title}</h3>
            {meeting.status === 'live' && <Badge tone="red" className="border-2 border-red/40 bg-red-100 px-3 py-1.5 font-bold shadow-sm shadow-red/20 animate-pulse"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-red" />Đang diễn ra</Badge>}
            {meeting.status === 'upcoming' && <Badge tone="gold" className="border-2 border-gold/50 bg-gold/20 px-3 py-1.5 font-bold shadow-sm shadow-gold/20"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-gold" />Sắp diễn ra</Badge>}
            {meeting.status === 'completed' && <Badge tone="emerald" className="opacity-80">Đã kết thúc</Badge>}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
            <span className="font-semibold text-navy flex items-center">
              <Calendar size={13} className="mr-1.5 text-red shrink-0" />
              {formatMeetingDate(meeting.date)}
            </span>
            <span className="flex items-center">
              <Clock3 size={13} className="mr-1 text-muted shrink-0" />
              {meeting.time}{meeting.endTime ? ` - ${meeting.endTime}` : ''}
            </span>
            <span className="flex items-center">
              <MapPin size={13} className="mr-1 text-muted shrink-0" />
              {meeting.location}
            </span>
          </div>
        </div>
        <ChevronRight size={17} className="shrink-0 text-muted mt-1" />
      </div>
    </Card>
  )
}

function parseMeetingMonthYear(dateStr?: string): { month: number; year: number; key: string; label: string } | null {
  if (!dateStr) return null
  const clean = dateStr.trim()
  if (clean.includes('/')) {
    const [, m, y] = clean.split('/')
    if (m && y) {
      const month = parseInt(m, 10)
      const year = parseInt(y, 10)
      if (!isNaN(month) && !isNaN(year)) {
        return { month, year, key: `${month.toString().padStart(2, '0')}/${year}`, label: `Tháng ${month}/${year}` }
      }
    }
  } else if (clean.includes('-')) {
    const [y, m] = clean.split('-')
    if (y && m) {
      const month = parseInt(m, 10)
      const year = parseInt(y, 10)
      if (!isNaN(month) && !isNaN(year)) {
        return { month, year, key: `${month.toString().padStart(2, '0')}/${year}`, label: `Tháng ${month}/${year}` }
      }
    }
  }
  return null
}

function parseMeetingTimestamp(dateStr?: string, timeStr?: string): number {
  if (!dateStr) return 0
  let day = 1, month = 1, year = 2026
  if (dateStr.includes('/')) {
    const [d, m, y] = dateStr.split('/')
    day = parseInt(d || '1', 10)
    month = parseInt(m || '1', 10)
    year = parseInt(y || '2026', 10)
  } else if (dateStr.includes('-')) {
    const [y, m, d] = dateStr.split('-')
    year = parseInt(y || '2026', 10)
    month = parseInt(m || '1', 10)
    day = parseInt(d || '1', 10)
  }
  let hour = 8, min = 0
  if (timeStr && timeStr.includes(':')) {
    const [h, mi] = timeStr.split(':')
    hour = parseInt(h || '0', 10)
    min = parseInt(mi || '0', 10)
  }
  return new Date(year, month - 1, day, hour, min).getTime()
}

function getMeetingIsoDate(dateStr?: string): string | null {
  if (!dateStr) return null
  const clean = dateStr.trim()
  if (clean.includes('/')) {
    const parts = clean.split('/')
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      const d = parts[0]
      const m = parts[1]
      const y = parts[2]
      return `${y.padStart(4, '2026')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
    }
  } else if (clean.includes('-')) {
    const parts = clean.split('-')
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      const y = parts[0]
      const m = parts[1]
      const d = parts[2]
      return `${y.padStart(4, '2026')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
    }
  }
  return null
}

function Meetings({
  meetings,
  canCreate,
  onNewMeeting,
  onRefresh,
}: {
  meetings: Meeting[]
  canCreate: boolean
  onNewMeeting: () => void
  onRefresh: () => void
}) {
  const { user } = useAuth()
  const isMember = user?.role === 'member'
  const navigate = useNavigate()

  // State cho bộ lọc & tìm kiếm
  const [filter, setFilter] = useState<'all' | MeetingStatus>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [filterMenuOpen, setFilterMenuOpen] = useState(false)
  const filterMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false)
      }
    }
    if (filterMenuOpen) {
      document.addEventListener('mousedown', handleOutside)
      document.addEventListener('touchstart', handleOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
    }
  }, [filterMenuOpen])

  const [currentPage, setCurrentPage] = useState(1)
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null)
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null)
  const [attendanceCameraMeeting, setAttendanceCameraMeeting] = useState<Meeting | null>(null)
  const [attendanceNotice, setAttendanceNotice] = useState<{
    type: 'early' | 'late'
    meeting: Meeting
    message: string
  } | null>(null)
  const [lateReason, setLateReason] = useState('')
  const [submittingLateReason, setSubmittingLateReason] = useState(false)
  const [lateReasonSuccess, setLateReasonSuccess] = useState(false)

  // Số lượng cuộc họp theo từng trạng thái
  const statusCounts = useMemo(() => ({
    all: meetings.length,
    upcoming: meetings.filter(m => m.status === 'upcoming').length,
    live: meetings.filter(m => m.status === 'live').length,
    completed: meetings.filter(m => m.status === 'completed').length,
  }), [meetings])

  // Lọc và sắp xếp cuộc họp (mặc định mới nhất trước)
  const shown = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return meetings
      .filter(m => {
        if (filter !== 'all' && m.status !== filter) return false
        if (q) {
          const text = [m.title, m.location, m.chair, m.agenda, m.date].filter(Boolean).join(' ').toLowerCase()
          if (!text.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => {
        const timeA = parseMeetingTimestamp(a.date, a.time)
        const timeB = parseMeetingTimestamp(b.date, b.time)
        return timeB - timeA
      })
  }, [meetings, filter, searchQuery])

  const hasActiveFilter = searchQuery.trim() !== '' || filter !== 'all'

  const handleResetFilters = () => {
    setSearchQuery('')
    setFilter('all')
    setCurrentPage(1)
  }

  const ITEMS_PER_PAGE = 5
  const totalPages = Math.max(1, Math.ceil(shown.length / ITEMS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedMeetings = shown.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE)
  const selectedMeeting = selectedMeetingId ? meetings.find(m => m.id === selectedMeetingId) || null : null

  const handleDelete = async (m: Meeting) => {
    if (!window.confirm(`Xác nhận xóa cuộc họp "${m.title}"?\nLưu ý: Mọi dữ liệu điểm danh, lời mời và biên bản của cuộc họp này sẽ bị xóa.`)) {
      return
    }
    const result = await api(`/api/meetings/${m.id}`, 'DELETE')
    if (result.ok) {
      if (selectedMeetingId === m.id) setSelectedMeetingId(null)
      onRefresh()
    } else {
      window.alert(result.error ?? 'Không thể xóa cuộc họp.')
    }
  }

  const handleStartMeeting = async (m: Meeting) => {
    const result = await api(`/api/meetings/${m.id}/start`, 'POST')
    if (result.ok) {
      onRefresh()
      navigate(`/attendance?meetingId=${m.id}`)
    } else {
      window.alert(result.error ?? 'Không thể bắt đầu cuộc họp.')
    }
  }

  const handleEndMeeting = async (m: Meeting) => {
    if (!window.confirm(`Xác nhận kết thúc cuộc họp "${m.title}"?`)) return
    const result = await api(`/api/meetings/${m.id}/end`, 'POST')
    if (result.ok) {
      onRefresh()
    } else {
      window.alert(result.error ?? 'Không thể kết thúc cuộc họp.')
    }
  }

  const handleAttendanceClick = (m: Meeting) => {
    const win = m.window
    const isOpen = win ? win.status === 'open' : m.status === 'live'
    const isNotOpen = win ? win.status === 'not-open' : m.status === 'upcoming'

    if (isOpen) {
      setAttendanceCameraMeeting(m)
      return
    }

    if (isNotOpen) {
      const openTimeStr = win?.opensAt
        ? new Date(win.opensAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
        : m.time
      setAttendanceNotice({
        type: 'early',
        meeting: m,
        message: `Chưa tới giờ điểm danh cho cuộc họp "${m.title}".\nKhung giờ điểm danh mở từ 15 phút trước giờ bắt đầu (lúc ${openTimeStr}). Đồng chí vui lòng quay lại đúng giờ!`,
      })
      setLateReason('')
      setLateReasonSuccess(false)
      return
    }

    // Closed / completed
    const closeTimeStr = win?.closesAt
      ? new Date(win.closesAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      : '15 phút sau giờ bắt đầu'
    setAttendanceNotice({
      type: 'late',
      meeting: m,
      message: `Cuộc họp "${m.title}" đã quá thời gian điểm danh (đã kết thúc tiếp nhận lúc ${closeTimeStr}).\nĐồng chí vui lòng trình bày lý do vắng mặt hoặc đến muộn để Ban Chi bộ xem xét:`,
    })
    setLateReason('')
    setLateReasonSuccess(false)
  }

  const handleSubmitLateReason = async () => {
    if (!attendanceNotice || !lateReason.trim()) return
    setSubmittingLateReason(true)
    const result = await api('/api/absences/report', 'POST', {
      meetingId: attendanceNotice.meeting.id,
      reason: lateReason.trim(),
    })
    setSubmittingLateReason(false)
    if (result.ok) {
      setLateReasonSuccess(true)
    } else {
      window.alert(result.error ?? 'Không thể gửi lý do. Vui lòng thử lại.')
    }
  }

  // If a meeting is selected, display the dedicated meeting detail window
  if (selectedMeeting) {
    return (
      <div className="animate-in space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between border-b border-line pb-5">
          <div>
            <button
              type="button"
              onClick={() => setSelectedMeetingId(null)}
              className="mb-2.5 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-muted hover:text-navy hover:bg-white border border-transparent hover:border-line transition"
            >
              <ArrowLeft size={15} /> Quay lại danh sách cuộc họp
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-navy sm:text-2xl">{selectedMeeting.title}</h2>
              <MeetingStatus status={selectedMeeting.status} />
              {selectedMeeting.hasMinutes && <Badge tone="emerald">Có biên bản</Badge>}
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
              <span className="font-semibold text-navy flex items-center">
                <Calendar size={13} className="mr-1.5 text-red shrink-0" />
                {formatMeetingDate(selectedMeeting.date)}
              </span>
              <span className="flex items-center">
                <Clock3 size={13} className="mr-1 text-muted shrink-0" />
                {selectedMeeting.time}{selectedMeeting.endTime ? ` - ${selectedMeeting.endTime}` : ''}
              </span>
              <span className="flex items-center">
                <MapPin size={13} className="mr-1 text-muted shrink-0" />
                {selectedMeeting.location}
              </span>
              <span>
                Chủ trì: <strong className="font-medium text-navy">{selectedMeeting.chair}</strong>
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 sm:pt-0">
            {canCreate && selectedMeeting.status === 'upcoming' && (
              <button
                type="button"
                onClick={() => handleStartMeeting(selectedMeeting)}
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
              >
                Bắt đầu họp
              </button>
            )}
            {canCreate && selectedMeeting.status === 'live' && (
              <button
                type="button"
                onClick={() => handleEndMeeting(selectedMeeting)}
                className="rounded-xl border border-red/30 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red hover:bg-red-100 transition"
              >
                Kết thúc cuộc họp
              </button>
            )}
            {selectedMeeting.status === 'live' && (
              <button
                type="button"
                onClick={() => setAttendanceCameraMeeting(selectedMeeting)}
                className="primary-btn text-xs py-1.5 px-3"
              >
                <ScanFace size={13} /> Mở camera điểm danh
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={() => setEditingMeeting(selectedMeeting)}
                className="secondary-btn text-xs py-1.5 px-2.5 text-navy hover:text-red hover:bg-white"
                title="Chỉnh sửa cuộc họp"
              >
                <Pencil size={14} /> Chỉnh sửa
              </button>
            )}
          </div>
        </div>

        <MeetingItemDetail
          meeting={selectedMeeting}
          canManage={canCreate}
          isMember={isMember}
          onMeetingUpdated={onRefresh}
        />

        {editingMeeting && (
          <EditMeetingModal
            meeting={editingMeeting}
            onClose={() => setEditingMeeting(null)}
            onUpdated={() => {
              onRefresh()
              setEditingMeeting(null)
            }}
          />
        )}
        {attendanceCameraMeeting && (
          <AttendanceCameraModal
            meeting={attendanceCameraMeeting}
            onClose={() => setAttendanceCameraMeeting(null)}
            onAttended={onRefresh}
          />
        )}
      </div>
    )
  }

  return (
    <div className="animate-in">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-navy">Quản lý cuộc họp</h2>
        {canCreate && (
          <button type="button" onClick={onNewMeeting} className="primary-btn text-xs">
            <Plus size={16} /> Tạo cuộc họp
          </button>
        )}
      </div>
      {/* Thanh tìm kiếm & bộ lọc cuộc họp */}
      <div className="mb-5 rounded-2xl border border-line bg-white p-3 sm:p-3.5 shadow-xs">
        <div className="flex flex-row gap-2 items-center">
          {/* Ô tìm kiếm từ khóa */}
          <div className="relative flex-1 min-w-0">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              placeholder="Tìm theo tên cuộc họp, người chủ trì, địa điểm..."
              className="form-input !mt-0 pl-10 pr-9 text-xs sm:text-sm w-full bg-canvas/40 focus:bg-white h-[40px] rounded-xl"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setCurrentPage(1)
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-navy transition p-1"
                title="Xóa tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Nút biểu tượng lọc sổ xuống 3 trạng thái */}
          <div className="relative shrink-0" ref={filterMenuRef}>
            <button
              type="button"
              onClick={() => setFilterMenuOpen(prev => !prev)}
              className={`relative flex h-[40px] w-[40px] items-center justify-center rounded-xl border transition cursor-pointer ${
                filter !== 'all'
                  ? 'border-red/40 bg-red-50 text-red ring-1 ring-red/20'
                  : 'border-line bg-canvas/40 text-slate-700 hover:bg-canvas/70 hover:text-navy'
              }`}
              title="Lọc theo trạng thái"
              aria-label="Lọc theo trạng thái"
            >
              <SlidersHorizontal size={17} />
              {filter !== 'all' && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red" />
              )}
            </button>

            {filterMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-2xl border border-line bg-white p-1.5 shadow-xl">
                {(
                  [
                    {
                      key: 'upcoming' as const,
                      label: 'Sắp diễn ra',
                      dotClass: 'bg-gold',
                      activeClass: 'bg-gold/15 text-amber-800 font-semibold',
                    },
                    {
                      key: 'live' as const,
                      label: 'Đang diễn ra',
                      dotClass: 'bg-red',
                      activeClass: 'bg-red-50 text-red font-semibold',
                    },
                    {
                      key: 'completed' as const,
                      label: 'Đã kết thúc',
                      dotClass: 'bg-emerald-500',
                      activeClass: 'bg-emerald-50 text-emerald-700 font-semibold',
                    },
                  ]
                ).map(item => {
                  const active = filter === item.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setFilter(prev => (prev === item.key ? 'all' : item.key))
                        setCurrentPage(1)
                        setFilterMenuOpen(false)
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs transition cursor-pointer ${
                        active ? item.activeClass : 'text-slate-700 hover:bg-canvas/70 hover:text-navy'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${item.dotClass}`} />
                        <span>{item.label}</span>
                      </span>
                      <span className={`text-[11px] ${active ? 'opacity-90' : 'text-muted'}`}>
                        {statusCounts[item.key]}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hiển thị số lượng tìm kiếm khi có bộ lọc */}
      {hasActiveFilter && (
        <p className="mb-3 text-xs text-muted flex items-center gap-1.5">
          <span>Tìm thấy <strong className="text-navy font-semibold">{shown.length}</strong> cuộc họp phù hợp</span>
          {searchQuery && (
            <span>với từ khóa <strong className="text-red">"{searchQuery}"</strong></span>
          )}
        </p>
      )}

      <div className="space-y-3">
        {paginatedMeetings.map(m => (
          <MeetingCard
            key={m.id}
            meeting={m}
            canManage={canCreate}
            isMember={isMember}
            onSelect={() => setSelectedMeetingId(m.id)}
            onEdit={() => setEditingMeeting(m)}
            onDelete={() => handleDelete(m)}
            onRefresh={onRefresh}
            onAttendance={() => handleAttendanceClick(m)}
          />
        ))}
        {shown.length === 0 && (
          <Card className="p-10 text-center text-xs">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-canvas text-muted">
              <Search size={22} />
            </div>
            <p className="font-semibold text-navy text-sm">Không tìm thấy cuộc họp nào</p>
            <p className="mt-1 text-muted max-w-sm mx-auto">
              {hasActiveFilter
                ? 'Không có cuộc họp nào khớp với tiêu chí tìm kiếm hoặc bộ lọc hiện tại của đồng chí.'
                : 'Chưa có cuộc họp nào trong hệ thống.'}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="secondary-btn mt-4 inline-flex items-center gap-1.5 mx-auto"
              >
                <RotateCcw size={14} /> Xóa bộ lọc để xem tất cả
              </button>
            )}
          </Card>
        )}
      </div>

      {/* Phân trang: hiển thị 5 cuộc họp mỗi trang */}
      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center border-t border-line/70 pt-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-muted hover:border-red hover:text-red disabled:opacity-40 disabled:hover:border-line disabled:hover:text-muted transition"
              title="Trang trước"
            >
              <ChevronLeft size={16} />
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                className={`flex h-8 min-w-[32px] px-2.5 items-center justify-center rounded-lg text-xs font-semibold transition ${
                  safePage === page
                    ? 'bg-red text-white shadow-sm'
                    : 'border border-line bg-white text-ink hover:border-red hover:text-red hover:bg-red-50/30'
                }`}
              >
                {page}
              </button>
            ))}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-muted hover:border-red hover:text-red disabled:opacity-40 disabled:hover:border-line disabled:hover:text-muted transition"
              title="Trang sau"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {attendanceNotice && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm animate-in">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-line">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-center gap-2.5">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  attendanceNotice.type === 'early' ? 'bg-amber-100 text-amber-800' : 'bg-red-50 text-red'
                }`}>
                  {attendanceNotice.type === 'early' ? <Clock3 size={20} /> : <AlertCircle size={20} />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-navy">
                    {attendanceNotice.type === 'early' ? 'Chưa tới giờ điểm danh' : 'Quá giờ điểm danh'}
                  </h3>
                  <p className="text-xs text-muted font-medium line-clamp-1">{attendanceNotice.meeting.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setAttendanceNotice(null); setLateReason(''); setLateReasonSuccess(false) }}
                className="rounded-lg p-1 text-muted hover:bg-canvas hover:text-ink"
              >
                <X size={18} />
              </button>
            </div>

            <div className="py-4 space-y-3">
              <p className="text-xs leading-relaxed text-ink/80 whitespace-pre-line">
                {attendanceNotice.message}
              </p>

              {attendanceNotice.type === 'late' && (
                lateReasonSuccess ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    <span>Đã gửi lý do vắng / muộn thành công. Ban Chi bộ sẽ xem xét và phản hồi.</span>
                  </div>
                ) : (
                  <div className="space-y-2 pt-1">
                    <label className="text-xs font-semibold text-navy">Trình bày lý do vắng mặt / đến muộn:</label>
                    <textarea
                      value={lateReason}
                      onChange={e => setLateReason(e.target.value)}
                      placeholder="Nhập lý do cụ thể (ví dụ: bận công tác đột xuất, lý do sức khỏe, sự cố giao thông...)"
                      rows={3}
                      className="w-full rounded-xl border border-line p-3 text-xs focus:border-red focus:outline-none"
                    />
                  </div>
                )
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-3">
              {attendanceNotice.type === 'early' ? (
                <button
                  type="button"
                  onClick={() => setAttendanceNotice(null)}
                  className="primary-btn text-xs py-2 px-4"
                >
                  Đã hiểu
                </button>
              ) : lateReasonSuccess ? (
                <button
                  type="button"
                  onClick={() => { setAttendanceNotice(null); setLateReason(''); setLateReasonSuccess(false) }}
                  className="secondary-btn text-xs py-2 px-4"
                >
                  Đóng
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => { setAttendanceNotice(null); setLateReason(''); setLateReasonSuccess(false) }}
                    className="secondary-btn text-xs py-2 px-3.5"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={submittingLateReason || !lateReason.trim()}
                    onClick={handleSubmitLateReason}
                    className="primary-btn text-xs py-2 px-4 disabled:opacity-50"
                  >
                    {submittingLateReason ? 'Đang gửi...' : 'Gửi lý do vắng / muộn'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {editingMeeting && (
        <EditMeetingModal
          meeting={editingMeeting}
          onClose={() => setEditingMeeting(null)}
          onUpdated={() => {
            onRefresh()
            setEditingMeeting(null)
          }}
        />
      )}
      {attendanceCameraMeeting && (
        <AttendanceCameraModal
          meeting={attendanceCameraMeeting}
          onClose={() => setAttendanceCameraMeeting(null)}
          onAttended={onRefresh}
        />
      )}
    </div>
  )
}

function MeetingCard({
  meeting,
  canManage,
  isMember,
  onSelect,
  onEdit,
  onDelete,
  onRefresh,
  onAttendance,
}: {
  meeting: Meeting
  canManage: boolean
  isMember?: boolean
  onSelect: () => void
  onEdit?: () => void
  onDelete?: () => void
  onRefresh?: () => void
  onAttendance?: () => void
}) {
  const navigate = useNavigate()

  const win = meeting.window
  const isOpen = win ? win.status === 'open' : meeting.status === 'live'
  const isNotOpen = win ? win.status === 'not-open' : meeting.status === 'upcoming'

  const handleEndMeeting = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.confirm(`Xác nhận kết thúc cuộc họp "${meeting.title}"?`)) return
    const result = await api(`/api/meetings/${meeting.id}/end`, 'POST')
    if (result.ok) {
      onRefresh?.()
    } else {
      window.alert(result.error ?? 'Không thể kết thúc cuộc họp.')
    }
  }

  const handleStartMeeting = async (e: React.MouseEvent) => {
    e.stopPropagation()
    const result = await api(`/api/meetings/${meeting.id}/start`, 'POST')
    if (result.ok) {
      onRefresh?.()
      navigate(`/attendance?meetingId=${meeting.id}`)
    } else {
      window.alert(result.error ?? 'Không thể bắt đầu cuộc họp.')
    }
  }

  return (
    <Card className="p-5 transition hover:shadow-float group cursor-pointer">
      <div
        className="flex flex-col gap-4 md:flex-row md:items-center select-none"
        onClick={onSelect}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-navy group-hover:text-red transition">{meeting.title}</h3>
            <MeetingStatus status={meeting.status} />
            {meeting.hasMinutes && <Badge tone="emerald">Có biên bản</Badge>}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted">
            <span className="font-semibold text-navy flex items-center">
              <Calendar size={13} className="mr-1.5 text-red shrink-0" />
              {formatMeetingDate(meeting.date)}
            </span>
            <span className="flex items-center">
              <Clock3 size={13} className="mr-1 text-muted shrink-0" />
              {meeting.time}{meeting.endTime ? ` - ${meeting.endTime}` : ''}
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

        <div
          className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 md:justify-end border-t border-line/60 md:border-0"
          onClick={e => e.stopPropagation()}
        >
          <div className="mr-2 text-right hidden sm:block">
            <p className="text-xs font-semibold">{meeting.presentCount}/{meeting.attendeeCount}</p>
            <p className="text-[10px] text-muted">đã điểm danh</p>
          </div>

          {/* Điểm danh button with 3 states */}
          {isOpen ? (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation()
                onAttendance?.()
              }}
              className="primary-btn text-xs py-1.5 px-3 flex items-center gap-1.5"
              title="Điểm danh cuộc họp (Đang mở)"
            >
              <ScanFace size={13} /> Điểm danh ngay
            </button>
          ) : isNotOpen ? (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation()
                onAttendance?.()
              }}
              className="rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition flex items-center gap-1.5"
              title="Chưa tới giờ điểm danh"
            >
              <Clock3 size={13} /> Điểm danh
            </button>
          ) : (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation()
                onAttendance?.()
              }}
              className="rounded-xl border border-red/30 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red hover:bg-red-100 transition flex items-center gap-1.5"
              title="Quá giờ điểm danh - Báo vắng/muộn"
            >
              <AlertCircle size={13} /> Điểm danh
            </button>
          )}

          <button
            type="button"
            onClick={onSelect}
            className="secondary-btn text-xs py-1.5 px-3 transition hover:bg-navy/10 font-medium"
            title="Xem chi tiết cuộc họp"
          >
            <span>Chi tiết</span>
            <ChevronRight size={14} />
          </button>

          {canManage && meeting.status === 'upcoming' && (
            <button
              type="button"
              onClick={handleStartMeeting}
              title="Bắt đầu cuộc họp"
              className="rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
            >
              Bắt đầu họp
            </button>
          )}
          {canManage && meeting.status === 'live' && (
            <button
              type="button"
              onClick={handleEndMeeting}
              title="Kết thúc cuộc họp"
              className="rounded-xl border border-red/30 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red hover:bg-red-100 transition"
            >
              Kết thúc
            </button>
          )}
          {canManage && (
            <>
              <button
                type="button"
                onClick={onEdit}
                title="Chỉnh sửa cuộc họp"
                className="secondary-btn text-xs py-1.5 px-2.5 text-navy hover:text-red hover:bg-navy/5"
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                onClick={onDelete}
                title="Xóa cuộc họp"
                className="secondary-btn text-xs py-1.5 px-2.5 text-red/70 hover:text-red hover:bg-red-50"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>
    </Card>
  )
}

function EditMeetingModal({
  meeting,
  onClose,
  onUpdated,
}: {
  meeting: Meeting
  onClose: () => void
  onUpdated: (m: Meeting) => void
}) {
  const [title, setTitle] = useState(meeting.title)
  const [date, setDate] = useState(meeting.date || '')
  const [time, setTime] = useState(meeting.time || '08:00')
  const [endTime, setEndTime] = useState(meeting.endTime || '')
  const [location, setLocation] = useState(meeting.location)
  const [chair, setChair] = useState(meeting.chair)
  const [agenda, setAgenda] = useState(meeting.agenda ?? '')
  const [status, setStatus] = useState<MeetingStatus>(meeting.status)
  const [requireGps, setRequireGps] = useState(meeting.requireGps ?? true)
  const [lat, setLat] = useState(meeting.lat != null ? String(meeting.lat) : '')
  const [lng, setLng] = useState(meeting.lng != null ? String(meeting.lng) : '')
  const [radiusMeters, setRadiusMeters] = useState(meeting.radiusMeters ?? 200)
  const [locating, setLocating] = useState(false)
  const [locatingMsg, setLocatingMsg] = useState('')
  const [saving, setSaving] = useState(false)

  const handleGetCurrentLocation = async () => {
    setLocating(true)
    setLocatingMsg('')
    try {
      const pos = await getCurrentPosition()
      setLat(pos.lat.toFixed(6))
      setLng(pos.lng.toFixed(6))
      setLocatingMsg(`Đã lấy vị trí hiện tại (±${pos.accuracy}m)`)
    } catch (err: unknown) {
      setLocatingMsg(err instanceof Error ? err.message : 'Không lấy được GPS')
    } finally {
      setLocating(false)
    }
  }

  const submit = async () => {
    if (!title.trim()) {
      window.alert('Tên cuộc họp không được để trống.')
      return
    }
    setSaving(true)
    const result = await api<{ meeting: Meeting }>(`/api/meetings/${meeting.id}`, 'PATCH', {
      title: title.trim(),
      date: date.trim(),
      time: time.trim(),
      endTime: endTime.trim() || undefined,
      location: location.trim(),
      chair: chair.trim(),
      agenda: agenda.trim() || undefined,
      status,
      requireGps,
      lat: lat ? parseFloat(lat) : null,
      lng: lng ? parseFloat(lng) : null,
      radiusMeters: Number(radiusMeters) || 200,
    })
    setSaving(false)
    if (result.ok && result.data) {
      onUpdated(result.data.meeting)
    } else {
      window.alert(result.error ?? 'Không thể cập nhật cuộc họp.')
    }
  }

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="w-full max-w-[560px] rounded-2xl bg-white p-6 sm:p-7 shadow-2xl border border-line/80 my-8 sm:my-12 animate-in"
        onClick={e => e.stopPropagation()}
      >
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="eyebrow">CHỈNH SỬA THÔNG TIN</p>
            <h3 className="mt-1 text-xl font-semibold text-navy">Cập nhật cuộc họp</h3>
          </div>
          <button onClick={onClose} className="icon-btn"><X size={18} /></button>
        </div>

        <div className="space-y-4">
          <label className="form-label">
            Tên cuộc họp
            <input value={title} onChange={e => setTitle(e.target.value)} className="form-input" />
          </label>
          <label className="form-label">
            Ngày họp
            <DatePicker
              value={date}
              onChange={setDate}
              minYear={2024}
              maxYear={2035}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="form-label">
              Giờ bắt đầu
              <TimePicker24h
                value={time}
                onChange={setTime}
              />
            </label>
            <label className="form-label">
              Thời gian dự tính kết thúc
              <TimePicker24h
                value={endTime}
                onChange={setEndTime}
                placeholder="Chọn giờ kết thúc"
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="form-label">
              Địa điểm
              <input value={location} onChange={e => setLocation(e.target.value)} className="form-input" />
            </label>
            <label className="form-label">
              Người chủ trì
              <input value={chair} onChange={e => setChair(e.target.value)} className="form-input" />
            </label>
          </div>
          <label className="form-label">
            Trạng thái cuộc họp
            <select
              value={status}
              onChange={e => setStatus(e.target.value as MeetingStatus)}
              className="form-input"
            >
              <option value="upcoming">Sắp tới</option>
              <option value="live">Đang diễn ra</option>
              <option value="completed">Đã kết thúc</option>
            </select>
          </label>

          <div className="rounded-xl border border-line bg-canvas/60 p-3.5">
            <button
              type="button"
              onClick={handleGetCurrentLocation}
              disabled={locating}
              className={`w-full text-xs py-2 px-3 flex items-center justify-center gap-2 rounded-xl font-semibold transition ${locatingMsg.startsWith('Đã lấy') ? 'border border-emerald-300 bg-emerald-50 text-emerald-700' : 'secondary-btn'}`}
            >
              <MapPin size={14} /> {locating ? 'Đang lấy GPS...' : locatingMsg.startsWith('Đã lấy') ? 'Lấy vị trí thành công' : 'Lấy vị trí hiện tại'}
            </button>
          </div>

          <label className="form-label">
            Nội dung dự kiến
            <textarea value={agenda} onChange={e => setAgenda(e.target.value)} className="form-input min-h-[70px] resize-none" />
          </label>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button className="secondary-btn" onClick={onClose}>Hủy</button>
          <button className="primary-btn" disabled={!title.trim() || saving} onClick={submit}>
            {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function MeetingStatus({ status }: { status: MeetingStatus }) { return status === 'live'
  ? <Badge tone="red" className="border-2 border-red/40 bg-red-100 px-3 py-1.5 font-bold shadow-sm shadow-red/20 animate-pulse"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-red" />Đang diễn ra</Badge>
  : status === 'upcoming'
    ? <Badge tone="gold" className="border-2 border-gold/50 bg-gold/20 px-3 py-1.5 font-bold shadow-sm shadow-gold/20"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-gold" />Sắp diễn ra</Badge>
    : <Badge tone="emerald">Đã kết thúc</Badge> }

interface AttendanceEntry { userId: string; name: string; initials: string; method: string; confidence: number | null; distanceMeters?: number | null; time: string; role: string }

interface AttendanceScanModalData {
  success: boolean
  title: string
  message: string
  userName?: string
  confidence?: number
  distanceMeters?: number | null
  time?: string
  meetingTitle?: string
}

const RESCAN_DELAY_MS = 1200

function Attendance() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const queryMeetingId = searchParams.get('meetingId')
  const isMember = user!.role === 'member'
  const [active, setActive] = useState(true)
  const [search, setSearch] = useState('')
  const [absenceReason, setAbsenceReason] = useState('')
  const [reported, setReported] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [preparingRescan, setPreparingRescan] = useState(false)
  const [cameraMessage, setCameraMessage] = useState('')
  const [faceStatus, setFaceStatus] = useState<string | null | undefined>(undefined)
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [attendance, setAttendance] = useState<AttendanceEntry[]>([])
  const [meetingAbsences, setMeetingAbsences] = useState<AbsenceReport[]>([])
  const [scanModal, setScanModal] = useState<AttendanceScanModalData | null>(null)
  const [geo, setGeo] = useState<GeoCoordinates | null>(null)
  const [geoLoading, setGeoLoading] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [pinning, setPinning] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rescanTimerRef = useRef<number | null>(null)

  const requestGps = () => {
    setGeoLoading(true)
    setGeoError(null)
    getCurrentPosition()
      .then(coords => {
        setGeo(coords)
        setGeoLoading(false)
      })
      .catch(err => {
        setGeoError(err.message)
        setGeoLoading(false)
      })
  }

  useEffect(() => {
    requestGps()
    return () => {
      if (rescanTimerRef.current !== null) {
        window.clearTimeout(rescanTimerRef.current)
      }
    }
  }, [])

  const loadAll = () => {
    api<{ meetings: Meeting[] }>('/api/meetings').then(result => {
      if (!result.ok || !result.data) return
      const list = result.data.meetings
      const queryTarget = queryMeetingId ? list.find(m => m.id === queryMeetingId) : null
      const openWindow = list.find(m => m.window?.status === 'open')
      const target = queryTarget ?? openWindow ?? list.find(m => m.status === 'live') ?? list[0] ?? null
      setMeeting(target)
      setAttendance([])
      if (isMember) {
        // Member: chỉ lấy điểm danh của chính mình (không thấy dữ liệu người khác)
        if (target) {
          api<{ attendance: AttendanceEntry | null }>(`/api/meetings/${target.id}/attendance/me`).then(attResult => {
            if (attResult.ok && attResult.data && attResult.data.attendance) setAttendance([attResult.data.attendance])
          })
        }
      } else if (target) {
        api<{ members: Member[] }>('/api/members').then(membersResult => { if (membersResult.ok && membersResult.data) setMembers(membersResult.data.members) })
        api<{ attendance: AttendanceEntry[]; absences?: AbsenceReport[] }>(`/api/meetings/${target.id}/attendance`).then(attResult => {
          if (attResult.ok && attResult.data) {
            setAttendance(attResult.data.attendance)
            setMeetingAbsences(attResult.data.absences ?? [])
          }
        })
      }
    })
  }
  useEffect(loadAll, [isMember, queryMeetingId])

  const present = attendance.length
  const visibleMembers = members.filter(m => m.name.toLowerCase().includes(search.toLowerCase()))

  useEffect(() => {
    if (isMember) getMyFaceRequestStatus().then(status => setFaceStatus(status.status)).catch(() => setFaceStatus(null))
  }, [isMember])

  useEffect(() => {
    if (isMember && faceStatus !== 'approved') return
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then(stream => {
      streamRef.current = stream
      if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play(); setCameraReady(true) }
    }).catch(() => setCameraMessage('Không thể mở camera. Hãy cấp quyền camera cho trình duyệt.'))
    return () => streamRef.current?.getTracks().forEach(track => track.stop())
  }, [isMember, faceStatus])

  const meetingId = meeting?.id
  const windowStatus: MeetingWindow['status'] | undefined = meeting?.window?.status
  const isMeetingClosed = meeting?.status === 'completed' || windowStatus === 'closed'
  const meetingHasGps = meeting?.requireGps && meeting.lat != null && meeting.lng != null
  const currentDistance = geo && meeting?.lat != null && meeting?.lng != null
    ? calculateDistanceMeters(geo.lat, geo.lng, meeting.lat, meeting.lng)
    : null
  const inGpsRange = currentDistance != null ? currentDistance <= (meeting?.radiusMeters ?? 200) : null

  const pinMeetingLocation = async (targetMeetingId: string) => {
    if (!geo) {
      requestGps()
      return
    }
    setPinning(true)
    const result = await api<{ meeting: Meeting }>(`/api/meetings/${targetMeetingId}/location`, 'PATCH', {
      lat: geo.lat,
      lng: geo.lng,
      radiusMeters: 200,
      requireGps: true,
    })
    setPinning(false)
    if (result.ok && result.data) {
      setMeeting(result.data.meeting)
      setCameraMessage('Đã ghim tọa độ GPS cho cuộc họp thành công.')
    } else {
      window.alert(result.error ?? 'Không thể lưu vị trí cuộc họp.')
    }
  }

  const scan = async () => {
    if (!videoRef.current || !meetingId) return
    if (windowStatus !== undefined && windowStatus !== 'open') {
      const msg = windowStatus === 'not-open' ? 'Điểm danh chưa mở — mở từ 15 phút trước giờ họp.' : 'Đã kết thúc điểm danh (15 phút sau giờ họp).'
      setCameraMessage(msg)
      setScanModal({
        success: false,
        title: 'Điểm danh chưa khả dụng',
        message: msg,
      })
      return
    }

    if (meeting?.requireGps && meeting.lat != null && meeting.lng != null) {
      if (!geo) {
        const msg = 'Cuộc họp yêu cầu định vị GPS. Vui lòng bấm "Lấy lại GPS" và cấp quyền cho trình duyệt.'
        setCameraMessage(msg)
        setScanModal({
          success: false,
          title: 'Yêu cầu định vị GPS',
          message: msg,
        })
        requestGps()
        return
      }
      if (currentDistance !== null && currentDistance > (meeting.radiusMeters ?? 200)) {
        const msg = `Bạn đang ở cách địa điểm họp ${formatDistance(currentDistance)} (vượt quá bán kính cho phép ${meeting.radiusMeters ?? 200}m). Hãy đến đúng địa điểm họp.`
        setCameraMessage(msg)
        setScanModal({
          success: false,
          title: 'Ngoài bán kính cho phép',
          message: msg,
        })
        return
      }
    }

    setScanning(true)
    setCameraMessage('Đang nhận diện khuôn mặt trong ô oval...')
    try {
      const result = await matchFaceOnServer(videoRef.current, meetingId, geo)
      if (result.matched) {
        const isSelf = result.user?.id === user!.id || result.user?.name === user!.name
        const gpsNote = result.distanceMeters != null ? ` · GPS: ${result.distanceMeters}m` : ''
        if (isMember && !isSelf) {
          const msg = `Khuôn mặt khớp với ${result.user?.name}, không phải tài khoản của bạn. Vui lòng chỉ điểm danh cho chính mình.`
          setCameraMessage(msg)
          setScanModal({
            success: false,
            title: 'Khuôn mặt không khớp tài khoản',
            message: msg,
          })
        } else {
          const successMsg = isSelf
            ? `Đã điểm danh: ${result.user?.name} (${Math.round(result.confidence * 100)}%${gpsNote})`
            : `Đã điểm danh cho: ${result.user?.name} (${Math.round(result.confidence * 100)}%${gpsNote})`
          setCameraMessage(successMsg)
          setScanModal({
            success: true,
            title: 'Điểm danh thành công!',
            message: isSelf
              ? 'Đồng chí đã được ghi nhận có mặt tại cuộc họp.'
              : `Đã ghi nhận điểm danh cho đồng chí ${result.user?.name}.`,
            userName: result.user?.name,
            confidence: result.confidence,
            distanceMeters: result.distanceMeters,
            time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
            meetingTitle: meeting?.title,
          })

          if (isMember) {
            // Member: refresh điểm danh của chính mình để card "Trạng thái" cập nhật
            api<{ attendance: AttendanceEntry | null }>(`/api/meetings/${meetingId}/attendance/me`).then(attResult => {
              setAttendance(attResult.ok && attResult.data?.attendance ? [attResult.data.attendance] : [])
            })
          } else {
            api<{ attendance: AttendanceEntry[] }>(`/api/meetings/${meetingId}/attendance`).then(attResult => {
              if (attResult.ok && attResult.data) setAttendance(attResult.data.attendance)
            })
          }
        }
      } else {
        const failMsg =
          result.message ||
          (result.confidence > 0
            ? `Khuôn mặt chưa khớp (độ tương đồng ${Math.round(result.confidence * 100)}%). Hãy nhìn thẳng vào camera, đảm bảo đủ ánh sáng và thử lại.`
            : 'Không tìm thấy khuôn mặt trong ô oval hoặc khuôn mặt chưa được đăng ký trong hệ thống.')
        setCameraMessage(failMsg)
        setScanModal({
          success: false,
          title: 'Chưa điểm danh thành công',
          message: failMsg,
        })
      }
    } catch {
      // Lỗi mạng/dịch vụ: không để nút kẹt ở "Đang quét".
      const errMsg = 'Không hoàn thành được kiểm tra khuôn mặt. Hãy bấm thử lại hoặc kiểm tra lại dịch vụ nhận diện.'
      setCameraMessage(errMsg)
      setScanModal({
        success: false,
        title: 'Lỗi kết nối nhận diện',
        message: errMsg,
      })
    } finally {
      setScanning(false)
    }
  }

  const handleRescan = () => {
    setScanModal(null)
    if (rescanTimerRef.current !== null) {
      window.clearTimeout(rescanTimerRef.current)
    }
    setPreparingRescan(true)
    setCameraMessage('Giữ yên khuôn mặt, chuẩn bị quét lại...')
    rescanTimerRef.current = window.setTimeout(() => {
      rescanTimerRef.current = null
      setPreparingRescan(false)
      void scan()
    }, RESCAN_DELAY_MS)
  }

  const reportAbsence = async () => {
    if (!meetingId) return
    const result = await api('/api/absences/report', 'POST', { meetingId, reason: absenceReason })
    if (result.ok) setReported(true)
  }

  // Party member whose face is not yet approved: show the registration screen only
  if (isMember && faceStatus === undefined) {
    return <div className="animate-in"><div className="flex items-center gap-3 p-8 text-sm text-muted"><span className="live-dot" /> Đang kiểm tra trạng thái khuôn mặt...</div></div>
  }
  if (isMember && faceStatus !== 'approved') {
    return <div className="animate-in">
      <PageIntro eyebrow="ĐIỂM DANH CỦA TÔI" title="Đăng ký khuôn mặt" description="Trước khi có thể điểm danh, đồng chí cần đăng ký khuôn mặt để hệ thống nhận diện." />
      <div className="mx-auto max-w-[480px]">
        <FaceRegisterCard onSubmitted={() => setFaceStatus('pending')} />
      </div>
    </div>
  }

  if (!meeting) {
    return <div className="animate-in">
      <PageIntro eyebrow="ĐIỂM DANH" title={isMember ? 'Điểm danh của tôi' : 'Điểm danh cuộc họp'} description="Đang tải cuộc họp." />
      <Card className="p-8 text-center text-sm text-muted">{isMember ? 'Chưa có cuộc họp nào để điểm danh. Hãy liên hệ Ban Chi bộ.' : 'Không có cuộc họp nào đang diễn ra. Hãy tạo hoặc mở phiên điểm danh từ trang Cuộc họp.'}</Card>
    </div>
  }

  const win = meeting.window
  const windowOpen = win?.status === 'open'
  const windowNotOpen = win?.status === 'not-open'
  const windowBanner = win ? (windowOpen ? <div className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"><CheckCircle2 size={15} /> Khung giờ điểm danh đang mở · đóng lúc {new Date(win.closesAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</div> : windowNotOpen ? <div className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800"><Clock3 size={15} /> Điểm danh mở từ 15 phút trước giờ họp · bắt đầu lúc {new Date(win.opensAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</div> : <div className="mb-4 flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red"><X size={15} /> Đã kết thúc điểm danh (đóng 15 phút sau khi họp bắt đầu)</div>) : null

  const handleEndMeeting = async () => {
    if (!meeting) return
    if (!window.confirm(`Xác nhận kết thúc cuộc họp "${meeting.title}"?`)) return
    const result = await api(`/api/meetings/${meeting.id}/end`, 'POST')
    if (result.ok) {
      navigate('/meetings')
    } else {
      window.alert(result.error ?? 'Không thể kết thúc cuộc họp.')
    }
  }

  return <div className="animate-in">
    <PageIntro
      eyebrow={meeting.title.toUpperCase()}
      title={isMember ? 'Điểm danh của tôi' : 'Điểm danh cuộc họp'}
      description={`${meeting.location} · ${meeting.time}${meeting.endTime ? ` - ${meeting.endTime}` : ''} · Chủ trì: ${meeting.chair}`}
      action={
        <div className="flex items-center gap-2">
          <span className="live-dot" />
          <span className="text-xs font-semibold text-red">{meeting.status === 'live' ? 'Đang diễn ra' : meeting.status === 'completed' ? 'Đã kết thúc' : 'Sắp diễn ra'}</span>
          {!isMember && meeting.status !== 'completed' && (
            <button
              onClick={handleEndMeeting}
              className="ml-2 rounded-xl border border-red/40 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red hover:bg-red-100 transition"
              title="Kết thúc phiên họp"
            >
              Kết thúc cuộc họp
            </button>
          )}
        </div>
      }
    />
    {windowBanner}

    {meeting.requireGps && (
      <div className={`mb-4 flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
        geoLoading
          ? 'border-line bg-canvas text-muted'
          : geoError
            ? 'border-red/25 bg-red-50 text-red'
            : inGpsRange === false
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
      } hidden`}>
        <div className="flex items-center gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            geoError ? 'bg-red/10 text-red' : inGpsRange === false ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
          }`}>
            <MapPin size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold">
                {geoLoading
                  ? 'Đang dò vị trí GPS thiết bị...'
                  : geoError
                    ? 'Chưa bật định vị GPS'
                    : meeting.lat == null || meeting.lng == null
                      ? 'Đã lấy tọa độ GPS của bạn (Cuộc họp chưa ghim tọa độ mốc)'
                      : inGpsRange === false
                        ? `Ngoài phạm vi cho phép (Cách ${formatDistance(currentDistance!)} · Bán kính: ${meeting.radiusMeters ?? 200}m)`
                        : `Vị trí hợp lệ: Cách điểm họp ${formatDistance(currentDistance!)} (Bán kính: ${meeting.radiusMeters ?? 200}m)`}
              </span>
              {geo?.accuracy && <span className="rounded-md bg-white/70 px-1.5 py-0.5 text-[10px] text-muted">Độ chính xác: ±{geo.accuracy}m</span>}
            </div>
            <p className="mt-0.5 text-[11px] leading-4 text-muted">
              {geoError
                ? geoError
                : meeting.lat != null && meeting.lng != null
                  ? `Địa điểm họp: ${meeting.location} (${meeting.lat.toFixed(5)}, ${meeting.lng.toFixed(5)})`
                  : (!isMember ? 'Đồng chí có thể ghim vị trí GPS hiện tại làm tọa độ mốc cho cuộc họp này.' : 'Vị trí hiện tại của đồng chí đã được ghi nhận.')}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!isMember && meeting.lat == null && (
            <button
              onClick={() => pinMeetingLocation(meeting.id)}
              disabled={!geo || pinning}
              className="primary-btn text-xs py-1.5 px-3 whitespace-nowrap"
              title="Lấy tọa độ hiện tại làm mốc cuộc họp"
            >
              <MapPin size={13} /> {pinning ? 'Đang ghim...' : 'Ghim vị trí họp'}
            </button>
          )}
          <button
            onClick={requestGps}
            disabled={geoLoading}
            className="secondary-btn text-xs py-1.5 px-3 whitespace-nowrap"
          >
            {geoLoading ? 'Đang dò GPS...' : 'Lấy lại GPS'}
          </button>
        </div>
      </div>
    )}
    <div className="grid gap-6 xl:grid-cols-[1fr_370px]">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4"><div><h3 className="text-sm font-semibold">Nhận diện khuôn mặt</h3><p className="mt-1 text-[11px] text-muted">Hệ thống điểm danh tự động</p></div><button className={`toggle ${active ? 'on' : ''}`} onClick={() => setActive(!active)}><span /></button></div>
        <div className="relative flex min-h-[480px] sm:min-h-[520px] h-[520px] items-center justify-center overflow-hidden rounded-2xl bg-navy-950">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`absolute inset-0 h-full w-full object-cover -scale-x-100 ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
          />
          <div className={`face-frame ${scanning ? 'scanning' : ''}`}>
            <div className="scan-line" />
          </div>
          <div className="absolute bottom-5 left-0 right-0 z-20 text-center px-4">
            <span className="inline-block rounded-full bg-white/90 border border-navy/10 px-4 py-2 text-xs font-semibold text-navy shadow-lg backdrop-blur-md">
              {cameraMessage || (cameraReady ? 'Sẵn sàng điểm danh' : 'Đang mở camera...')}
            </span>
          </div>
          <Video size={48} className="absolute right-5 top-5 z-20 text-white/30" />
        </div>
        <div className="flex items-center justify-between border-t border-line px-5 py-4"><div className="flex items-center gap-2 text-xs text-muted"><ShieldCheck size={15} className="text-emerald-600" /> Dữ liệu được bảo mật</div>{!isMember ? <button disabled={!cameraReady || scanning || preparingRescan || !windowOpen} onClick={scan} className="secondary-btn"><ScanFace size={15} /> {scanning ? 'Đang quét...' : preparingRescan ? 'Đang chuẩn bị...' : windowNotOpen ? 'Chưa mở điểm danh' : windowOpen ? 'Quét điểm danh' : 'Đã đóng'}</button> : <button disabled={scanning || preparingRescan || !windowOpen} onClick={scan} className="secondary-btn"><ScanFace size={15} /> {scanning ? 'Đang quét...' : preparingRescan ? 'Đang chuẩn bị...' : windowNotOpen ? 'Chưa mở điểm danh' : windowOpen ? 'Điểm danh tôi' : 'Đã đóng'}</button>}</div>
        {isMember && <div className="mx-4 mb-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4"><div className="flex items-start justify-between gap-4"><div><h3 className="text-sm font-semibold text-amber-900">Kê khai vắng mặt hoặc đến muộn</h3><p className="mt-1 text-xs leading-5 text-amber-800">Nếu đồng chí không thể tham gia đúng giờ, vui lòng ghi rõ lý do để Ban Chi bộ theo dõi.</p></div>{reported && <Badge tone="emerald">Đã gửi</Badge>}</div>{!reported ? <div className="mt-4 space-y-3"><textarea value={absenceReason} onChange={e => setAbsenceReason(e.target.value)} placeholder="Lý do vắng mặt, công việc đột xuất hoặc lý do khác..." className="form-input min-h-[80px] resize-none" /><div className="flex justify-end"><button className="primary-btn" disabled={absenceReason.trim().length < 10} onClick={() => void reportAbsence()}><CheckCircle2 size={15} /> Gửi kê khai</button></div></div> : <p className="mt-3 rounded-lg bg-white p-3 text-xs font-medium text-emerald-700">Đồng chí đã gửi lý do vắng mặt. Ban Chi bộ sẽ xác nhận trong thời gian sớm nhất.</p>}</div>}
      </Card>
      <div className="space-y-5">
        {isMember ? (
          <Card className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted">Trạng thái điểm danh của bạn</p>
                <div className="mt-2 flex items-center gap-2.5">
                  {attendance.some(a => a.userId === user!.id) ? (
                    <>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        <CheckCircle2 size={22} />
                      </div>
                      <div>
                        <p className="text-base font-bold text-emerald-700">Đã điểm danh</p>
                        <p className="text-[11px] text-muted">Đồng chí đã có mặt tại cuộc họp</p>
                      </div>
                    </>
                  ) : reported ? (
                    <>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                        <Clock3 size={22} />
                      </div>
                      <div>
                        <p className="text-base font-bold text-amber-700">Đã báo vắng</p>
                        <p className="text-[11px] text-muted">Đang chờ Chi bộ xác nhận</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red">
                        <UserRound size={22} />
                      </div>
                      <div>
                        <p className="text-base font-bold text-red">Chưa điểm danh</p>
                        <p className="text-[11px] text-muted">Chưa ghi nhận có mặt tại cuộc họp</p>
                      </div>
                    </>
                  )}
                </div>
              </div>
              <Badge tone={attendance.some(a => a.userId === user!.id) ? 'emerald' : reported ? 'gold' : isMeetingClosed ? 'red' : 'gold'}>
                {attendance.some(a => a.userId === user!.id) ? 'Có mặt' : reported ? 'Đã báo vắng' : isMeetingClosed ? 'Vắng mặt' : 'Chưa điểm danh'}
              </Badge>
            </div>

            {(() => {
              const myAttendance = attendance.find(a => a.userId === user!.id)
              if (!myAttendance) return null
              const timeStr = myAttendance.time
                ? new Date(myAttendance.time.replace(' ', 'T') + 'Z').toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                : '—'
              return (
                <div className="mt-4 pt-3 border-t border-line/80 space-y-1.5 text-[11px] text-muted">
                  <div className="flex justify-between">
                    <span>Thời gian ghi nhận:</span>
                    <span className="font-medium text-navy">{timeStr}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Phương thức xác thực:</span>
                    <span className="font-medium text-navy">
                      {myAttendance.method === 'face'
                        ? `Khuôn mặt AI (${myAttendance.confidence ? Math.round(myAttendance.confidence * 100) + '%' : 'Hợp lệ'})`
                        : 'Thủ công'}
                    </span>
                  </div>
                  {myAttendance.distanceMeters != null && (
                    <div className="flex justify-between">
                      <span>Khoảng cách GPS:</span>
                      <span className="font-medium text-emerald-700">{myAttendance.distanceMeters}m (Hợp lệ)</span>
                    </div>
                  )}
                </div>
              )
            })()}
          </Card>
        ) : (
          <Card className="p-5">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs text-muted">Đã có mặt</p>
                <p className="mt-1 text-4xl font-bold text-navy">
                  {present}<span className="text-xl font-medium text-muted">/{members.length}</span>
                </p>
              </div>
              <div className="relative h-16 w-16">
                <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
                  <path className="text-line" stroke="currentColor" strokeWidth="3.5" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                  <path className="text-emerald-500" stroke="currentColor" strokeWidth="3.5" strokeDasharray={`${present / members.length * 100}, 100`} strokeLinecap="round" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold">
                  {Math.round(present / members.length * 100)}%
                </span>
              </div>
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${present / members.length * 100}%` }} />
            </div>
          </Card>
        )}
        {!isMember && (
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold">Danh sách tham dự</h3>
                <p className="text-[10px] text-muted">Có mặt / Báo vắng / Chưa đến</p>
              </div>
              <button className="text-muted"><MoreHorizontal size={18} /></button>
            </div>
            <div className="border-b border-line px-3 py-2">
              <div className="flex items-center gap-2 rounded-lg bg-canvas px-3 py-2">
                <Search size={14} className="text-muted" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Tìm đảng viên..."
                  className="w-full bg-transparent text-xs outline-none placeholder:text-muted"
                />
              </div>
            </div>
            <div className="max-h-[280px] overflow-y-auto divide-y divide-line/60">
              {members.length === 0 && <div className="px-4 py-6 text-center text-xs text-muted">Đang tải danh sách đảng viên...</div>}
              {visibleMembers.map(m => {
                const isAttended = attendance.some(a => a.userId === m.id)
                const absence = meetingAbsences.find(a => a.userId === m.id)
                return (
                  <div key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                    <Avatar initials={m.initials} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{m.name}</p>
                      <p className="truncate text-[10px] text-muted">
                        {memberRoleLabels[m.role] ?? m.role}
                        {absence && (
                          <span className="ml-1 text-amber-700 italic">· Lý do: "{absence.reason}"</span>
                        )}
                      </p>
                    </div>
                    {isAttended ? (
                      <StatusPill status="present" />
                    ) : absence ? (
                      absence.status === 'approved' ? (
                        <Badge tone="emerald">Vắng có phép</Badge>
                      ) : absence.status === 'rejected' ? (
                        <Badge tone="red">{isMeetingClosed ? 'Vắng không phép' : 'Từ chối phép'}</Badge>
                      ) : (
                        <Badge tone="gold" title={`Lý do: ${absence.reason}`}>Chờ duyệt phép</Badge>
                      )
                    ) : (
                      <StatusPill status={isMeetingClosed ? 'absent' : 'pending'} />
                    )}
                  </div>
                )
              })}
            </div>
          </Card>
        )}
        {!isMember && <AbsenceReports meetingId={meeting?.id} onChanged={loadAll} />}
        {!isMember && <button className="primary-btn w-full justify-center" disabled={!windowOpen} onClick={() => setActive(false)}><CheckCircle2 size={16} /> Kết thúc điểm danh</button>}
      </div>
    </div>
    {scanModal && createPortal(
      <div className="modal-backdrop z-[110] flex items-center justify-center p-4" onClick={() => setScanModal(null)}>
        <div
          className="w-full max-w-[460px] rounded-3xl bg-white p-6 sm:p-7 shadow-2xl border border-line animate-in"
          onClick={e => e.stopPropagation()}
        >
          <div className="text-center">
            {scanModal.success ? (
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60">
                <CheckCircle2 size={46} strokeWidth={2.3} />
              </div>
            ) : (
              <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-red-50 text-red ring-8 ring-red-50/60">
                <XCircle size={46} strokeWidth={2.3} />
              </div>
            )}

            <h3 className={`text-xl font-bold ${scanModal.success ? 'text-emerald-700' : 'text-red'}`}>
              {scanModal.title}
            </h3>

            <p className="mt-2 text-xs leading-relaxed text-muted px-2">
              {scanModal.message}
            </p>

            {scanModal.success && scanModal.userName && (
              <div className="mt-5 rounded-2xl bg-canvas p-4 text-left border border-line/80 space-y-2 text-xs">
                <div className="flex justify-between items-center pb-2 border-b border-line/60">
                  <span className="text-muted">Đảng viên:</span>
                  <strong className="text-sm font-bold text-navy">{scanModal.userName}</strong>
                </div>
                {scanModal.meetingTitle && (
                  <div className="flex justify-between items-center">
                    <span className="text-muted">Cuộc họp:</span>
                    <span className="font-medium text-navy text-right line-clamp-1 max-w-[240px]">{scanModal.meetingTitle}</span>
                  </div>
                )}
                {scanModal.time && (
                  <div className="flex justify-between items-center">
                    <span className="text-muted">Thời gian:</span>
                    <span className="font-medium text-navy">{scanModal.time}</span>
                  </div>
                )}
                {scanModal.confidence != null && (
                  <div className="flex justify-between items-center">
                    <span className="text-muted">Độ chính xác AI:</span>
                    <span className="font-semibold text-emerald-700">
                      {Math.round(scanModal.confidence * 100)}% (Khớp đặc trưng)
                    </span>
                  </div>
                )}
                {scanModal.distanceMeters != null && (
                  <div className="flex justify-between items-center">
                    <span className="text-muted">Định vị GPS:</span>
                    <span className="font-semibold text-emerald-700">
                      {scanModal.distanceMeters}m (Hợp lệ)
                    </span>
                  </div>
                )}
              </div>
            )}

            {!scanModal.success && (
              <div className="mt-4 rounded-2xl bg-amber-50/70 border border-amber-200/70 p-3.5 text-left text-[11px] leading-5 text-amber-900 space-y-1">
                <p className="font-semibold text-amber-950 flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-amber-800" /> Hướng dẫn căn chỉnh:
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-amber-800/90 pl-1">
                  <li>Đưa khuôn mặt vào đúng giữa trung tâm ô oval</li>
                  <li>Nhìn thẳng vào camera, giữ yên và đảm bảo đủ ánh sáng</li>
                  <li>Không đeo khẩu trang hoặc kính đen khi quét</li>
                </ul>
              </div>
            )}

            <div className="mt-6 flex items-center justify-center gap-3">
              {!scanModal.success ? (
                <>
                  <button
                    type="button"
                    onClick={() => setScanModal(null)}
                    className="secondary-btn w-full justify-center py-2.5 text-xs font-semibold"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    onClick={handleRescan}
                    className="primary-btn w-full justify-center py-2.5 text-xs font-semibold shadow-md"
                  >
                    <RotateCcw size={15} /> Quét lại
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setScanModal(null)}
                  className="primary-btn w-full justify-center py-2.5 text-xs font-semibold shadow-md"
                >
                  <CheckCircle2 size={16} /> Xác nhận &amp; Đóng
                </button>
              )}
            </div>
          </div>
        </div>
      </div>,
      document.body
    )}
  </div>
}

const memberRoleLabels: Record<string, string> = { admin: 'Quản trị viên', chair: 'Chủ trì cuộc họp', member: 'Đảng viên' }

function Members() {
  const { user } = useAuth()
  const [members, setMembers] = useState<Member[] | null>(null)
  const [query, setQuery] = useState('')
  const [faceTarget, setFaceTarget] = useState<Member | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const canEditAwards = user!.role === 'admin' || user!.role === 'chair'

  const loadMembers = () => { api<{ members: Member[] }>('/api/members').then(result => { if (result.ok && result.data) setMembers(result.data.members) }) }
  useEffect(loadMembers, [])

  const shown = (members ?? []).filter(m => m.role !== 'admin' && (m.name.toLowerCase().includes(query.toLowerCase()) || m.unit.toLowerCase().includes(query.toLowerCase())))
  useEffect(() => setCurrentPage(1), [query])
  const pageSize = 5
  const totalPages = Math.max(1, Math.ceil(shown.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const pagedShown = shown.slice((safePage - 1) * pageSize, safePage * pageSize)
  const selected = (members ?? []).find(m => m.id === selectedId) ?? null

  return selected ? (
    <div className="animate-in">
      <button onClick={() => setSelectedId(null)} className="mb-5 flex items-center gap-1.5 text-xs font-semibold text-red"><ChevronRight size={15} className="rotate-180" /> Danh sách đảng viên</button>
      <Card className="max-w-[780px] p-6"><MemberProfile member={selected} canEditAwards={canEditAwards} onClose={() => setSelectedId(null)} /></Card>
    </div>
  ) : (
    <div className="animate-in">
      <PageIntro eyebrow="QUẢN LÝ NHÂN SỰ" title="Đảng viên" description="Hồ sơ cán bộ, đảng viên trong đơn vị." />
      <div className="mb-5">
        <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 sm:w-[270px]"><Search size={15} className="text-muted" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm theo tên, đơn vị..." className="w-full bg-transparent text-xs outline-none" /></div>
      </div>
      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[1.8fr_1.3fr_1fr_130px_110px] border-b border-line bg-canvas px-5 py-3 text-[10px] font-bold uppercase tracking-wider text-muted md:grid"><span>Họ và tên</span><span>Đơn vị</span><span>Chức vụ</span><span>Trạng thái mặt</span><span /></div>
        {pagedShown.map(m => <div key={m.id} onClick={() => setSelectedId(m.id)} className="flex cursor-pointer flex-col gap-3 border-b border-line px-5 py-4 last:border-0 transition hover:bg-canvas/60 md:grid md:grid-cols-[1.8fr_1.3fr_1fr_130px_110px] md:items-center">
          <div className="flex items-center gap-3"><Avatar initials={m.initials} imageUrl={m.avatarUrl} size={38} /><div><p className="text-sm font-semibold">{m.name}</p><p className="text-[11px] text-muted">{m.username}</p></div></div>
          <p className="text-xs text-muted md:block">{m.unit}</p>
          <p className="text-xs text-muted">{memberRoleLabels[m.role] ?? m.role}</p>
          <div className="flex flex-wrap items-center justify-end gap-2 md:justify-end"><div>{m.faceRegistered ? <Badge tone="emerald"><CheckCircle2 size={11} className="mr-1 inline" /> Đã đăng ký</Badge> : <button onClick={e => { e.stopPropagation(); setFaceTarget(m) }} className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100"><ScanFace size={11} className="mr-1 inline" /> Đăng ký ngay</button>}</div><span className="text-xs font-semibold text-red">Xem hồ sơ <ChevronRight size={13} className="inline" /></span></div>
        </div>)}
        {members !== null && members.length === 0 && <div className="px-5 py-8 text-center text-xs text-muted">Chưa có đảng viên nào trong hệ thống.</div>}
      </Card>
      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center border-t border-line/70 pt-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
              disabled={safePage === 1}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-muted hover:border-red hover:text-red disabled:opacity-40 disabled:hover:border-line disabled:hover:text-muted transition"
              title="Trang trước"
            >
              <ChevronLeft size={16} />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
              <button
                type="button"
                key={p}
                onClick={() => setCurrentPage(p)}
                className={`flex h-8 min-w-[32px] px-2.5 items-center justify-center rounded-lg text-xs font-semibold transition ${
                  p === safePage
                    ? 'bg-red text-white shadow-sm'
                    : 'border border-line bg-white text-ink hover:border-red hover:text-red hover:bg-red-50/30'
                }`}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))}
              disabled={safePage === totalPages}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-muted hover:border-red hover:text-red disabled:opacity-40 disabled:hover:border-line disabled:hover:text-muted transition"
              title="Trang sau"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
      {faceTarget && <FaceRegister onClose={() => setFaceTarget(null)} member={faceTarget} onRegistered={loadMembers} />}
    </div>
  )
}

function FaceRegister({ onClose, member, onRegistered }: { onClose: () => void; member: Member; onRegistered?: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [cameraReady, setCameraReady] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => { navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then(stream => { streamRef.current = stream; if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play(); setCameraReady(true) } }).catch(() => setMessage('Không thể mở camera. Hãy cấp quyền camera cho trình duyệt.')); return () => streamRef.current?.getTracks().forEach(track => track.stop()) }, [])
  const scan = async () => { if (!videoRef.current) return; setScanning(true); setMessage('Đang gửi khuôn mặt để nhận diện...'); const result = await registerFaceForMember(member.id, videoRef.current); setScanning(false); setMessage(result.message ?? ''); if (result.ok) { onRegistered?.(); window.setTimeout(onClose, 800) } }
  return createPortal(
    <div className="modal-backdrop"><div className="w-full max-w-[560px] rounded-2xl bg-white p-6 shadow-float"><div className="mb-5 flex items-center justify-between"><div><h3 className="text-lg font-semibold">Đăng ký khuôn mặt</h3><p className="mt-1 text-xs text-muted">Cho {member.name}</p></div><button onClick={onClose} className="icon-btn"><X size={17} /></button></div><div className="relative flex h-[380px] sm:h-[420px] items-center justify-center overflow-hidden rounded-xl bg-navy-950"><video ref={videoRef} muted playsInline className={`absolute inset-0 h-full w-full object-cover -scale-x-100 ${cameraReady ? 'opacity-100' : 'opacity-0'}`} /><div className={`face-frame small ${scanning ? 'scanning' : ''}`}><div className="scan-line" /></div><span className="absolute bottom-4 z-20 rounded-full bg-white/90 border border-navy/10 px-3.5 py-1.5 text-[11px] font-semibold text-navy shadow-md backdrop-blur-md">{cameraReady ? 'Sẵn sàng quét khuôn mặt' : 'Đang mở camera...'}</span></div>{message && <p className={`mt-3 rounded-xl px-3 py-2.5 text-xs ${message.includes('thành công') ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{message}</p>}<p className="mt-4 text-xs leading-5 text-muted">Embedding khuôn mặt được mã hóa và gửi đến server để điểm danh. Ảnh camera không được lưu.</p><div className="mt-5 flex justify-end gap-2"><button className="secondary-btn" onClick={onClose}>Hủy</button><button className="primary-btn" disabled={!cameraReady || scanning} onClick={scan}><ScanFace size={15} /> {scanning ? 'Đang quét...' : 'Quét khuôn mặt'}</button></div></div></div>,
    document.body,
  )
}



function NewMeetingModal({
  onClose,
  onCreate,
  initialData,
}: {
  onClose: () => void
  onCreate: (m: Meeting) => void
  initialData?: { title?: string; agenda?: string; location?: string }
}) {
  const getTodayString = () => {
    const now = new Date()
    const d = String(now.getDate()).padStart(2, '0')
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const y = now.getFullYear()
    return `${d}/${m}/${y}`
  }

  const templates = useMemo(() => loadMeetingTemplates(), [])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [title, setTitle] = useState(initialData?.title || '')
  const [date, setDate] = useState(getTodayString())
  const [time, setTime] = useState('08:00')
  const [endTime, setEndTime] = useState('')
  const [location, setLocation] = useState(initialData?.location || 'Hội trường A, tầng 2')
  const [agenda, setAgenda] = useState(initialData?.agenda || '')
  const [requireGps, setRequireGps] = useState(true)
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')
  const [radiusMeters, setRadiusMeters] = useState(200)
  const [locating, setLocating] = useState(false)
  const [locatingMsg, setLocatingMsg] = useState('')
  const [creating, setCreating] = useState(false)

  const handleGetCurrentLocation = async () => {
    setLocating(true)
    setLocatingMsg('')
    try {
      const pos = await getCurrentPosition()
      setLat(pos.lat.toFixed(6))
      setLng(pos.lng.toFixed(6))
      setLocatingMsg(`Đã lấy vị trí hiện tại (±${pos.accuracy}m)`)
    } catch (err: unknown) {
      setLocatingMsg(err instanceof Error ? err.message : 'Không lấy được GPS')
    } finally {
      setLocating(false)
    }
  }

  const create = async () => {
    setCreating(true)
    const result = await api<{ meeting: Meeting }>('/api/meetings', 'POST', {
      title,
      date,
      time,
      endTime: endTime.trim() || undefined,
      location,
      agenda: agenda || undefined,
      requireGps,
      lat: lat ? parseFloat(lat) : null,
      lng: lng ? parseFloat(lng) : null,
      radiusMeters: Number(radiusMeters) || 200,
    })
    setCreating(false)
    if (result.ok && result.data) {
      onCreate(result.data.meeting)
      onClose()
    } else {
      window.alert(result.error ?? 'Không tạo được cuộc họp. Kiểm tra backend.')
    }
  }

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="w-full max-w-[560px] rounded-2xl bg-white p-6 sm:p-7 shadow-2xl border border-line/80 my-8 sm:my-12 animate-in"
        onClick={e => e.stopPropagation()}
      >
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="eyebrow">LỊCH SINH HOẠT</p>
            <h3 className="mt-1 text-xl font-semibold text-navy">Tạo cuộc họp mới</h3>
          </div>
          <button onClick={onClose} className="icon-btn"><X size={18} /></button>
        </div>
        <div className="space-y-4">
          <label className="form-label">
            Tên cuộc họp
            <input value={title} onChange={e => setTitle(e.target.value)} className="form-input" placeholder="Ví dụ: Sinh hoạt Chi bộ tháng 12" />
          </label>
          <label className="form-label">
            Kiểu cuộc họp
            <select
              value={selectedTemplateId}
              onChange={e => {
                const id = e.target.value
                setSelectedTemplateId(id)
                const tmpl = templates.find(t => t.id === id)
                if (!tmpl) return
                setTitle(tmpl.title)
                if (tmpl.location) setLocation(tmpl.location)
                setAgenda(tmpl.agendaItems.map(s => s.replace(/\s*\(\d+\s*p\)\s*$/i, '')).join('\n'))
              }}
              className="form-input bg-white cursor-pointer"
            >
              <option value="">-- Chọn kiểu cuộc họp --</option>
              {templates.map(t => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
          <label className="form-label">
            Ngày họp
            <DatePicker
              value={date}
              onChange={setDate}
              minYear={2024}
              maxYear={2035}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="form-label">
              Giờ bắt đầu
              <TimePicker24h
                value={time}
                onChange={setTime}
              />
            </label>
            <label className="form-label">
              Thời gian dự tính kết thúc
              <TimePicker24h
                value={endTime}
                onChange={setEndTime}
                placeholder="Chọn giờ kết thúc"
              />
            </label>
          </div>
          <label className="form-label">
            Địa điểm
            <input value={location} onChange={e => setLocation(e.target.value)} className="form-input" />
          </label>

          <div className="rounded-xl border border-line bg-canvas/60 p-3.5">
            <button
              type="button"
              onClick={handleGetCurrentLocation}
              disabled={locating}
              className={`w-full text-xs py-2 px-3 flex items-center justify-center gap-2 rounded-xl font-semibold transition ${locatingMsg.startsWith('Đã lấy') ? 'border border-emerald-300 bg-emerald-50 text-emerald-700' : 'secondary-btn'}`}
            >
              <MapPin size={14} /> {locating ? 'Đang lấy GPS...' : locatingMsg.startsWith('Đã lấy') ? 'Lấy vị trí thành công' : 'Lấy vị trí hiện tại'}
            </button>
          </div>

          <label className="form-label">
            Nội dung dự kiến
            <textarea value={agenda} onChange={e => setAgenda(e.target.value)} className="form-input min-h-[70px] resize-none" placeholder="Ghi chú chương trình, nội dung chính..." />
          </label>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button className="secondary-btn" onClick={onClose}>Hủy</button>
          <button className="primary-btn" disabled={!title.trim() || creating} onClick={() => void create()}>
            <Plus size={16} /> {creating ? 'Đang tạo...' : 'Tạo cuộc họp'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default function App() {
  useEffect(() => {
    if (!import.meta.env.PROD) return
    const currentScript = document.querySelector('script[type="module"][src*="/assets/index-"]')
    const currentSrc = currentScript?.getAttribute('src')
    if (!currentSrc) return

    let checking = false
    const checkForUpdate = async () => {
      if (checking) return
      checking = true
      try {
        const res = await fetch(`/index.html?_ts=${Date.now()}`, { cache: 'no-store' })
        if (!res.ok) return
        const html = await res.text()
        const match = html.match(/src="(\/assets\/index-[^"]+\.js)"/)
        const latestSrc = match?.[1]
        if (latestSrc && latestSrc !== currentSrc && sessionStorage.getItem('danguy_reloaded_src') !== latestSrc) {
          sessionStorage.setItem('danguy_reloaded_src', latestSrc)
          window.location.reload()
        }
      } catch {
        // ignore network errors while offline
      } finally {
        checking = false
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkForUpdate()
    }

    void checkForUpdate()
    document.addEventListener('visibilitychange', onVisibilityChange)
    const timer = window.setInterval(() => void checkForUpdate(), 5 * 60 * 1000)

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.clearInterval(timer)
    }
  }, [])

  return <AuthProvider><ProtectedApp /></AuthProvider>
}
