import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, CheckCircle2, Edit3, Image as ImageIcon, Plus, Trash2, Upload, UserRound, X, ZoomIn } from 'lucide-react'
import { useAuth, type AuthUser } from '../auth'
import type { Member, MemberAward } from '../types'
import { Avatar, Badge, Card, PageIntro } from './ui'
import { DatePicker } from './DateTimePicker'
import { api } from '../lib/api'
import { compressImage } from '../lib/image'

interface ProfilePageProps {
  user: AuthUser
}

export function ProfilePage({ user }: ProfilePageProps) {
  const { updateUser } = useAuth()
  const [member, setMember] = useState<Member | null>(null)
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({
    name: user.name,
    dob: '',
    phone: '',
    email: '',
    joinedDate: '',
    partyBadge: '',
  })

  // Awards state
  const [awards, setAwards] = useState<MemberAward[]>([])
  const [addingAward, setAddingAward] = useState(false)
  const [savingAward, setSavingAward] = useState(false)
  const [newAwardName, setNewAwardName] = useState('')
  const [newAwardYear, setNewAwardYear] = useState(new Date().getFullYear().toString())
  const [newAwardImage, setNewAwardImage] = useState<string | null>(null)
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api<{ member: Member }>('/api/members/me').then(result => {
      if (result.ok && result.data) {
        const m = result.data.member
        setMember(m)
        setAwards(m.awards ?? [])
        setForm(current => ({ ...current, name: m.name ?? current.name, dob: m.dob ?? '', phone: m.phone ?? '', email: m.email ?? '', joinedDate: m.joinedDate ?? '', partyBadge: m.partyBadge ?? '' }))
      }
    }).catch(() => {})
  }, [])

  const update = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }))

  const handleSave = async () => {
    const result = await api<{ member: Member }>('/api/members/me', 'PATCH', {
      name: form.name,
      dob: form.dob || undefined,
      joinedDate: form.joinedDate || undefined,
      phone: form.phone || undefined,
      email: form.email || undefined,
      partyBadge: form.partyBadge || undefined,
    })
    if (result.ok && result.data) {
      setMember(result.data.member)
      setEditing(false)
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2500)
    } else {
      window.alert(result.error ?? 'Không lưu được. Vui lòng kiểm tra kết nối với API.')
    }
  }

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setUploadingAvatar(true)
      const compressed = await compressImage(file, 400, 400, 0.85)
      const result = await api<{ member: Member }>('/api/members/me/avatar', 'POST', { avatarUrl: compressed })
      setUploadingAvatar(false)
      if (result.ok && result.data) {
        setMember(result.data.member)
        updateUser({ avatarUrl: compressed })
      } else {
        window.alert(result.error ?? 'Không thể cập nhật ảnh đại diện.')
      }
    } catch {
      setUploadingAvatar(false)
      window.alert('Không thể đọc tệp ảnh. Vui lòng chọn ảnh định dạng JPG hoặc PNG.')
    } finally {
      if (avatarInputRef.current) avatarInputRef.current.value = ''
    }
  }

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const compressed = await compressImage(file)
      setNewAwardImage(compressed)
    } catch {
      window.alert('Không thể đọc tệp ảnh. Vui lòng chọn ảnh định dạng JPG hoặc PNG.')
    }
  }

  const handleAddAward = async () => {
    if (!newAwardName.trim() || savingAward) return
    setSavingAward(true)
    const result = await api<{ award: MemberAward }>('/api/members/me/awards', 'POST', {
      name: newAwardName.trim(),
      year: newAwardYear.trim() || new Date().getFullYear().toString(),
      imageUrl: newAwardImage,
    })
    setSavingAward(false)
    if (result.ok && result.data) {
      setAwards(prev => [result.data!.award, ...prev])
      setNewAwardName('')
      setNewAwardYear(new Date().getFullYear().toString())
      setNewAwardImage(null)
      setAddingAward(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    } else {
      window.alert(result.error ?? 'Không thể thêm khen thưởng. Vui lòng thử lại.')
    }
  }

  const handleDeleteAward = async (awardId: string) => {
    if (!window.confirm('Xác nhận xóa mục khen thưởng này?')) return
    const result = await api(`/api/members/me/awards/${awardId}`, 'DELETE')
    if (result.ok) {
      setAwards(prev => prev.filter(a => a.id !== awardId))
    } else {
      window.alert(result.error ?? 'Không thể xóa khen thưởng.')
    }
  }

  if (!member) {
    return (
      <div className="animate-in">
        <PageIntro
          eyebrow="THÔNG TIN TÀI KHOẢN"
          title="Hồ sơ của tôi"
          description="Đang tải dữ liệu hồ sơ..."
        />
        <div className="mt-6 rounded-2xl border border-line bg-white p-8 text-center text-sm text-muted">Đang tải hồ sơ...</div>
      </div>
    )
  }

  return (
    <div className="animate-in">
      <PageIntro
        eyebrow="THÔNG TIN TÀI KHOẢN"
        title="Hồ sơ của tôi"
      />
      <div className="grid gap-6 xl:grid-cols-[280px_1fr]">
        <Card className="h-fit overflow-hidden">
          <div className="flex flex-col items-center bg-navy px-5 py-7 text-center text-white">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarSelect}
            />

            <div
              className="relative group cursor-pointer"
              onClick={() => avatarInputRef.current?.click()}
              title="Nhấn để tải ảnh đổi avatar"
            >
              <Avatar
                initials={user.initials}
                imageUrl={member.avatarUrl}
                size={92}
                className="border-4 border-white/25 shadow-md group-hover:opacity-90 transition"
              />
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={e => {
                  e.stopPropagation()
                  avatarInputRef.current?.click()
                }}
                className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full border-2 border-navy bg-white text-navy hover:bg-gold hover:text-white transition shadow-sm"
                title="Tải ảnh lên để đổi avatar"
              >
                <Camera size={13} />
              </button>
            </div>

            {/* Tên và thông tin chức vụ */}
            <h3 className="mt-4 text-base font-semibold">{form.name}</h3>
            <p className="mt-1 text-xs text-white/65">{user.roleLabel}</p>
            <p className="mt-1 text-[11px] text-white/50">{member.unit}</p>

            {uploadingAvatar && (
              <p className="mt-2 text-[11px] text-gold font-medium animate-pulse">Đang cập nhật ảnh...</p>
            )}
          </div>
          <div className="p-5">
            <div className="flex items-center gap-2 text-xs text-emerald-700">
              <CheckCircle2 size={15} /> Tài khoản đang hoạt động
            </div>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-6">
            <div className="mb-5 flex items-center justify-between border-b border-line pb-4">
              <div>
                <h3 className="text-base font-semibold">Thông tin cá nhân</h3>
                <p className="mt-1 text-xs text-muted">Thông tin cơ bản của tài khoản</p>
              </div>
              {!editing && (
                <button onClick={() => setEditing(true)} className="secondary-btn">
                  <Edit3 size={14} /> Chỉnh sửa
                </button>
              )}
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <InfoField label="Họ và tên" value={form.name} editing={editing} onChange={v => update('name', v)} />
                <InfoField label="Ngày sinh" value={form.dob} editing={editing} isDate={true} dateMinYear={1930} dateMaxYear={new Date().getFullYear()} onChange={v => update('dob', v)} placeholder="Chọn ngày sinh" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <InfoField label="Số điện thoại" value={form.phone} editing={editing} onChange={v => update('phone', v)} />
                <InfoField label="Email" value={form.email} editing={editing} onChange={v => update('email', v)} placeholder="Chưa cập nhật" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <InfoField label="Đơn vị / Chi bộ" value={member.unit} />
                <InfoField label="Chức vụ" value={user.roleLabel} />
              </div>
            </div>
            {editing && (
              <div className="mt-5 flex justify-end gap-2">
                <button onClick={() => setEditing(false)} className="secondary-btn">Hủy</button>
                <button onClick={handleSave} className="primary-btn">Lưu thay đổi</button>
              </div>
            )}
            {saved && <p className="mt-4 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-700">Đã lưu thông tin.</p>}
          </Card>

          <Card className="p-6">
            <div className="mb-5 flex items-center justify-between border-b border-line pb-4">
              <div>
                <h3 className="text-base font-semibold">Thông tin Đảng</h3>
                <p className="mt-1 text-xs text-muted">Quá trình tham gia và ghi nhận</p>
              </div>
              {!editing && (
                <button onClick={() => setEditing(true)} className="secondary-btn">
                  <Edit3 size={14} /> Chỉnh sửa
                </button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <InfoField label="Ngày vào Đảng" value={form.joinedDate} editing={editing} isDate={true} dateMinYear={1950} dateMaxYear={new Date().getFullYear()} onChange={v => update('joinedDate', v)} placeholder="Chọn ngày vào Đảng" />
              <InfoField label="Huy hiệu Đảng" value={form.partyBadge} editing={editing} onChange={v => update('partyBadge', v)} placeholder="vd: 20 năm tuổi Đảng" />
            </div>

            {/* Awards Section */}
            <div className="mt-7 border-t border-line pt-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-ink">Khen thưởng & Danh hiệu đã ghi nhận</p>
                  <p className="text-[11px] text-muted">Đồng chí có thể tự bổ sung các danh hiệu và đính kèm ảnh giấy khen.</p>
                </div>
                {!addingAward && (
                  <button
                    type="button"
                    onClick={() => setAddingAward(true)}
                    className="secondary-btn text-xs py-1.5 px-3 flex items-center gap-1.5 font-medium text-navy hover:text-red transition"
                  >
                    <Plus size={14} /> Thêm khen thưởng
                  </button>
                )}
              </div>

              {addingAward && (
                <div className="mb-4 rounded-2xl border border-line bg-canvas p-4 animate-in space-y-3">
                  <p className="text-xs font-bold text-navy">Thêm khen thưởng mới</p>
                  <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
                    <div>
                      <label className="text-[11px] font-medium text-muted block mb-1">Tên khen thưởng / danh hiệu</label>
                      <input
                        value={newAwardName}
                        onChange={e => setNewAwardName(e.target.value)}
                        placeholder="vd: Đảng viên hoàn thành xuất sắc nhiệm vụ"
                        className="form-input text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-muted block mb-1">Năm khen thưởng</label>
                      <input
                        value={newAwardYear}
                        onChange={e => setNewAwardYear(e.target.value)}
                        placeholder="2025"
                        className="form-input text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-muted block mb-1.5">Ảnh giấy khen / chứng nhận (nếu có)</label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleImageSelect}
                        className="hidden"
                        id="award-image-input"
                      />
                      <label
                        htmlFor="award-image-input"
                        className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-navy hover:border-red hover:text-red transition"
                      >
                        <Upload size={14} /> {newAwardImage ? 'Đổi ảnh khác' : 'Chọn ảnh giấy khen'}
                      </label>
                      {newAwardImage && (
                        <div className="flex items-center gap-2">
                          <img
                            src={newAwardImage}
                            alt="Xem trước giấy khen"
                            className="h-10 w-10 rounded-lg object-cover border border-line cursor-pointer"
                            onClick={() => setPreviewImage({ url: newAwardImage, title: 'Ảnh giấy khen vừa chọn' })}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setNewAwardImage(null)
                              if (fileInputRef.current) fileInputRef.current.value = ''
                            }}
                            className="text-xs text-red hover:underline font-medium"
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
                        setAddingAward(false)
                        setNewAwardName('')
                        setNewAwardImage(null)
                        if (fileInputRef.current) fileInputRef.current.value = ''
                      }}
                      className="secondary-btn text-xs py-1.5 px-3"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={savingAward || !newAwardName.trim()}
                      onClick={handleAddAward}
                      className="primary-btn text-xs py-1.5 px-4 disabled:opacity-50"
                    >
                      {savingAward ? 'Đang lưu...' : 'Lưu khen thưởng'}
                    </button>
                  </div>
                </div>
              )}

              {awards.length ? (
                <div className="space-y-2.5">
                  {awards.map(award => (
                    <div key={award.id} className="flex items-center gap-3 rounded-xl border border-line p-3 bg-white hover:border-line/80 transition">
                      {award.imageUrl ? (
                        <div
                          className="relative group/thumb cursor-pointer shrink-0"
                          onClick={() => setPreviewImage({ url: award.imageUrl!, title: `${award.name} (${award.year})` })}
                          title="Bấm để xem ảnh giấy khen"
                        >
                          <img
                            src={award.imageUrl}
                            alt={award.name}
                            className="h-11 w-11 rounded-lg object-cover border border-line"
                          />
                          <div className="absolute inset-0 bg-black/40 rounded-lg opacity-0 group-hover/thumb:opacity-100 flex items-center justify-center text-white transition">
                            <ZoomIn size={14} />
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gold/15 text-gold font-bold text-base">
                          ★
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-ink line-clamp-1">{award.name}</p>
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
                      <button
                        type="button"
                        onClick={() => handleDeleteAward(award.id)}
                        className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red transition"
                        title="Xóa khen thưởng này"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </Card>
        </div>
      </div>

      {/* Lightbox Preview Modal */}
      {previewImage && createPortal(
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

function InfoField({
  label,
  value,
  editing = false,
  onChange,
  placeholder,
  isDate = false,
  dateMinYear,
  dateMaxYear,
}: {
  label: string
  value: string
  editing?: boolean
  onChange?: (value: string) => void
  placeholder?: string
  isDate?: boolean
  dateMinYear?: number
  dateMaxYear?: number
}) {
  return (
    <label className="block">
      <span className="text-[10px] uppercase tracking-wider text-muted">{label}</span>
      {editing && onChange ? (
        isDate ? (
          <div className="mt-1">
            <DatePicker
              value={value}
              onChange={onChange}
              minYear={dateMinYear ?? 1940}
              maxYear={dateMaxYear ?? 2030}
              placeholder={placeholder ?? 'Chọn ngày/tháng/năm'}
            />
          </div>
        ) : (
          <input
            value={value}
            onChange={event => onChange(event.target.value)}
            placeholder={placeholder}
            className="form-input mt-1"
          />
        )
      ) : (
        <span className="mt-1 flex min-h-[24px] items-center gap-2 text-sm font-semibold text-ink">
          {value || placeholder || 'Chưa cập nhật'}
          {label === 'Họ và tên' && <UserRound size={13} className="text-muted" />}
        </span>
      )}
    </label>
  )
}
