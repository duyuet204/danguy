import { randomUUID } from 'node:crypto'
import { run } from './db.js'
import type { AuthedRequest } from './auth.js'

export type AuditActor = { id: string; name: string; role?: string }

/**
 * Ghi một sự kiện vào audit_logs. Actor có thể là null (vd: login thất bại
 * chưa xác thực được user, hoặc hệ thống tự chạy).
 *
 * `detail` chỉ nên chứa dữ liệu nghiệp vụ tổng hợp (ids, mã, kết quả), KHÔNG
 * chứa: mật khẩu, token, ảnh gốc, vector embedding, transcript, lý do vắng
 * chi tiết. Chi tiết thêm có thể là object bất kỳ (sẽ được JSON.stringify).
 */
export function logAudit(event: {
  actor: AuditActor | null
  action: string
  resourceType?: string | null
  resourceId?: string | null
  ip?: string | null
  detail?: Record<string, unknown> | null
}): void {
  try {
    const id = randomUUID()
    const actorId = event.actor?.id ?? 'anonymous'
    const actorName = event.actor?.name ?? (event.actor === null ? 'system' : 'unknown')
    const resourceType = event.resourceType ?? null
    const resourceId = event.resourceId ?? null
    const ip = event.ip ?? null
    const detailJson = event.detail ? JSON.stringify(event.detail) : null

    run(
      `INSERT INTO audit_logs (id, actor_id, actor_name, action, resource_type, resource_id, ip, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      id,
      actorId,
      actorName,
      event.action,
      resourceType,
      resourceId,
      ip,
      detailJson,
    )
  } catch (error) {
    // Log thất bại không được làm hỏng nghiệp vụ chính (ví dụ: điểm danh
    // vẫn thành công dù audit log lỗi). Nhưng phải hiện rõ để phát hiện
    // sớm vấn đề (ví dụ: thiếu bảng audit_logs, lock DB).
    console.error('[audit] failed to write audit log', error)
  }
}

export function auditActor(req: AuthedRequest): AuditActor {
  if (!req.user) return { id: 'anonymous', name: 'unknown' }
  return { id: req.user.id, name: req.user.name, role: req.user.role }
}

export function requestIp(req: { ip?: string; headers: Record<string, string | string[] | undefined> }): string {
  const forwarded = req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.length > 0) return (forwarded.split(',')[0] ?? '').trim()
  return req.ip ?? ''
}
