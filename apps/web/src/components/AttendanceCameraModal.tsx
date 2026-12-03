import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, RotateCcw, ScanFace, ShieldCheck, Video, X, XCircle } from 'lucide-react'
import { useAuth } from '../auth'
import { api } from '../lib/api'
import { getMyFaceRequestStatus, matchFaceOnServer } from '../lib/face'
import { calculateDistanceMeters, formatDistance, getCurrentPosition, type GeoCoordinates } from '../lib/geo'
import type { Meeting, MeetingWindow } from '../types'
import { FaceRegisterCard } from './FaceRegisterCard'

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

interface MyAttendanceRecord {
  userId: string
  time: string
  method: string
  confidence: number | null
  distanceMeters?: number | null
}

const RESCAN_DELAY_MS = 1200

export function AttendanceCameraModal({
  meeting,
  onClose,
  onAttended,
}: {
  meeting: Meeting
  onClose: () => void
  onAttended?: () => void
}) {
  const { user } = useAuth()
  const isMember = user?.role === 'member'
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rescanTimerRef = useRef<number | null>(null)

  const [faceStatus, setFaceStatus] = useState<string | null | undefined>(isMember ? undefined : 'approved')
  const [cameraReady, setCameraReady] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [preparingRescan, setPreparingRescan] = useState(false)
  const [cameraMessage, setCameraMessage] = useState('')
  const [scanModal, setScanModal] = useState<AttendanceScanModalData | null>(null)
  const [myAttendance, setMyAttendance] = useState<MyAttendanceRecord | null>(null)
  const [geo, setGeo] = useState<GeoCoordinates | null>(null)

  const requestGps = () => {
    getCurrentPosition()
      .then(coords => setGeo(coords))
      .catch(() => {
        // GPS errors are surfaced when scanning if required by the meeting.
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

  useEffect(() => {
    if (!isMember) return
    getMyFaceRequestStatus()
      .then(status => setFaceStatus(status.status))
      .catch(() => setFaceStatus(null))

    api<{ attendance: MyAttendanceRecord | null }>(`/api/meetings/${meeting.id}/attendance/me`).then(res => {
      if (res.ok && res.data?.attendance) setMyAttendance(res.data.attendance)
    })
  }, [isMember, meeting.id])

  useEffect(() => {
    if (isMember && faceStatus !== 'approved') return
    let active = true
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then(stream => {
        if (!active) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play()
          setCameraReady(true)
        }
      })
      .catch(() => {
        if (active) setCameraMessage('Không thể mở camera. Hãy cấp quyền camera cho trình duyệt.')
      })

    return () => {
      active = false
      streamRef.current?.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
  }, [isMember, faceStatus])

  const win: MeetingWindow | undefined = meeting.window
  const windowStatus = win?.status
  const windowOpen = win ? win.status === 'open' : meeting.status === 'live'
  const windowNotOpen = win?.status === 'not-open'

  const currentDistance =
    geo && meeting.lat != null && meeting.lng != null
      ? calculateDistanceMeters(geo.lat, geo.lng, meeting.lat, meeting.lng)
      : null

  const scan = async () => {
    if (!videoRef.current) return
    if (windowStatus !== undefined && windowStatus !== 'open') {
      const msg =
        windowStatus === 'not-open'
          ? 'Điểm danh chưa mở — mở từ 15 phút trước giờ họp.'
          : 'Đã kết thúc điểm danh (15 phút sau giờ họp).'
      setCameraMessage(msg)
      setScanModal({
        success: false,
        title: 'Điểm danh chưa khả dụng',
        message: msg,
      })
      return
    }

    if (meeting.requireGps && meeting.lat != null && meeting.lng != null) {
      if (!geo) {
        const msg = 'Cuộc họp yêu cầu định vị GPS. Vui lòng cấp quyền vị trí cho trình duyệt và thử lại.'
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
      const result = await matchFaceOnServer(videoRef.current, meeting.id, geo)
      if (result.matched) {
        const isSelf = result.user?.id === user?.id || result.user?.name === user?.name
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
            meetingTitle: meeting.title,
          })
          onAttended?.()
          if (isMember) {
            api<{ attendance: MyAttendanceRecord | null }>(`/api/meetings/${meeting.id}/attendance/me`).then(attResult => {
              if (attResult.ok && attResult.data?.attendance) setMyAttendance(attResult.data.attendance)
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

  return createPortal(
    <>
      <div className="modal-backdrop" onClick={onClose}>
        <div
          className="w-full max-w-[620px] rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-line/80 my-6 sm:my-10 animate-in"
          onClick={e => e.stopPropagation()}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow truncate">{meeting.title.toUpperCase()}</p>
              <h3 className="mt-1 text-lg sm:text-xl font-semibold text-navy">
                {isMember ? 'Điểm danh khuôn mặt' : 'Camera điểm danh cuộc họp'}
              </h3>
              <p className="mt-0.5 text-xs text-muted truncate">
                {meeting.location} · {meeting.time}
                {meeting.endTime ? ` - ${meeting.endTime}` : ''}
              </p>
            </div>
            <button type="button" onClick={onClose} className="icon-btn shrink-0" title="Đóng">
              <X size={18} />
            </button>
          </div>

          {isMember && faceStatus === undefined ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-muted">
              <span className="live-dot" /> Đang kiểm tra trạng thái khuôn mặt...
            </div>
          ) : isMember && faceStatus !== 'approved' ? (
            <FaceRegisterCard onSubmitted={() => setFaceStatus('pending')} />
          ) : (
            <>
              {isMember && myAttendance && (
                <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  <span className="flex items-center gap-2 font-medium">
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                    Đồng chí đã điểm danh có mặt lúc{' '}
                    {myAttendance.time
                      ? new Date(myAttendance.time.replace(' ', 'T') + 'Z').toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </span>
                </div>
              )}

              <div className="relative flex h-[380px] sm:h-[430px] items-center justify-center overflow-hidden rounded-xl bg-navy-950">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`absolute inset-0 h-full w-full object-cover -scale-x-100 ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
                />
                <div className={`face-frame small ${scanning ? 'scanning' : ''}`}>
                  <div className="scan-line" />
                </div>
                <span className="absolute bottom-4 z-20 mx-4 rounded-full bg-white/90 border border-navy/10 px-4 py-1.5 text-center text-[11px] font-semibold text-navy shadow-md backdrop-blur-md">
                  {cameraMessage || (cameraReady ? 'Sẵn sàng điểm danh' : 'Đang mở camera...')}
                </span>
                <Video size={36} className="absolute right-4 top-4 z-20 text-white/30" />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
                  <span>Dữ liệu khuôn mặt được bảo mật</span>
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <button type="button" className="secondary-btn" onClick={onClose}>
                    Đóng
                  </button>
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={!cameraReady || scanning || preparingRescan || !windowOpen}
                    onClick={() => void scan()}
                  >
                    <ScanFace size={15} />
                    {scanning
                      ? 'Đang quét...'
                      : preparingRescan
                        ? 'Đang chuẩn bị...'
                        : windowNotOpen
                          ? 'Chưa mở điểm danh'
                          : windowOpen
                            ? isMember
                              ? 'Điểm danh tôi'
                              : 'Quét điểm danh'
                            : 'Đã đóng'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {scanModal && (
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

              <p className="mt-2 text-xs leading-relaxed text-muted px-2">{scanModal.message}</p>

              {scanModal.success && scanModal.userName && (
                <div className="mt-5 rounded-2xl bg-canvas p-4 text-left border border-line/80 space-y-2 text-xs">
                  <div className="flex justify-between items-center pb-2 border-b border-line/60">
                    <span className="text-muted">Đảng viên:</span>
                    <strong className="text-sm font-bold text-navy">{scanModal.userName}</strong>
                  </div>
                  {scanModal.meetingTitle && (
                    <div className="flex justify-between items-center">
                      <span className="text-muted">Cuộc họp:</span>
                      <span className="font-medium text-navy text-right line-clamp-1 max-w-[240px]">
                        {scanModal.meetingTitle}
                      </span>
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
                      <span className="font-semibold text-emerald-700">{scanModal.distanceMeters}m (Hợp lệ)</span>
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
        </div>
      )}
    </>,
    document.body,
  )
}
