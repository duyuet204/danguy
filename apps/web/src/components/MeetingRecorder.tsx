import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Mic, Pause, Play, RotateCcw, Square, Upload, X } from 'lucide-react'
import { api } from '../lib/api'

 type RecorderState = 'idle' | 'recording' | 'paused' | 'review' | 'uploading' | 'done' | 'error'

function formatDuration(seconds: number) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return [h, m, s].map((value, index) => index === 0 && h === 0 ? null : String(value).padStart(2, '0')).filter(Boolean).join(':') || '00:00'
}

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return ''
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type)) ?? ''
}

export function MeetingRecorder({ meetingId, onUploaded }: { meetingId: string; onUploaded: () => void }) {
  const [state, setState] = useState<RecorderState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [error, setError] = useState('')
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)

  useEffect(() => () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    streamRef.current?.getTracks().forEach(track => track.stop())
    if (audioUrl) URL.revokeObjectURL(audioUrl)
  }, [audioUrl])

  const startTimer = () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = window.setInterval(() => setSeconds(value => value + 1), 1000)
  }

  const stopTimer = () => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
  }

  const startRecording = async () => {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Trình duyệt không hỗ trợ ghi âm trực tiếp. Bạn có thể dùng file ghi âm có sẵn.')
      setState('error')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = pickMimeType()
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      chunksRef.current = []
      streamRef.current = stream
      mediaRecorderRef.current = recorder
      recorder.ondataavailable = event => { if (event.data.size > 0) chunksRef.current.push(event.data) }
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        setAudioBlob(blob)
        setAudioUrl(URL.createObjectURL(blob))
        setState('review')
        stream.getTracks().forEach(track => track.stop())
      }
      recorder.start(1000)
      setSeconds(0)
      setState('recording')
      startTimer()
    } catch {
      setError('Không thể truy cập microphone. Hãy cấp quyền microphone cho trình duyệt rồi thử lại.')
      setState('error')
    }
  }

  const stopRecording = () => {
    mediaRecorderRef.current?.stop()
    stopTimer()
  }

  const reset = () => {
    stopTimer()
    mediaRecorderRef.current = null
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    if (audioUrl) URL.revokeObjectURL(audioUrl)
    setAudioUrl(null)
    setAudioBlob(null)
    setSeconds(0)
    setError('')
    setState('idle')
  }

  const uploadRecording = async () => {
    if (!audioBlob) return
    setState('uploading')
    setError('')
    const formData = new FormData()
    const extension = audioBlob.type.includes('mp4') ? 'm4a' : audioBlob.type.includes('ogg') ? 'ogg' : 'webm'
    formData.append('audio', audioBlob, `meeting-${meetingId}.${extension}`)
    const result = await api<{ recordingId: string; minutesId: string; status: string }>(`/api/recordings/${meetingId}/recordings`, 'POST', undefined, formData)
    if (!result.ok) {
      setError(result.error ?? 'Không thể tải bản ghi lên.')
      setState('error')
      return
    }
    setState('done')
    onUploaded()
  }

  if (state === 'idle' || state === 'error') return (
    <div className="rounded-2xl border border-line bg-canvas/50 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy/10 text-navy"><Mic size={20} /></div>
          <div>
            <p className="text-xs font-semibold text-navy">Ghi âm cuộc họp</p>
            <p className="mt-1 text-[11px] leading-5 text-muted">Ghi âm để tự động tạo transcript và biên bản bằng AI.</p>
          </div>
        </div>
        <button type="button" onClick={startRecording} className="primary-btn text-xs py-2 px-3"><Mic size={14} /> Bắt đầu ghi âm</button>
      </div>
      {error && <p className="mt-3 rounded-lg bg-red-50 p-2.5 text-[11px] text-red">{error}</p>}
      <p className="mt-3 text-[10px] text-muted">Vui lòng thông báo và nhận sự đồng ý của người tham dự trước khi ghi âm.</p>
    </div>
  )

  if (state === 'recording' || state === 'paused') return (
    <div className={`rounded-2xl border p-5 ${state === 'recording' ? 'border-red/30 bg-red-50/40' : 'border-amber-300 bg-amber-50/50'}`}>
      <div className="text-center">
        <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-navy">
          <span className={`h-2.5 w-2.5 rounded-full ${state === 'recording' ? 'animate-pulse bg-red' : 'bg-amber-500'}`} />
          {state === 'recording' ? 'Đang ghi âm' : 'Đã tạm dừng'}
        </div>
        <p className="my-3 text-3xl font-bold tracking-wider text-navy">{formatDuration(seconds)}</p>
        <div className="mx-auto flex h-8 max-w-xs items-center justify-center gap-1 overflow-hidden opacity-70">
          {Array.from({ length: 28 }, (_, index) => <span key={index} className={`w-1 rounded-full bg-red ${state === 'recording' ? 'animate-pulse' : ''}`} style={{ height: `${8 + ((index * 17) % 22)}px`, animationDelay: `${index * 35}ms` }} />)}
        </div>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" onClick={() => { const recorder = mediaRecorderRef.current; if (!recorder) return; if (state === 'recording') { recorder.pause(); stopTimer(); setState('paused') } else { recorder.resume(); startTimer(); setState('recording') } }} className="secondary-btn text-xs py-2 px-3">
            {state === 'recording' ? <><Pause size={14} /> Tạm dừng</> : <><Play size={14} /> Tiếp tục</>}
          </button>
          <button type="button" onClick={stopRecording} className="rounded-xl bg-red px-3 py-2 text-xs font-semibold text-white hover:bg-red/90"><Square size={13} /> Dừng ghi âm</button>
        </div>
      </div>
    </div>
  )

  if (state === 'review') return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-navy">Xác nhận bản ghi âm</p>
          <p className="mt-1 text-[11px] text-muted">Thời lượng {formatDuration(seconds)} · {audioBlob ? `${(audioBlob.size / 1024 / 1024).toFixed(1)} MB` : ''}</p>
        </div>
        <button type="button" onClick={reset} className="rounded-lg p-1.5 text-muted hover:bg-canvas hover:text-navy" title="Ghi lại"><X size={16} /></button>
      </div>
      {audioUrl && <audio controls src={audioUrl} className="mt-3 w-full" />}
      {error && <p className="mt-3 rounded-lg bg-red-50 p-2.5 text-[11px] text-red">{error}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={reset} className="secondary-btn text-xs py-2 px-3"><RotateCcw size={13} /> Ghi lại</button>
        <button type="button" onClick={uploadRecording} className="primary-btn text-xs py-2 px-3"><Upload size={13} /> Dừng và tạo biên bản</button>
      </div>
    </div>
  )

  if (state === 'uploading') return <div className="flex items-center gap-2 rounded-xl bg-canvas p-4 text-xs font-medium text-muted"><span className="processing-dot" /> Đang tải bản ghi lên...</div>


  return <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-xs font-medium text-emerald-800"><CheckCircle2 size={16} /> Đã nhận bản ghi. Đang xử lý transcript và biên bản...</div>
}
