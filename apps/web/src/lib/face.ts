import { api } from './api'

// ---------------- Nhận diện khuôn mặt (server-side InsightFace) ----------------
// Trình duyệt CHỈ chụp 1 khung hình từ camera và gửi ảnh (JPEG base64) lên API.
// API forward ảnh tới face service (InsightFace ArcFace, chạy Python) để lấy
// embedding 512-d, rồi khớp 1:N trong cơ sở dữ liệu. Không còn tải/chạy model
// trong trình duyệt -> nhẹ, chạy tốt trên điện thoại.

function captureFrame(video: HTMLVideoElement): string | null {
  if (video.readyState < 2 || video.videoWidth === 0) return null

  const vw = video.videoWidth
  const vh = video.videoHeight

  // Lấy kích thước hiển thị thực tế của container camera
  const container = video.parentElement
  const dw = container?.clientWidth || video.clientWidth || vw
  const dh = container?.clientHeight || video.clientHeight || vh

  // Tìm phần tử ô oval (.face-frame) để tính toạ độ chính xác trên khung hình
  const frameEl = container?.querySelector('.face-frame') as HTMLElement | null

  let ovalRelX = 0.5
  let ovalRelY = 0.5
  let ovalRelW = 0.6
  let ovalRelH = 0.82

  if (frameEl && dw > 0 && dh > 0) {
    const frameRect = frameEl.getBoundingClientRect()
    const contRect = (container || video).getBoundingClientRect()
    if (contRect.width > 0 && contRect.height > 0) {
      ovalRelX = ((frameRect.left + frameRect.width / 2) - contRect.left) / contRect.width
      ovalRelY = ((frameRect.top + frameRect.height / 2) - contRect.top) / contRect.height
      ovalRelW = frameRect.width / contRect.width
      ovalRelH = frameRect.height / contRect.height
    }
  }

  // Ánh xạ toạ độ từ container (CSS object-fit: cover) sang toạ độ video gốc
  const scale = Math.max(dw / vw, dh / vh)
  const renderedW = vw * scale
  const renderedH = vh * scale
  const cropLeftInRendered = (renderedW - dw) / 2
  const cropTopInRendered = (renderedH - dh) / 2

  // Toạ độ tâm và bán kính oval trên video gốc (video pixel coordinates)
  const centerVideoX = (cropLeftInRendered + ovalRelX * dw) / scale
  const centerVideoY = (cropTopInRendered + ovalRelY * dh) / scale
  const radiusVideoX = (ovalRelW * dw / 2) / scale
  const radiusVideoY = (ovalRelH * dh / 2) / scale

  // Vùng bao (bounding box) quanh oval để crop (thêm 6% lề)
  const marginX = radiusVideoX * 0.06
  const marginY = radiusVideoY * 0.06
  const boxX = Math.max(0, Math.floor(centerVideoX - radiusVideoX - marginX))
  const boxY = Math.max(0, Math.floor(centerVideoY - radiusVideoY - marginY))
  const boxRight = Math.min(vw, Math.ceil(centerVideoX + radiusVideoX + marginX))
  const boxBottom = Math.min(vh, Math.ceil(centerVideoY + radiusVideoY + marginY))
  const boxW = Math.max(1, boxRight - boxX)
  const boxH = Math.max(1, boxBottom - boxY)

  // Scale ảnh xuất ra canvas sao cho cạnh lớn nhất khoảng 640px
  const maxSide = 640
  const outScale = Math.min(1, maxSide / Math.max(boxW, boxH))
  const outW = Math.max(1, Math.round(boxW * outScale))
  const outH = Math.max(1, Math.round(boxH * outScale))

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // 1. Phủ màu tối nền để loại bỏ 100% mọi khuôn mặt hay hình ảnh bên ngoài ô oval
  ctx.fillStyle = '#050811'
  ctx.fillRect(0, 0, outW, outH)

  // 2. Tạo mặt nạ ellipse đúng theo ô oval
  const canvasCenterX = (centerVideoX - boxX) * outScale
  const canvasCenterY = (centerVideoY - boxY) * outScale
  const canvasRadiusX = radiusVideoX * outScale * 1.04
  const canvasRadiusY = radiusVideoY * outScale * 1.04

  ctx.save()
  ctx.beginPath()
  ctx.ellipse(canvasCenterX, canvasCenterY, canvasRadiusX, canvasRadiusY, 0, 0, Math.PI * 2)
  ctx.clip()

  // 3. Lật ngang (selfie mirror) và vẽ video vào trong vùng ellipse
  ctx.translate(outW, 0)
  ctx.scale(-1, 1)

  ctx.drawImage(
    video,
    boxX, boxY, boxW, boxH,
    0, 0, outW, outH
  )
  ctx.restore()

  return canvas.toDataURL('image/jpeg', 0.88)
}

/**
 * Đăng ký / cập nhật mẫu khuôn mặt cho một đồng chí (chair/admin nạp mẫu).
 * Gửi 1 khung hình; server tính embedding + lưu.
 */
export async function registerFaceForMember(userId: string, video: HTMLVideoElement): Promise<{ ok: boolean; message?: string }> {
  const image = captureFrame(video)
  if (!image) return { ok: false, message: 'Camera chưa sẵn sàng. Hãy đợi vài giây rồi thử lại.' }
  const result = await api('/api/members/' + userId + '/face', 'POST', { image })
  return result.ok ? { ok: true, message: 'Đã đăng ký khuôn mặt thành công.' } : { ok: false, message: result.error }
}

async function postFaceMatch(
  image: string,
  meetingId?: string,
  geo?: { lat: number; lng: number } | null,
) {
  const result = await api<{ matched: boolean; confidence: number; attended?: boolean; user?: { id: string; name: string; initials?: string; role?: string }; distanceMeters?: number | null }>(
    '/api/face/match',
    'POST',
    {
      image,
      meetingId,
      lat: geo?.lat,
      lng: geo?.lng,
    },
  )
  if (!result.ok || !result.data) return { ok: false, matched: false, confidence: 0, message: result.error }
  return {
    ok: true,
    matched: result.data.matched,
    confidence: result.data.confidence,
    user: result.data.user,
    distanceMeters: result.data.distanceMeters,
  }
}

/**
 * Nhận diện khuôn mặt (1 khung hình) và khớp với cơ sở dữ liệu trên server.
 * Các thông báo lỗi (không thấy mặt, nhiều mặt, dịch vụ chưa chạy) đến từ server.
 */
export async function matchFaceOnServer(
  video: HTMLVideoElement,
  meetingId?: string,
  geo?: { lat: number; lng: number } | null,
): Promise<{ ok: boolean; matched: boolean; confidence: number; user?: { id: string; name: string; initials?: string; role?: string }; distanceMeters?: number | null; message?: string }> {
  const image = captureFrame(video)
  if (!image) return { ok: false, matched: false, confidence: 0, message: 'Camera chưa sẵn sàng. Hãy đợi vài giây rồi thử lại.' }
  return postFaceMatch(image, meetingId, geo)
}

/**
 * Đảng viên tự nộp yêu cầu đăng ký khuôn mặt (chờ quản trị duyệt).
 */
export async function submitFaceRequest(video: HTMLVideoElement): Promise<{ ok: boolean; message?: string }> {
  const image = captureFrame(video)
  if (!image) return { ok: false, message: 'Camera chưa sẵn sàng. Hãy đợi vài giây rồi thử lại.' }
  const result = await api<{ status: string }>('/api/face-requests/self', 'POST', { image })
  return result.ok ? { ok: true, message: 'Yêu cầu đăng ký khuôn mặt đã được gửi, chờ quản trị viên duyệt.' } : { ok: false, message: result.error }
}

export async function getMyFaceRequestStatus(): Promise<{ status: string | null; created_at: string | null }> {
  const result = await api<{ status: string | null; created_at: string | null }>('/api/face-requests/self')
  return result.ok && result.data ? result.data : { status: null, created_at: null }
}
