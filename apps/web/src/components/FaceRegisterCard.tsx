import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Clock3, ShieldCheck, ScanFace, X } from 'lucide-react'
import { Card } from './ui'
import { getMyFaceRequestStatus, submitFaceRequest } from '../lib/face'

/**
 * Reusable camera card that lets a party member register/refresh their own face
 * and submit it for admin review. Opens the camera automatically when the face
 * is not yet approved.
 */
export function FaceRegisterCard({ onSubmitted }: { onSubmitted?: () => void }) {
  const [faceStatus, setFaceStatus] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [message, setMessage] = useState('')
  const [cameraReady, setCameraReady] = useState(false)
  const [showCamera, setShowCamera] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    getMyFaceRequestStatus().then(status => {
      setFaceStatus(status.status)
      if (status.status !== 'approved') setShowCamera(true)
    }).catch(() => setFaceStatus(null))
  }, [])

  useEffect(() => {
    if (!showCamera) return
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then(stream => {
      streamRef.current = stream
      if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play(); setCameraReady(true) }
    }).catch(() => setMessage('Không thể mở camera. Hãy cấp quyền camera cho trình duyệt.'))
    return () => streamRef.current?.getTracks().forEach(track => track.stop())
  }, [showCamera])

  const submit = async () => {
    if (!videoRef.current) return
    setScanning(true)
    setMessage('')
    const result = await submitFaceRequest(videoRef.current)
    setScanning(false)
    setMessage(result.message ?? '')
    if (result.ok) {
      setFaceStatus('pending')
      setShowCamera(false)
      onSubmitted?.()
    }
  }

  const statusIcon = faceStatus === 'approved' ? <CheckCircle2 size={15} /> : faceStatus === 'pending' ? <Clock3 size={15} /> : <ScanFace size={15} />
  const statusText = faceStatus === 'approved' ? 'Khuôn mặt đã được duyệt, có thể dùng để điểm danh.' : faceStatus === 'pending' ? 'Yêu cầu đang chờ quản trị viên duyệt.' : 'Chưa đăng ký khuôn mặt.'
  const statusTone = faceStatus === 'approved' ? 'text-emerald-700' : faceStatus === 'pending' ? 'text-amber-700' : 'text-muted'

  return <Card className="overflow-hidden">
    <div className="border-b border-line px-5 py-4"><h3 className="text-sm font-semibold">Đăng ký khuôn mặt</h3><p className="mt-1 text-[11px] text-muted">Dùng để điểm danh tự động tại các cuộc họp</p></div>
    <div className="p-5">
      <div className={`flex items-center gap-2 text-xs font-medium ${statusTone}`}><span className={`flex h-8 w-8 items-center justify-center rounded-lg ${faceStatus === 'approved' ? 'bg-emerald-50' : faceStatus === 'pending' ? 'bg-amber-50' : 'bg-navy/5'}`}>{statusIcon}</span>{statusText}</div>
      {faceStatus === 'pending' && <p className="mt-3 text-[11px] leading-5 text-muted">Quản trị viên có thể duyệt hoặc từ chối. Khi được duyệt, khuôn mặt sẽ được kích hoạt cho điểm danh. <button onClick={() => setShowCamera(true)} className="font-semibold text-red">Nộp lại</button></p>}
      {showCamera && <div className="mt-4">
        <div className="relative flex h-[380px] sm:h-[420px] items-center justify-center overflow-hidden rounded-xl bg-navy-950">
          <video ref={videoRef} muted playsInline className={`absolute inset-0 h-full w-full object-cover -scale-x-100 ${cameraReady ? 'opacity-100' : 'opacity-0'}`} />
          <div className={`face-frame small ${scanning ? 'scanning' : ''}`}><div className="scan-line" /></div>
          <span className="absolute bottom-4 z-20 rounded-full bg-white/90 border border-navy/10 px-3.5 py-1.5 text-[11px] font-semibold text-navy shadow-md backdrop-blur-md">{cameraReady ? 'Sẵn sàng quét khuôn mặt' : 'Đang mở camera...'}</span>
        </div>
        {message && <p className={`mt-3 rounded-xl px-3 py-2.5 text-xs ${message.includes('chờ quản trị') ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red'}`}>{message}</p>}
        <div className="mt-3 flex justify-end gap-2">
          {faceStatus === 'pending' && <button className="secondary-btn" onClick={() => setShowCamera(false)}><X size={14} /> Đóng</button>}
          <button className="primary-btn" disabled={!cameraReady || scanning} onClick={submit}><ScanFace size={15} /> {scanning ? 'Đang quét...' : 'Gửi yêu cầu'}</button>
        </div>
      </div>}
      <p className="mt-4 flex items-center gap-1.5 text-[10px] text-muted"><ShieldCheck size={12} className="text-emerald-600" /> Dữ liệu khuôn mặt được mã hóa và chỉ dùng cho điểm danh.</p>
    </div>
  </Card>
}
