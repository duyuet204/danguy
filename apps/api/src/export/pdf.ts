import PDFDocument from 'pdfkit'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { MinutesDoc } from './minutes-doc.js'

type Pdf = InstanceType<typeof PDFDocument>

// Times New Roman TTF are deployment assets (see .gitignore: *.ttf). If the
// family is absent we fall back to pdfkit's built-in Type1 fonts (Times-Roman /
// Times-Bold). The .docx export remains the authoritative format.
const CANDIDATES = {
  regular: [
    join(process.cwd(), 'fonts', 'TimesNewRoman.ttf'),
    join(process.cwd(), '..', '..', 'fonts', 'TimesNewRoman.ttf'),
  ],
  bold: [
    join(process.cwd(), 'fonts', 'TimesNewRoman-Bold.ttf'),
    join(process.cwd(), '..', '..', 'fonts', 'TimesNewRoman-Bold.ttf'),
  ],
}

function findFont(paths: string[]): string | null {
  for (const p of paths) if (existsSync(p)) return p
  return null
}

export function renderMinutesPdf(doc: MinutesDoc): Promise<Buffer> {
  const buffers: Buffer[] = []
  const pdfDoc = new PDFDocument({ size: 'A4', margins: { top: 60, bottom: 60, left: 80, right: 80 } })
  pdfDoc.on('data', chunk => buffers.push(chunk))

  // Decide the font family: register TTF if both regular+bold are present,
  // otherwise fall back to pdfkit's built-in Type1 Times family.
  const reg = findFont(CANDIDATES.regular)
  const bol = findFont(CANDIDATES.bold)
  let FAMILY = 'Times-Roman'
  let BOLD_FAMILY = 'Times-Bold'
  if (reg && bol) {
    FAMILY = 'TimesNewRoman'
    BOLD_FAMILY = 'TimesNewRomanBold'
    pdfDoc.registerFont(FAMILY, reg)
    pdfDoc.registerFont(BOLD_FAMILY, bol)
  }

  function setFont(bold: boolean) {
    pdfDoc.font(bold ? BOLD_FAMILY : FAMILY)
  }

  return new Promise<Buffer>((resolve, reject) => {
    pdfDoc.on('end', () => resolve(Buffer.concat(buffers)))
    pdfDoc.on('error', reject)

    const contentW = pdfDoc.page.margins ? pdfDoc.page.width - (pdfDoc.page.margins as { left: number; right: number }).left - (pdfDoc.page.margins as { left: number; right: number }).right : 400

    // Tiêu ngữ + tên cơ quan
    setFont(false)
    pdfDoc.fontSize(14).text(doc.tiengNguoc, pdfDoc.page.width / 2, pdfDoc.page.margins?.top, { align: 'center', lineBreak: false })
    setFont(true)
    pdfDoc.fontSize(14).text(doc.coQuanBanHanh, pdfDoc.page.width / 2, pdfDoc.y + 2, { align: 'center', lineBreak: false })
    pdfDoc.moveDown(0.5)

    // Số ký hiệu + địa danh (góc phải)
    setFont(true)
    pdfDoc.fontSize(12).text(`Số: ${doc.soKieuHieu}`, pdfDoc.page.margins?.left ?? 80, pdfDoc.y, { align: 'right', width: contentW, lineBreak: false })
    pdfDoc.fontSize(12).text(doc.diaDanhNgayThang.toUpperCase(), pdfDoc.page.margins?.left ?? 80, pdfDoc.y + 2, { align: 'right', width: contentW, lineBreak: false })
    pdfDoc.moveDown(2)

    // Tiêu đề
    pdfDoc.fontSize(14).text(doc.tieuDe, pdfDoc.page.margins?.left ?? 80, pdfDoc.y + 8, { align: 'center', width: contentW }).moveDown(1.5)

    // Phần I
    sectionHeading(pdfDoc, setFont, 'I. NỘI DUNG SINH HOẠT CHÍNH', contentW)
    setFont(false)
    pdfDoc.fontSize(11).text(doc.noiDungChinh || '(không có nội dung)', undefined, undefined, { align: 'justify', width: contentW }).moveDown(1)

    // Phần II
    sectionHeading(pdfDoc, setFont, 'II. Ý KIẾN THẢO LUẬN VÀ KẾT LUẬN CỦA CHỦ TRÌ', contentW)
    setFont(false)
    pdfDoc.fontSize(11).text(doc.ketLuan || '(không có nội dung kết luận được ghi nhận)', undefined, undefined, { align: 'justify', width: contentW }).moveDown(1)

    // Phần III
    sectionHeading(pdfDoc, setFont, 'III. PHÂN CÔNG NHIỆM VỤ', contentW)
    if (doc.nhiemVu.length > 0) {
      const colW = [contentW * 0.22, contentW * 0.58, contentW * 0.2]
      const left = pdfDoc.page.margins?.left ?? 80
      for (const task of doc.nhiemVu) {
        const yBefore = pdfDoc.y
        let x = left
        setFont(false)
        const colWidths = [colW[0] ?? 0, colW[1] ?? 0, colW[2] ?? 0]
        const cells = [
          `${doc.nhiemVu.indexOf(task) + 1}. ${task.nhanVien || '—'}`,
          task.nhiemVu || '—',
          task.hanChien || '—',
        ]
        for (let c = 0; c < 3; c += 1) {
          const width = colWidths[c]
          pdfDoc.fontSize(10.5).text(String(cells[c] ?? ''), x + 4, yBefore + 4, { width: (width ?? 0) - 8, lineGap: 2 })
          x += width ?? 0
        }
        const yAfter = Math.max(pdfDoc.y, yBefore + 4) + 2
        pdfDoc.moveTo(left, yAfter).lineTo(left + contentW, yAfter).stroke()
        pdfDoc.y = yAfter + 6
        if (pdfDoc.y > (pdfDoc.page.height - (pdfDoc.page.margins?.bottom ?? 60))) pdfDoc.addPage()
      }
      pdfDoc.moveTo(left, pdfDoc.y).lineTo(left + contentW, pdfDoc.y).stroke()
      pdfDoc.moveDown(1)
    } else {
      setFont(false)
      pdfDoc.fontSize(11).text('(không có nhiệm vụ được phân công)').moveDown(1)
    }

    // Phần IV
    sectionHeading(pdfDoc, setFont, 'IV. THỐNG KÊ ĐIỂM DANH', contentW)
    setFont(false)
    pdfDoc.fontSize(11).text(doc.diemDanh, undefined, undefined, { align: 'justify', width: contentW }).moveDown(1.5)

    // Nơi nhận
    setFont(false)
    pdfDoc.fontSize(10.5).text('Nơi nhận:')
    for (const line of doc.noiNhan) {
      pdfDoc.fontSize(10.5).text(`- ${line}`, (pdfDoc.page.margins?.left ?? 80) + 10, undefined, { indent: 0, lineBreak: false })
    }
    pdfDoc.moveDown(2)

    // Khối chữ ký: 2 cột (Thủ trưởng/Bí thư — Thư ký)
    const halfW = contentW / 2
    const midX = (pdfDoc.page.margins?.left ?? 80) + halfW
    const signY = pdfDoc.y
    setFont(true)
    pdfDoc.fontSize(11).text('THỦ TRƯỞNG / BÍ THƯ', midX, signY, { width: halfW, align: 'center', lineBreak: false })
    pdfDoc.text(doc.biThu, midX, signY + 34, { width: halfW, align: 'center', lineBreak: false })
    pdfDoc.text('THƯ KÝ', pdfDoc.page.margins?.left ?? 80, signY, { width: halfW, align: 'center', lineBreak: false })
    pdfDoc.text(doc.thuKy, pdfDoc.page.margins?.left ?? 80, signY + 34, { width: halfW, align: 'center', lineBreak: false })

    pdfDoc.end()
  })
}

function sectionHeading(pdfDoc: Pdf, setFont: (bold: boolean) => void, text: string, _w: number) {
  setFont(true)
  pdfDoc.fontSize(12).text(text)
  setFont(false)
}
