import { get, q } from '../db.js'

/** 4 phần tiêu chuẩn của biên bản (AI sinh 3 phần nội dung; phần điểm danh lấy từ DB). */
export interface AiSections {
  noiDungChinh: string
  ketLuan: string
  nhiemVu: Array<{ nhanVien: string; nhiemVu: string; hanChien: string }>
}

export interface MinutesDoc {
  tiengNguoc: string
  coQuanBanHanh: string
  soKieuHieu: string
  diaDanhNgayThang: string
  tieuDe: string
  noiDungChinh: string
  ketLuan: string
  nhiemVu: Array<{ nhanVien: string; nhiemVu: string; hanChien: string }>
  diemDanh: string
  biThu: string
  thuKy: string
  noiNhan: string[]
}

interface MinutesRow {
  sections_json: string | null
  transcript: string | null
  summary: string | null
  status: string
  created_at: string
}

/** Đọc ngày tháng từ date_text dạng 'dd/mm/yyyy' sang dạng tiếng Việt đầy đủ. */
function formatDiaDanhNgayThang(dateText: string): string {
  const [day, month, year] = (dateText ?? '').split('/').map(Number)
  if (!day || !month || !year) return dateText || ''
  return `ngày ${day} tháng ${month} năm ${year}`
}

function parseSections(raw: string | null, fallback: string): AiSections {
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      const tasks = Array.isArray(parsed?.nhiemVu) ? parsed.nhiemVu : []
      return {
        noiDungChinh: String(parsed?.noiDungChinh ?? ''),
        ketLuan: String(parsed?.ketLuan ?? ''),
        nhiemVu: tasks.map((t: Record<string, unknown>) => ({
          nhanVien: String(t?.nhanVien ?? ''),
          nhiemVu: String(t?.nhiemVu ?? t?.nhiem ?? ''),
          hanChien: String(t?.hanChien ?? t?.han ?? ''),
        })),
      }
    } catch {
      /* fall through */
    }
  }
  return { noiDungChinh: fallback, ketLuan: '', nhiemVu: [] }
}

/**
 * Xây dựng một document biên bản hoàn chỉnh cho một cuộc họp.
 * Trả về null nếu chưa có minutes hoặc chưa có cuộc họp.
 */
export function buildMinutesDocument(meetingId: string): MinutesDoc | null {
  const meeting = get<{ id: string; title: string; date_text: string; time_text: string; chair_name: string; unit?: string }>(
    'SELECT m.id, m.title, m.date_text, m.time_text, m.chair_name, u.unit FROM meetings m LEFT JOIN users u ON u.id = m.chair_user_id WHERE m.id = ?',
    meetingId,
  )
  if (!meeting) return null

  const minutesRow: MinutesRow | undefined = q<MinutesRow>(
    "SELECT sections_json, transcript, summary, status, created_at FROM minutes WHERE meeting_id = ? ORDER BY created_at DESC LIMIT 1",
    meetingId,
  )[0]
  if (!minutesRow) return null

  const sections = parseSections(minutesRow.sections_json, String(minutesRow.summary ?? minutesRow.transcript ?? ''))

  // Phần 4 — thống kê điểm danh: lấy từ DB thật, không do AI sinh.
  const present = Number(get<{ n: number }>('SELECT COUNT(*) AS n FROM attendance WHERE meeting_id = ?', meetingId)?.n ?? 0)
  const invited = Number(get<{ n: number }>('SELECT COUNT(DISTINCT user_id) AS n FROM meeting_invites WHERE meeting_id = ?', meetingId)?.n ?? 0)
  const total = invited > 0 ? invited : present
  const absent = Math.max(0, total - present)
  const diemDanh = `Tham dự: ${present}/${total} đảng viên đã điểm danh. Vắng mặt: ${absent} đồng chí.`

  const chairName = String(meeting.chair_name || 'Chủ trì cuộc họp')
  return {
    tiengNguoc: 'ĐẢNG CỘNG SẢN VIỆT NAM',
    coQuanBanHanh: String(meeting.unit ?? 'CHI BỘ') ,
    soKieuHieu: 'BIÊN BẢN',
    diaDanhNgayThang: `ngày ${formatDiaDanhNgayThang(String(meeting.date_text))}`,
    tieuDe: `BIÊN BẢN SINH HOẠT: ${String(meeting.title).toUpperCase()}`,
    noiDungChinh: sections.noiDungChinh,
    ketLuan: sections.ketLuan,
    nhiemVu: sections.nhiemVu,
    diemDanh,
    biThu: chairName,
    thuKy: chairName, // v1: thư ký trùng chủ trì nếu chưa tách người ký riêng
    noiNhan: ['Các đồng chí đảng viên trong chi bộ', 'Lưu: Hồ sơ chi bộ'],
  }
}
