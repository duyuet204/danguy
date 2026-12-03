export type Role = 'admin' | 'chair' | 'member'
export type MeetingStatus = 'upcoming' | 'live' | 'completed'

export interface MemberAward {
  id: string
  name: string
  year: string
  imageUrl?: string | null
}

export interface Member {
  id: string
  username: string
  name: string
  role: string
  unit: string
  initials: string
  active: number
  faceRegistered: boolean
  dob?: string
  joinedDate?: string
  phone?: string
  email?: string
  partyBadge?: string
  avatarUrl?: string | null
  awards?: MemberAward[]
}

export interface AbsenceReport {
  id: string
  meetingId?: string
  meetingTitle?: string
  userId?: string
  name: string
  initials: string
  unit?: string
  reason: string
  submittedAt: string
  status: 'pending' | 'approved' | 'rejected'
}

export interface MeetingWindow {
  status: 'not-open' | 'open' | 'closed'
  opensAt: string
  closesAt: string
}

export interface Meeting {
  id: string
  title: string
  date: string
  time: string
  endTime?: string
  location: string
  chair: string
  attendeeCount: number
  presentCount: number
  status: MeetingStatus
  agenda?: string
  hasMinutes?: boolean
  window?: MeetingWindow
  requireGps?: boolean
  lat?: number | null
  lng?: number | null
  radiusMeters?: number
}

export interface NotificationItem {
  id: string
  title: string
  description: string
  time: string
  type: 'meeting' | 'approval' | 'system'
  unread?: boolean
}

export type ActivityKind = 'meeting' | 'attendance' | 'absence' | 'face' | 'recording' | 'minutes'

export interface ActivityItem {
  kind: ActivityKind
  title: string
  description: string
  time: string
}

export interface MinutesSections {
  noiDungChinh?: string
  ketLuan?: string
  nhiemVu?: Array<{ nhanVien?: string; nhiemVu?: string; hanChien?: string }>
}

export interface MinutesRecord {
  id?: string
  meetingId?: string
  status?: string
  transcript?: string
  summary?: string
  sections?: MinutesSections | null
}

export type DocumentCategory = 'nguy_quyet' | 'bao_cao' | 'thong_bao' | 'van_ban'

export interface DocumentItem {
  id: string
  title: string
  category: DocumentCategory
  fileName: string
  mime: string | null
  size: number | null
  uploadedByName: string
  meetingId: string | null
  meetingTitle: string | null
  createdAt: string
}
