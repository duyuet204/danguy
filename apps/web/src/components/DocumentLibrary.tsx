import { useEffect, useRef, useState } from 'react'
import { FileText, Upload, Download, Trash2 } from 'lucide-react'
import { api, downloadFile } from '../lib/api'
import { can, useAuth } from '../auth'
import { PageIntro, Card, Badge } from './ui'
import type { DocumentItem, DocumentCategory } from '../types'

const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  nguy_quyet: 'Dự thảo nghị quyết / Báo cáo',
  bao_cao: 'Báo cáo',
  thong_bao: 'Bản tin nội bộ',
  van_ban: 'Văn bản / Chỉ thị',
}

export function DocumentLibrary() {
  const { user } = useAuth()
  const [docs, setDocs] = useState<DocumentItem[] | null>(null)
  const [category, setCategory] = useState<'all' | DocumentCategory>('all')
  const [uploading, setUploading] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState<DocumentCategory>('van_ban')
  const [error, setError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const canManage = can(user!.role, 'documents-upload')

  const load = () => {
    setError('')
    api<{ documents: DocumentItem[] }>('/api/documents').then(result => {
      if (result.ok && result.data) setDocs(result.data.documents)
      else setError(result.error ?? 'Không tải được danh sách tài liệu.')
    })
  }
  useEffect(load, [])

  const shown = (docs ?? []).filter(d => category === 'all' || d.category === category)

  const handleUpload = async (file: File) => {
    setUploading(true)
    setError('')
    const formData = new FormData()
    formData.append('file', file)
    formData.append('title', newTitle.trim() || file.name)
    formData.append('category', newCategory)
    const result = await api<{ document: DocumentItem }>('/api/documents', 'POST', undefined, formData)
    setUploading(false)
    setNewTitle('')
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (result.ok) {
      load()
    } else {
      setError(result.error ?? 'Không tải tài liệu lên được.')
    }
  }

  const handleDownload = async (doc: DocumentItem) => {
    const result = await downloadFile(`/api/documents/${doc.id}/download`, doc.fileName)
    if (!result.ok) window.alert(result.error ?? 'Không tải về được.')
  }

  const handleDelete = async (doc: DocumentItem) => {
    if (!window.confirm(`Xác nhận xóa tài liệu "${doc.title}"?`)) return
    const result = await api(`/api/documents/${doc.id}`, 'DELETE')
    if (result.ok) load()
    else window.alert(result.error ?? 'Không xóa được.')
  }

  return (
    <div className="animate-in">
      <PageIntro
        eyebrow="THƯ VIỆN TÀI LIỆU"
        title="Tài liệu sinh hoạt"
        description="Lưu trữ văn kiện, báo cáo, bản tin và văn bản chỉ đạo để đảng viên đọc trước khi họp."
      />

      {canManage && (
        <Card className="mb-5 p-5">
          <p className="mb-3 text-xs font-semibold text-navy">Tải tài liệu lên</p>
          <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_auto]">
            <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Tên tài liệu (vd: Dự thảo nghị quyết tháng 12)" className="form-input" />
            <select value={newCategory} onChange={e => setNewCategory(e.target.value as DocumentCategory)} className="form-input">
              {(Object.keys(CATEGORY_LABELS) as DocumentCategory[]).map(key => <option key={key} value={key}>{CATEGORY_LABELS[key]}</option>)}
            </select>
            <label className="primary-btn cursor-pointer justify-center">
              <Upload size={15} /> {uploading ? 'Đang tải...' : 'Chọn file'}
              <input ref={fileInputRef} type="file" className="hidden" accept=".pdf,.docx,.doc,.pptx,.ppt,.txt,.xls,.xlsx" onChange={e => { const file = e.target.files?.[0]; if (file) void handleUpload(file) }} />
            </label>
          </div>
          {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red">{error}</p>}
        </Card>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        <button onClick={() => setCategory('all')} className={`filter-btn ${category === 'all' ? 'active' : ''}`}>Tất cả</button>
        {(Object.keys(CATEGORY_LABELS) as DocumentCategory[]).map(key => (
          <button key={key} onClick={() => setCategory(key)} className={`filter-btn ${category === key ? 'active' : ''}`}>{CATEGORY_LABELS[key]}</button>
        ))}
      </div>

      <div className="space-y-3">
        {docs === null && !error && <Card className="p-8 text-center text-xs text-muted">Đang tải danh sách tài liệu...</Card>}
        {error && <Card className="p-5"><p className="text-xs text-red">{error}</p></Card>}
        {docs !== null && shown.length === 0 && !error && (
          <Card className="p-8 text-center text-xs text-muted">Chưa có tài liệu nào{canManage ? ' — hãy tải lên ở trên.' : ' trong mục này.'}</Card>
        )}
        {shown.map(doc => (
          <Card key={doc.id} className="flex items-center gap-4 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy/5 text-navy"><FileText size={20} /></div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-navy">{doc.title}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                <Badge tone="navy">{CATEGORY_LABELS[doc.category] ?? doc.category}</Badge>
                <span>{doc.fileName}</span>
                {doc.size != null && <span>· {(doc.size / 1024).toFixed(0)} KB</span>}
                {doc.uploadedByName && <span>· bởi {doc.uploadedByName}</span>}
                {doc.meetingTitle && <span>· {doc.meetingTitle}</span>}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => void handleDownload(doc)} className="secondary-btn text-xs py-1.5 px-2.5"><Download size={14} /> Tải về</button>
              {can(user!.role, 'documents-delete') && (
                <button onClick={() => void handleDelete(doc)} title="Xóa tài liệu" className="secondary-btn text-xs py-1.5 px-2.5 text-red/70 hover:bg-red-50 hover:text-red"><Trash2 size={14} /></button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
