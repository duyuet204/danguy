import { useState, useMemo, useEffect, useRef } from 'react'
import {
  Plus, CalendarPlus, Clock3, MapPin, CheckCircle2,
  Trash2, Pencil, Search, X, BookOpen, Check, RotateCcw,
  Bookmark, ChevronLeft, ChevronRight, SlidersHorizontal
} from 'lucide-react'
import { Card, PageIntro } from './ui'

export interface MeetingTemplate {
  id: string
  title: string
  code: string
  category: 'branch_regular' | 'branch_thematic' | 'commitee_monthly' | 'party_year_end' | 'custom'
  categoryLabel: string
  legalBasis: string
  frequency: string
  durationMinutes: number
  location: string
  purpose: string
  keyNotes: string
  agendaItems: string[]
  documentsNeeded: string[]
  isCustom?: boolean
}

// 4 Loại hình cuộc họp và sinh hoạt định kỳ chuẩn hóa, nội dung súc tích theo Chỉ thị 50-CT/TW & Hướng dẫn 42-HD/BTCTW
const OFFICIAL_TEMPLATES: MeetingTemplate[] = [
  {
    id: 'tmpl-branch-regular',
    code: 'HD42-SHCB-TK',
    title: 'Sinh hoạt Chi bộ thường kỳ',
    category: 'branch_regular',
    categoryLabel: 'Chi bộ thường kỳ',
    legalBasis: 'Chỉ thị 50-CT/TW & Hướng dẫn 42-HD/BTCTW',
    frequency: 'Ngày 03 hằng tháng (1 lần/tháng)',
    durationMinutes: 90,
    location: 'Phòng họp Chi bộ',
    purpose: 'Đánh giá công tác tháng qua, thảo luận và quyết nghị nhiệm vụ tháng tới theo Hướng dẫn 42.',
    keyNotes: 'Tổ chức ngày 03 hằng tháng. Tuyệt đối không lồng ghép họp chuyên môn.',
    agendaItems: [
      '1. Thông tin thời sự, phổ biến chỉ thị, nghị quyết mới (15p)',
      '2. Báo cáo đánh giá công tác tháng qua & kiểm điểm Chỉ thị 05 (20p)',
      '3. Thảo luận, tự phê bình và phê bình, đóng góp ý kiến (30p)',
      '4. Kết luận của Bí thư & biểu quyết thông qua nghị quyết (15p)',
      '5. Tự chấm điểm chất lượng buổi sinh hoạt theo Hướng dẫn 42 (10p)',
    ],
    documentsNeeded: [
      'Báo cáo công tác tháng & dự thảo phương hướng',
      'Văn bản chỉ đạo mới của Đảng ủy cấp trên',
      'Sổ ghi biên bản sinh hoạt chi bộ',
    ],
  },
  {
    id: 'tmpl-branch-thematic',
    code: 'HD42-SHCB-CD',
    title: 'Sinh hoạt Chi bộ theo chuyên đề',
    category: 'branch_thematic',
    categoryLabel: 'Chi bộ chuyên đề',
    legalBasis: 'Chỉ thị 50-CT/TW & Hướng dẫn 42-HD/BTCTW',
    frequency: '1 lần / Quý (Tối thiểu 4 lần/năm)',
    durationMinutes: 90,
    location: 'Hội trường A, tầng 2',
    purpose: 'Nghiên cứu, thảo luận sâu các vấn đề cấp thiết: Chỉ thị 05, chuyển đổi số, bồi dưỡng đảng viên mới.',
    keyNotes: 'Tổ chức riêng theo quý, không thay thế sinh hoạt thường kỳ.',
    agendaItems: [
      '1. Tuyên bố lý do, mục đích chuyên đề sinh hoạt (10p)',
      '2. Báo cáo đề dẫn chuyên đề (25p)',
      '3. Chi bộ thảo luận, đảng viên hiến kế thực tiễn (40p)',
      '4. Bí thư kết luận, phân công triển khai thực hiện (15p)',
    ],
    documentsNeeded: [
      'Báo cáo đề dẫn chuyên đề (chuẩn bị trước)',
      'Tài liệu nghiên cứu chuyên đề liên quan',
    ],
  },
  {
    id: 'tmpl-commitee-monthly',
    code: 'CT50-DNU-DK',
    title: 'Họp Đảng ủy cơ sở định kỳ',
    category: 'commitee_monthly',
    categoryLabel: 'Họp Đảng ủy',
    legalBasis: 'Điều lệ Đảng & Chỉ thị 50-CT/TW (2025)',
    frequency: '1 lần / Tháng (Định kỳ hằng tháng)',
    durationMinutes: 120,
    location: 'Phòng họp Đảng ủy',
    purpose: 'Lãnh đạo toàn diện nhiệm vụ chính trị, quốc phòng an ninh và công tác xây dựng Đảng toàn đơn vị.',
    keyNotes: 'Triệu tập toàn thể Đảng ủy viên; biểu quyết tập thể theo đa số.',
    agendaItems: [
      '1. Quán triệt nội dung trọng tâm kỳ họp (10p)',
      '2. Đánh giá lãnh đạo công tác chính trị, chuyên môn và cán bộ (30p)',
      '3. Thảo luận các tờ trình, đề án và nhiệm vụ tháng tới (45p)',
      '4. Biểu quyết nghị quyết & phân công nhiệm vụ Đảng ủy viên (15p)',
    ],
    documentsNeeded: [
      'Báo cáo công tác tháng của Ban Thường vụ',
      'Dự thảo Nghị quyết & các tờ trình công tác cán bộ',
    ],
  },
  {
    id: 'tmpl-party-year-end',
    code: 'CT50-TK-KL',
    title: 'Hội nghị tổng kết & kiểm điểm cuối năm',
    category: 'party_year_end',
    categoryLabel: 'Tổng kết & Kiểm điểm',
    legalBasis: 'Quy định kiểm điểm & Chỉ thị 50-CT/TW',
    frequency: 'Hằng năm (Tháng 11 - 12) hoặc 6 tháng (Sơ kết)',
    durationMinutes: 180,
    location: 'Hội trường lớn Đảng ủy',
    purpose: 'Tổng kết công tác năm, kiểm điểm tự phê bình và phê bình, bỏ phiếu xếp loại tổ chức Đảng & đảng viên.',
    keyNotes: 'Đánh giá thực chất, xếp loại đúng quy định của cấp trên.',
    agendaItems: [
      '1. Quán triệt mục đích, yêu cầu và quy chế kiểm điểm (15p)',
      '2. Báo cáo tổng kết công tác Đảng & kiểm điểm tập thể Đảng ủy (45p)',
      '3. Thảo luận, tự phê bình và phê bình (40p)',
      '4. Bỏ phiếu đánh giá xếp loại chất lượng tổ chức & đảng viên (30p)',
      '5. Biểu dương khen thưởng & bế mạc (15p)',
    ],
    documentsNeeded: [
      'Báo cáo tổng kết năm & bản kiểm điểm tập thể',
      'Bản kiểm điểm cá nhân & phiếu đánh giá xếp loại',
    ],
  },
]

const STORAGE_KEY = 'danguy_meeting_templates_v3'

interface MeetingPlansPageProps {
  onApplyTemplate: (template: { title: string; agenda: string; location: string }) => void
}

export function MeetingPlansPage({ onApplyTemplate }: MeetingPlansPageProps) {
  const [templates, setTemplates] = useState<MeetingTemplate[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch { }
    return OFFICIAL_TEMPLATES
  })

  // Lưu template vào localStorage khi thay đổi
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(templates))
    } catch { }
  }, [templates])

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | MeetingTemplate['category']>('all')
  const [filterMenuOpen, setFilterMenuOpen] = useState(false)
  const filterMenuRef = useRef<HTMLDivElement>(null)
  const [currentPage, setCurrentPage] = useState(1)

  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false)
      }
    }
    if (filterMenuOpen) {
      document.addEventListener('mousedown', handleOutside)
      document.addEventListener('touchstart', handleOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
    }
  }, [filterMenuOpen])
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<MeetingTemplate | null>(null)

  // Form State
  const [formTitle, setFormTitle] = useState('')
  const [formCode, setFormCode] = useState('')
  const [formCategory, setFormCategory] = useState<MeetingTemplate['category']>('custom')
  const [formLegalBasis, setFormLegalBasis] = useState('Chỉ thị số 50-CT/TW & Hướng dẫn 42-HD/BTCTW')
  const [formFrequency, setFormFrequency] = useState('Ngày 03 hằng tháng')
  const [formDuration, setFormDuration] = useState(90)
  const [formLocation, setFormLocation] = useState('Phòng họp Chi bộ')
  const [formPurpose, setFormPurpose] = useState('')
  const [formKeyNotes, setFormKeyNotes] = useState('')
  const [formAgendaText, setFormAgendaText] = useState('')
  const [formDocsText, setFormDocsText] = useState('')
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null)

  const openCreateModal = () => {
    setEditingTemplate(null)
    setFormTitle('')
    setFormCode(`KH-${Date.now().toString().slice(-4)}`)
    setFormCategory('custom')
    setFormLegalBasis('Điều lệ Đảng & Chỉ thị 50-CT/TW')
    setFormFrequency('Định kỳ')
    setFormDuration(90)
    setFormLocation('Phòng họp Chi bộ')
    setFormPurpose('')
    setFormKeyNotes('Chuẩn bị tài liệu trước kỳ họp.')
    setFormAgendaText('1. Thông tin thời sự, nghị quyết mới (15p)\n2. Báo cáo đánh giá công tác tháng (20p)\n3. Thảo luận, đóng góp ý kiến (30p)\n4. Kết luận & biểu quyết thông qua nghị quyết (15p)')
    setFormDocsText('Báo cáo công tác tháng\nDự thảo phương hướng, nghị quyết')
    setModalOpen(true)
  }

  const openEditModal = (tmpl: MeetingTemplate) => {
    setEditingTemplate(tmpl)
    setFormTitle(tmpl.title)
    setFormCode(tmpl.code)
    setFormCategory(tmpl.category)
    setFormLegalBasis(tmpl.legalBasis)
    setFormFrequency(tmpl.frequency)
    setFormDuration(tmpl.durationMinutes)
    setFormLocation(tmpl.location)
    setFormPurpose(tmpl.purpose)
    setFormKeyNotes(tmpl.keyNotes)
    setFormAgendaText(tmpl.agendaItems.join('\n'))
    setFormDocsText(tmpl.documentsNeeded.join('\n'))
    setModalOpen(true)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!formTitle.trim()) {
      alert('Vui lòng nhập tên kiểu cuộc họp.')
      return
    }

    const agendaItems = formAgendaText
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)

    const documentsNeeded = formDocsText
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)

    const categoryLabels: Record<MeetingTemplate['category'], string> = {
      branch_regular: 'Chi bộ thường kỳ',
      branch_thematic: 'Chi bộ chuyên đề',
      commitee_monthly: 'Họp Đảng ủy',
      party_year_end: 'Tổng kết & Kiểm điểm',
      custom: 'Tùy chỉnh riêng',
    }

    if (editingTemplate) {
      setTemplates(prev =>
        prev.map(t =>
          t.id === editingTemplate.id
            ? {
                ...t,
                title: formTitle.trim(),
                code: formCode.trim() || t.code,
                category: formCategory,
                categoryLabel: categoryLabels[formCategory],
                legalBasis: formLegalBasis.trim(),
                frequency: formFrequency.trim(),
                durationMinutes: Number(formDuration) || 90,
                location: formLocation.trim() || 'Phòng họp Chi bộ',
                purpose: formPurpose.trim(),
                keyNotes: formKeyNotes.trim(),
                agendaItems,
                documentsNeeded,
              }
            : t
        )
      )
    } else {
      const newTmpl: MeetingTemplate = {
        id: `tmpl-custom-${Date.now()}`,
        code: formCode.trim() || `KH-${Date.now().toString().slice(-4)}`,
        title: formTitle.trim(),
        category: formCategory,
        categoryLabel: categoryLabels[formCategory],
        legalBasis: formLegalBasis.trim(),
        frequency: formFrequency.trim(),
        durationMinutes: Number(formDuration) || 90,
        location: formLocation.trim() || 'Phòng họp Chi bộ',
        purpose: formPurpose.trim(),
        keyNotes: formKeyNotes.trim(),
        agendaItems,
        documentsNeeded,
        isCustom: true,
      }
      setTemplates(prev => [newTmpl, ...prev])
    }

    setModalOpen(false)
  }

  const handleDelete = (id: string, title: string) => {
    if (confirm(`Đồng chí có chắc chắn muốn xóa kiểu cuộc họp "${title}"?`)) {
      setTemplates(prev => prev.filter(t => t.id !== id))
    }
  }

  const handleResetDefaults = () => {
    if (confirm('Khôi phục danh mục 4 loại hình cuộc họp chuẩn theo Chỉ thị 50-CT/TW và Hướng dẫn 42-HD/BTCTW?')) {
      setTemplates(OFFICIAL_TEMPLATES)
      localStorage.removeItem(STORAGE_KEY)
      setCurrentPage(1)
    }
  }

  const handleApply = (tmpl: MeetingTemplate) => {
    const now = new Date()
    const month = now.getMonth() + 1
    const year = now.getFullYear()

    let suggestedTitle = tmpl.title
    if (tmpl.category === 'branch_regular') {
      suggestedTitle = `Sinh hoạt Chi bộ thường kỳ - Tháng ${month}/${year}`
    } else if (tmpl.category === 'branch_thematic') {
      suggestedTitle = `Sinh hoạt Chi bộ chuyên đề Quý ${Math.ceil(month / 3)}/${year}`
    } else if (tmpl.category === 'commitee_monthly') {
      suggestedTitle = `Họp Đảng ủy cơ sở định kỳ - Tháng ${month}/${year}`
    } else if (tmpl.category === 'party_year_end') {
      suggestedTitle = `Hội nghị kiểm điểm, tổng kết công tác Đảng năm ${year}`
    }

    const agenda = tmpl.agendaItems.join('\n')
    onApplyTemplate({
      title: suggestedTitle,
      agenda,
      location: tmpl.location,
    })

    setAppliedNotice(`Đã áp dụng mẫu "${tmpl.title}" vào kế hoạch tạo cuộc họp!`)
    setTimeout(() => setAppliedNotice(null), 4000)
  }

  // Danh sách đã lọc theo tìm kiếm và danh mục
  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase()
    return templates.filter(t => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false
      if (q) {
        const text = [t.title, t.code, t.purpose, t.frequency, t.location, t.legalBasis, ...t.agendaItems].join(' ').toLowerCase()
        if (!text.includes(q)) return false
      }
      return true
    })
  }, [templates, categoryFilter, search])

  // Phân trang: Hiển thị đúng 2 kiểu cuộc họp / trang
  const ITEMS_PER_PAGE = 2
  const totalPages = Math.max(1, Math.ceil(filteredTemplates.length / ITEMS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedTemplates = filteredTemplates.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE)

  return (
    <div className="animate-in space-y-4">
      {/* Thông báo đã áp dụng */}
      {appliedNotice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600" />
            <span>{appliedNotice}</span>
          </div>
          <button onClick={() => setAppliedNotice(null)} className="text-emerald-600 hover:text-emerald-900">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Page Intro */}
      <PageIntro
        eyebrow="QUY CHUẨN CÔNG TÁC ĐẢNG"
        title="Tạo kế hoạch cuộc họp"
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={handleResetDefaults}
              className="secondary-btn text-xs"
              title="Khôi phục danh mục chuẩn theo Chỉ thị 50 & Hướng dẫn 42"
            >
              <RotateCcw size={14} /> Khôi phục mẫu
            </button>
            <button onClick={openCreateModal} className="primary-btn text-xs">
              <Plus size={16} /> Thêm kiểu cuộc họp
            </button>
          </div>
        }
      />

      {/* Thanh tìm kiếm & Bộ lọc danh mục */}
      <div className="rounded-2xl border border-line bg-white p-3 sm:p-3.5 shadow-xs">
        <div className="flex flex-row gap-2 items-center">
          {/* Ô tìm kiếm */}
          <div className="relative flex-1 min-w-0">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={e => {
                setSearch(e.target.value)
                setCurrentPage(1)
              }}
              placeholder="Tìm theo tên kiểu họp, quy định, mã số..."
              className="form-input !mt-0 pl-10 pr-9 text-xs sm:text-sm w-full bg-canvas/40 focus:bg-white h-[40px] rounded-xl"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setCurrentPage(1)
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-navy transition p-1"
                title="Xóa tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Nút biểu tượng lọc sổ xuống danh mục */}
          <div className="relative shrink-0" ref={filterMenuRef}>
            <button
              type="button"
              onClick={() => setFilterMenuOpen(prev => !prev)}
              className={`relative flex h-[40px] w-[40px] items-center justify-center rounded-xl border transition cursor-pointer ${
                categoryFilter !== 'all'
                  ? 'border-red/40 bg-red-50 text-red ring-1 ring-red/20'
                  : 'border-line bg-canvas/40 text-slate-700 hover:bg-canvas/70 hover:text-navy'
              }`}
              title="Lọc theo danh mục"
              aria-label="Lọc theo danh mục"
            >
              <SlidersHorizontal size={17} />
              {categoryFilter !== 'all' && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red" />
              )}
            </button>

            {filterMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-40 w-48 rounded-2xl border border-line bg-white p-1.5 shadow-xl">
                {[
                  { key: 'all', label: 'Tất cả' },
                  { key: 'branch_regular', label: 'Thường kỳ' },
                  { key: 'branch_thematic', label: 'Chuyên đề' },
                  { key: 'commitee_monthly', label: 'Đảng ủy' },
                  { key: 'party_year_end', label: 'Tổng kết' },
                  { key: 'custom', label: 'Tùy chỉnh' },
                ].map(tab => {
                  const active = categoryFilter === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(tab.key as typeof categoryFilter)
                        setCurrentPage(1)
                        setFilterMenuOpen(false)
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs transition cursor-pointer ${
                        active
                          ? 'bg-red-50 text-red font-semibold'
                          : 'text-slate-700 hover:bg-canvas/70 hover:text-navy'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {active && <Check size={14} />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Danh sách các kiểu cuộc họp (Mỗi trang hiển thị 2 kiểu cuộc họp, nội dung súc tích) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {paginatedTemplates.map(tmpl => {
          const isRegular = tmpl.category === 'branch_regular'
          const isThematic = tmpl.category === 'branch_thematic'
          const isCommitee = tmpl.category === 'commitee_monthly'

          return (
            <Card
              key={tmpl.id}
              className={`p-4 sm:p-5 transition hover:shadow-md flex flex-col justify-between border-t-4 ${
                isRegular
                  ? 'border-t-red'
                  : isThematic
                  ? 'border-t-amber-500'
                  : isCommitee
                  ? 'border-t-navy'
                  : 'border-t-emerald-600'
              }`}
            >
              <div>
                {/* Header thẻ */}
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-red">
                        <Bookmark size={12} /> {tmpl.code}
                      </span>
                      <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-semibold flex items-center gap-1">
                        <Clock3 size={11} /> {tmpl.durationMinutes}p
                      </span>
                      <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-semibold flex items-center gap-1">
                        <MapPin size={11} /> {tmpl.location}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-navy leading-snug">{tmpl.title}</h3>
                  </div>

                  {/* Nút sửa / xóa */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEditModal(tmpl)}
                      className="p-1.5 text-muted hover:text-navy hover:bg-canvas rounded-lg transition cursor-pointer"
                      title="Chỉnh sửa kiểu họp này"
                    >
                      <Pencil size={14} />
                    </button>
                    {tmpl.isCustom && (
                      <button
                        onClick={() => handleDelete(tmpl.id, tmpl.title)}
                        className="p-1.5 text-muted hover:text-red hover:bg-red-50 rounded-lg transition cursor-pointer"
                        title="Xóa kiểu cuộc họp tùy chỉnh"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Mục đích & Thời gian */}
                <div className="bg-canvas/50 rounded-xl p-2.5 border border-line/60 mb-2.5 space-y-1 text-xs">
                  <p className="text-slate-700">
                    <strong className="text-navy font-semibold">Mục đích:</strong> {tmpl.purpose}
                  </p>
                  <p className="text-slate-600 flex items-center gap-1">
                    <strong className="text-red font-semibold">Thời gian:</strong> {tmpl.frequency}
                  </p>
                </div>

                {/* Khung chương trình rút gọn (Agenda) */}
                <div className="mb-2.5">
                  <p className="text-[11px] font-bold text-navy mb-1 flex items-center gap-1 uppercase tracking-wider">
                    <BookOpen size={12} className="text-red" />
                    Khung chương trình ({tmpl.agendaItems.length} bước):
                  </p>
                  <ul className="space-y-1 bg-white border border-line/70 rounded-xl p-2.5 text-xs text-slate-700">
                    {tmpl.agendaItems.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-1.5 leading-snug">
                        <span className="h-1.5 w-1.5 rounded-full bg-red shrink-0 mt-1.5" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

              </div>

              {/* Nút hành động: Áp dụng mẫu */}
              <div className="pt-2.5 border-t border-line/60 flex justify-end">
                <span className="sr-only">{tmpl.legalBasis}</span>
                <button
                  type="button"
                  onClick={() => handleApply(tmpl)}
                  className="primary-btn text-xs py-1.5 px-3"
                  title="Áp dụng mẫu này để tạo phiên họp"
                >
                  <CalendarPlus size={14} /> Tạo cuộc họp theo mẫu này
                </button>
              </div>
            </Card>
          )
        })}
      </div>

      {filteredTemplates.length === 0 && (
        <Card className="p-8 text-center text-xs text-muted">
          Không tìm thấy kiểu cuộc họp nào phù hợp với từ khóa "{search}".
        </Card>
      )}

      {/* Thanh phân trang phía dưới */}
      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center border-t border-line/70 pt-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-white text-muted hover:border-red hover:text-red disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
              title="Trang trước"
            >
              <ChevronLeft size={14} />
            </button>

            <div className="flex items-center gap-1 mx-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`flex h-8 min-w-[32px] px-2 items-center justify-center rounded-xl text-xs font-bold transition cursor-pointer ${
                    safePage === page
                      ? 'bg-red text-white shadow-xs'
                      : 'border border-line bg-white text-slate-700 hover:border-red hover:text-red hover:bg-red-50/40'
                  }`}
                >
                  {page}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-white text-muted hover:border-red hover:text-red disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
              title="Trang kế tiếp"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Modal Thêm / Chỉnh sửa kiểu cuộc họp */}
      {modalOpen && (
        <div className="modal-backdrop">
          <div className="w-full max-w-[600px] rounded-2xl bg-white p-5 shadow-float animate-in max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-line mb-3.5">
              <div>
                <h3 className="text-base font-bold text-navy">
                  {editingTemplate ? 'Chỉnh sửa kiểu cuộc họp' : 'Thêm kiểu cuộc họp mới'}
                </h3>
                <p className="text-xs text-muted">
                  Thiết lập khung chương trình và tài liệu chuẩn bị theo quy định của Chi bộ / Đảng ủy.
                </p>
              </div>
              <button onClick={() => setModalOpen(false)} className="icon-btn">
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              {/* Mã & Tên kiểu họp */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã hiệu</label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={e => setFormCode(e.target.value)}
                    placeholder="Ví dụ: HD42-SHCB-01"
                    className="form-input text-xs w-full"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên kiểu cuộc họp <span className="text-red">*</span>
                  </label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={e => setFormTitle(e.target.value)}
                    placeholder="Ví dụ: Sinh hoạt Chi bộ thường kỳ..."
                    className="form-input text-xs sm:text-sm w-full"
                    required
                  />
                </div>
              </div>

              {/* Phân loại & Căn cứ pháp lý */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phân loại</label>
                  <select
                    value={formCategory}
                    onChange={e => setFormCategory(e.target.value as typeof formCategory)}
                    className="form-input text-xs w-full bg-white cursor-pointer"
                  >
                    <option value="branch_regular">Sinh hoạt Chi bộ thường kỳ</option>
                    <option value="branch_thematic">Sinh hoạt Chi bộ chuyên đề</option>
                    <option value="commitee_monthly">Họp Đảng ủy cơ sở</option>
                    <option value="party_year_end">Hội nghị tổng kết & kiểm điểm</option>
                    <option value="custom">Tùy chỉnh riêng</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Căn cứ pháp lý</label>
                  <input
                    type="text"
                    value={formLegalBasis}
                    onChange={e => setFormLegalBasis(e.target.value)}
                    placeholder="Chỉ thị 50 & Hướng dẫn 42..."
                    className="form-input text-xs w-full"
                  />
                </div>
              </div>

              {/* Chu kỳ & Thời lượng & Địa điểm */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Thời gian quy định</label>
                  <input
                    type="text"
                    value={formFrequency}
                    onChange={e => setFormFrequency(e.target.value)}
                    placeholder="Ngày 03 hằng tháng..."
                    className="form-input text-xs w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Thời lượng (phút)</label>
                  <input
                    type="number"
                    min={15}
                    max={480}
                    value={formDuration}
                    onChange={e => setFormDuration(Number(e.target.value))}
                    className="form-input text-xs w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Địa điểm gợi ý</label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={e => setFormLocation(e.target.value)}
                    placeholder="Phòng họp Chi bộ..."
                    className="form-input text-xs w-full"
                  />
                </div>
              </div>

              {/* Mục đích & Lưu ý */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mục đích cuộc họp</label>
                <textarea
                  value={formPurpose}
                  onChange={e => setFormPurpose(e.target.value)}
                  placeholder="Mô tả mục tiêu ngắn gọn..."
                  rows={2}
                  className="form-input text-xs w-full leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lưu ý bắt buộc</label>
                <input
                  type="text"
                  value={formKeyNotes}
                  onChange={e => setFormKeyNotes(e.target.value)}
                  placeholder="Ví dụ: Không lồng ghép họp chuyên môn..."
                  className="form-input text-xs w-full"
                />
              </div>

              {/* Khung chương trình (Agenda) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Khung chương trình (Mỗi dòng 1 bước)
                </label>
                <textarea
                  value={formAgendaText}
                  onChange={e => setFormAgendaText(e.target.value)}
                  placeholder="1. Thông tin thời sự (15p)&#10;2. Báo cáo đánh giá tháng qua (20p)..."
                  rows={4}
                  className="form-input text-xs w-full font-mono leading-relaxed"
                />
              </div>

              {/* Tài liệu chuẩn bị */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tài liệu chuẩn bị (Mỗi dòng 1 loại tài liệu)
                </label>
                <textarea
                  value={formDocsText}
                  onChange={e => setFormDocsText(e.target.value)}
                  placeholder="Báo cáo công tác tháng&#10;Dự thảo phương hướng, nghị quyết..."
                  rows={2}
                  className="form-input text-xs w-full leading-relaxed"
                />
              </div>

              {/* Nút hành động */}
              <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-line">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="secondary-btn text-xs"
                >
                  Hủy
                </button>
                <button type="submit" className="primary-btn text-xs">
                  <Check size={15} /> {editingTemplate ? 'Lưu thay đổi' : 'Thêm kiểu cuộc họp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
