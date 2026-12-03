import {
  AlignmentType, BorderStyle, Document, Packer, Paragraph,
  Table, TableCell, TableRow, TextRun, WidthType,
} from 'docx'
import type { MinutesDoc } from './minutes-doc.js'

const FONT = 'Times New Roman'

type Align = (typeof AlignmentType)[keyof typeof AlignmentType]

function para(text: string, opts: { bold?: boolean; align?: Align; size?: number; spacingAfter?: number; spacingBefore?: number; italic?: boolean } = {}): Paragraph {
  return new Paragraph({
    alignment: opts.align,
    spacing: { after: opts.spacingAfter ?? 120, before: opts.spacingBefore ?? 0 },
    children: [new TextRun({ text, bold: opts.bold, italics: opts.italic, size: opts.size ?? 24, font: FONT })],
  })
}

function cell(content: string, widthPct: number, opts: { bold?: boolean; align?: Align } = {}): TableCell {
  return new TableCell({
    width: { size: widthPct, type: WidthType.PERCENTAGE },
    children: [new Paragraph({
      alignment: opts.align ?? AlignmentType.LEFT,
      children: [new TextRun({ text: content || '—', bold: opts.bold, size: 22, font: FONT })],
    })],
  })
}

const THIN_BORDER = { style: BorderStyle.SINGLE, size: 4, color: '000000' }
const BOX_BORDERS = { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER, insideHorizontal: THIN_BORDER, insideVertical: THIN_BORDER }

function headerBlock(doc: MinutesDoc): Paragraph[] {
  return [
    para(doc.tiengNguoc, { bold: true, align: AlignmentType.CENTER, size: 24, spacingAfter: 40 }),
    para(doc.coQuanBanHanh, { bold: true, align: AlignmentType.CENTER, size: 24, spacingAfter: 160 }),
    para(`Số: ${doc.soKieuHieu}`, { bold: true, align: AlignmentType.RIGHT, size: 22, spacingAfter: 40 }),
    para(doc.diaDanhNgayThang, { bold: true, align: AlignmentType.RIGHT, size: 22, spacingAfter: 160 }),
  ]
}

function bodySections(doc: MinutesDoc): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = []
  out.push(para(doc.tieuDe, { bold: true, align: AlignmentType.CENTER, size: 26, spacingAfter: 200 }))

  out.push(para('I. NỘI DUNG SINH HOẠT CHÍNH', { bold: true, size: 24, spacingAfter: 80 }))
  out.push(para(doc.noiDungChinh || '(không có nội dung)', { align: AlignmentType.JUSTIFIED, spacingAfter: 160 }))

  out.push(para('II. Ý KIẾN THẢO LUẬN VÀ KẾT LUẬN CỦA CHỦ TRÌ', { bold: true, size: 24, spacingAfter: 80 }))
  out.push(para(doc.ketLuan || '(không có nội dung kết luận được ghi nhận)', { align: AlignmentType.JUSTIFIED, spacingAfter: 160 }))

  out.push(para('III. PHÂN CÔNG NHIỆM VỤ', { bold: true, size: 24, spacingAfter: 80 }))
  if (doc.nhiemVu.length > 0) {
    const headRow = new TableRow({
      children: [cell('Người phụ trách', 22, { bold: true, align: AlignmentType.CENTER }), cell('Nhiệm vụ', 56, { bold: true, align: AlignmentType.CENTER }), cell('Thời hạn hoàn thành', 22, { bold: true, align: AlignmentType.CENTER })],
    })
    const dataRows = doc.nhiemVu.map(task => new TableRow({
      children: [
        cell(task.nhanVien, 22),
        cell(task.nhiemVu, 56, { align: AlignmentType.JUSTIFIED }),
        cell(task.hanChien, 22),
      ],
    }))
    out.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: BOX_BORDERS,
      rows: [headRow, ...dataRows],
    }))
    out.push(para('', { spacingAfter: 120 }))
  } else {
    out.push(para('(không có nhiệm vụ được phân công)', { align: AlignmentType.JUSTIFIED, spacingAfter: 160, italic: true }))
  }

  out.push(para('IV. THỐNG KÊ ĐIỂM DANH', { bold: true, size: 24, spacingAfter: 80 }))
  out.push(para(doc.diemDanh, { align: AlignmentType.JUSTIFIED, spacingAfter: 200 }))

  out.push(para('Nơi nhận:', { align: AlignmentType.LEFT, size: 20, spacingAfter: 40 }))
  for (const line of doc.noiNhan) out.push(para(`- ${line}`, { align: AlignmentType.LEFT, size: 20, spacingAfter: 20 }))
  out.push(para('', { spacingAfter: 240 }))

  return out
}

function signatureBlock(doc: MinutesDoc): Table {
  // Two columns: left spacer (30%), "Thủ trưởng / Bí thư" (35%), "Thư ký" (35%).
  // Each signature column stacks: blank space for the signature, name, then a
  // "(chữ ký, ghi rõ họ tên)" italic note.
  const signCell = (widthPct: number, name: string) => new TableCell({
    width: { size: widthPct, type: WidthType.PERCENTAGE },
    children: [
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: ' ', size: 22, font: FONT })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: name, bold: true, size: 22, font: FONT })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '(Chữ ký, ghi rõ họ tên)', size: 16, font: FONT, italics: true })] }),
    ],
  })
  const labelRow = new TableRow({
    children: [
      new TableCell({ width: { size: 30, type: WidthType.PERCENTAGE }, children: [para('', { size: 12 })] }),
      new TableCell({ width: { size: 35, type: WidthType.PERCENTAGE }, children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: 'THỦ TRƯỞNG / BÍ THƯ', bold: true, size: 22, font: FONT })] })] }),
      new TableCell({ width: { size: 35, type: WidthType.PERCENTAGE }, children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: 'THƯ KÝ', bold: true, size: 22, font: FONT })] })] }),
    ],
  })
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
      insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE },
    },
    rows: [labelRow, new TableRow({ children: [
      new TableCell({ width: { size: 30, type: WidthType.PERCENTAGE }, children: [para('', { size: 12 })] }),
      signCell(35, doc.biThu),
      signCell(35, doc.thuKy),
    ] })],
  })
}

export function renderMinutesDocx(doc: MinutesDoc): Promise<Buffer> {
  const document = new Document({
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [{
      properties: { page: { margin: { top: 1440, right: 1080, bottom: 1440, left: 1800 } } },
      children: [
        ...headerBlock(doc),
        ...bodySections(doc),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
            insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE },
          },
          rows: [new TableRow({
            children: [
              new TableCell({ width: { size: 40, type: WidthType.PERCENTAGE }, children: [para('', { size: 12 })] }),
              new TableCell({ width: { size: 60, type: WidthType.PERCENTAGE }, children: [new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 200 }, children: [new TextRun({ text: doc.diaDanhNgayThang, size: 22, font: FONT })] })] }),
            ],
          })],
        }),
        signatureBlock(doc),
      ],
    }],
  })
  return Packer.toBuffer(document)
}
