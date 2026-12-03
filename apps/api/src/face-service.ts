import { env } from './env.js'

/** Kết quả embed từ face service. `ok:false` kèm `code` cho route map thành HTTP tương ứng. */
export type EmbedOutcome =
  | { ok: true; embedding: number[]; detScore: number }
  | { ok: false; code: 'NO_FACE' | 'TOO_MANY_FACES' | 'BAD_IMAGE' | 'SERVICE_DOWN' | 'NOT_READY'; message: string }

export const EMBED_MESSAGES = {
  NO_FACE: 'Không thấy khuôn mặt trong khung hình. Hãy nhìn thẳng vào camera và thử lại.',
  TOO_MANY_FACES: 'Thấy nhiều người trong khung. Hãy đưa một người vào ô quét rồi thử lại.',
  BAD_IMAGE: 'Ảnh gửi lên không hợp lệ. Hãy thử lại.',
  SERVICE_DOWN: 'Dịch vụ nhận diện khuôn mặt chưa chạy. Hãy mở lại hệ thống bằng lệnh start-app.ps1 rồi thử lại.',
  NOT_READY: 'Dịch vụ nhận diện đang nạp mô hình (lần đầu có thể mất vài phút). Vui lòng thử lại sau.',
} as const

const DEFAULT_MESSAGE: Record<string, string> = { ...EMBED_MESSAGES }
function msg(code: string): string {
  return DEFAULT_MESSAGE[code] ?? EMBED_MESSAGES.SERVICE_DOWN
}

/**
 * Forward ảnh khuôn mặt (base64 data-URI hoặc base64 trần) tới face service
 * (InsightFace ArcFace) -> embedding 512-d đã L2-normalize.
 */
export async function embedImage(base64: string | undefined): Promise<EmbedOutcome> {
  if (typeof base64 !== 'string' || base64.length < 200) {
    return { ok: false, code: 'BAD_IMAGE', message: EMBED_MESSAGES.BAD_IMAGE }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  try {
    const res = await fetch(`${env.FACE_SERVICE_URL}/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64 }),
      signal: controller.signal,
    })
    // Service không chạy được / lỗi network
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string; message?: string } | null
      const code = (body?.error as string | undefined) ?? 'SERVICE_DOWN'
      if (code === 'SERVICE_NOT_READY') return { ok: false, code: 'NOT_READY', message: body?.message ?? EMBED_MESSAGES.NOT_READY }
      if (code === 'NO_FACE' || code === 'TOO_MANY_FACES' || code === 'BAD_IMAGE') return { ok: false, code, message: body?.message ?? msg(code) }
      return { ok: false, code: 'SERVICE_DOWN', message: msg('SERVICE_DOWN') }
    }
    const data = (await res.json()) as { embedding?: number[]; detScore?: number }
    if (!Array.isArray(data.embedding) || data.embedding.length === 0) {
      return { ok: false, code: 'NO_FACE', message: EMBED_MESSAGES.NO_FACE }
    }
    return { ok: true, embedding: data.embedding, detScore: typeof data.detScore === 'number' ? data.detScore : 0 }
  } catch {
    return { ok: false, code: 'SERVICE_DOWN', message: msg('SERVICE_DOWN') }
  } finally {
    clearTimeout(timer)
  }
}
