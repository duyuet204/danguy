import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Image as ImageIcon, Plus, Trash2, Upload, X, ZoomIn } from 'lucide-react'
import { Avatar, Badge } from './ui'
import { api } from '../lib/api'
import { compressImage } from '../lib/image'
import type { Member, MemberAward } from '../types'

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-canvas p-3">
      <p className="text-[10px] uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
    </div>
  )
}

export function MemberProfile({
  member,
  canEditAwards,
  onClose,
}: {
  member: Member
  canEditAwards: boolean
  onClose?: () => void
}) {
  const [awards, setAwards] = useState<MemberAward[]>(member.awards ?? [])
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const [awardName, setAwardName] = useState('')
  const [awardYear, setAwardYear] = useState(new Date().getFullYear().toString())
  const [awardImage, setAwardImage] = useState<string | null>(null)
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const compressed = await compressImage(file)
      setAwardImage(compressed)
    } catch {
      window.alert('Không thể đọc file ảnh. Vui lòng chọn ảnh định dạng JPG/PNG.')
    }
  }

  const addAward = async () => {
    if (!awardName.trim() || saving) return
    setSaving(true)
    const result = await api<{ award: MemberAward }>(`/api/members/${member.id}/awards`, 'POST', {
      name: awardName.trim(),
      year: awardYear.trim() || new Date().getFullYear().toString(),
      imageUrl: awardImage,
    })
    setSaving(false)
    if (result.ok && result.data) {
      setAwards(current => [result.data!.award, ...current])
      setAwardName('')
      setAwardYear(new Date().getFullYear().toString())
      setAwardImage(null)
      setAdding(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    } else {
      window.alert(result.error ?? 'Không lưu được khen thưởng. Kiểm tra backend.')
    }
  }

  const deleteAward = async (awardId: string) => {
    if (!window.confirm('Xác nhận xóa mục khen thưởng này?')) return
    const result = await api(`/api/members/${member.id}/awards/${awardId}`, 'DELETE')
    if (result.ok) setAwards(current => current.filter(item => item.id !== awardId))
  }

  const roleLabel =
    member.role === 'admin' ? 'Quản trị viên' : member.role === 'chair' ? 'Chủ trì cuộc họp' : 'Đảng viên'

  return (
    <div className="flex flex-col">
      <div className="flex items-start justify-between border-b border-line pb-5">
        <div className="flex items-center gap-4">
          <Avatar initials={member.initials} imageUrl={member.avatarUrl} size={64} />
          <div>
            <p className="eyebrow">HỒ SƠ ĐẢNG VIÊN</p>
            <h3 className="mt-1 text-xl font-bold text-navy">{member.name}</h3>
            <p className="mt-1 text-xs text-muted">
              {roleLabel} · {member.unit}
            </p>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="icon-btn">
            <X size={18} />
          </button>
        )}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Info label="Ngày sinh" value={member.dob ?? 'Chưa cập nhật'} />
        <Info label="Ngày vào Đảng" value={member.joinedDate ?? 'Chưa cập nhật'} />
        <Info label="Số điện thoại" value={member.phone ?? 'Chưa cập nhật'} />
        <Info label="Huy hiệu Đảng" value={member.partyBadge ?? 'Chưa cập nhật'} />
      </div>

      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold">Khen thưởng</h4>
            <p className="mt-1 text-[11px] text-muted">Các danh hiệu, hình thức khen thưởng và ảnh giấy khen</p>
          </div>
          {canEditAwards && (
            <button onClick={() => setAdding(!adding)} className="secondary-btn text-xs py-1.5 px-3">
              <Plus size={14} /> Thêm khen thưởng
            </button>
          )}
        </div>

        {adding && (
          <div className="mb-4 rounded-xl bg-canvas p-4 border border-line space-y-3 animate-in">
            <div className="grid gap-2 sm:grid-cols-[1fr_110px]">
              <input
                value={awardName}
                onChange={e => setAwardName(e.target.value)}
                placeholder="Tên khen thưởng / danh hiệu"
                className="form-input mt-0 text-xs"
              />
              <input
                value={awardYear}
                onChange={e => setAwardYear(e.target.value)}
                placeholder="Năm"
                className="form-input mt-0 text-xs"
              />
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageSelect}
                className="hidden"
                id="member-award-img"
              />
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor="member-award-img"
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:text-red hover:border-red transition"
                >
                  <Upload size={13} /> {awardImage ? 'Đổi ảnh giấy khen' : 'Đính kèm ảnh giấy khen'}
                </label>
                {awardImage && (
                  <div className="flex items-center gap-2">
                    <img
                      src={awardImage}
                      alt="Ảnh giấy khen"
                      className="h-9 w-9 rounded-md object-cover border border-line cursor-pointer"
                      onClick={() => setPreviewImage({ url: awardImage, title: 'Ảnh giấy khen' })}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setAwardImage(null)
                        if (fileInputRef.current) fileInputRef.current.value = ''
                      }}
                      className="text-xs text-red hover:underline"
                    >
                      Xóa ảnh
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-line/60">
              <button
                type="button"
                onClick={() => {
                  setAdding(false)
                  setAwardName('')
                  setAwardImage(null)
                  if (fileInputRef.current) fileInputRef.current.value = ''
                }}
                className="secondary-btn text-xs py-1.5 px-3"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void addAward()}
                disabled={saving || !awardName.trim()}
                className="primary-btn text-xs py-1.5 px-3"
              >
                {saving ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
          </div>
        )}

        {awards.length ? (
          <div className="space-y-2">
            {awards.map(award => (
              <div key={award.id} className="flex items-center gap-3 rounded-xl border border-line p-3 bg-white">
                {award.imageUrl ? (
                  <div
                    className="relative group cursor-pointer shrink-0"
                    onClick={() => setPreviewImage({ url: award.imageUrl!, title: `${award.name} (${award.year})` })}
                    title="Bấm để xem ảnh giấy khen"
                  >
                    <img
                      src={award.imageUrl}
                      alt={award.name}
                      className="h-10 w-10 rounded-lg object-cover border border-line"
                    />
                    <div className="absolute inset-0 bg-black/40 rounded-lg opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition">
                      <ZoomIn size={13} />
                    </div>
                  </div>
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gold/15 text-gold font-bold">
                    ★
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-ink line-clamp-1">{award.name}</p>
                  {award.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewImage({ url: award.imageUrl!, title: `${award.name} (${award.year})` })}
                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-navy font-medium hover:text-red hover:underline"
                    >
                      <ImageIcon size={11} /> Có ảnh giấy khen
                    </button>
                  )}
                </div>
                <Badge tone="gold">{award.year}</Badge>
                {canEditAwards && (
                  <button
                    onClick={() => void deleteAward(award.id)}
                    className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red transition"
                    title="Xóa khen thưởng này"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">
            Chưa có khen thưởng được ghi nhận
          </div>
        )}
      </div>

      {onClose && (
        <div className="mt-6 flex justify-end">
          <button onClick={onClose} className="primary-btn">
            Đóng hồ sơ
          </button>
        </div>
      )}

      {/* Lightbox Preview Modal */}
      {previewImage &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-in"
            onClick={() => setPreviewImage(null)}
          >
            <div
              className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5 bg-canvas">
                <div className="flex items-center gap-2">
                  <ImageIcon size={16} className="text-navy" />
                  <h4 className="text-xs font-bold text-navy line-clamp-1">{previewImage.title}</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="rounded-lg p-1 text-muted hover:bg-white hover:text-ink transition"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="p-3 flex items-center justify-center bg-black/5 overflow-auto max-h-[75vh]">
                <img
                  src={previewImage.url}
                  alt={previewImage.title}
                  className="max-h-[70vh] w-auto rounded-lg object-contain shadow"
                />
              </div>
              <div className="border-t border-line px-5 py-2.5 text-right bg-white">
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="secondary-btn text-xs py-1.5 px-3"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  )
}
