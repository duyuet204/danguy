import { createReadStream } from 'node:fs'
import OpenAI from 'openai'
import { env, hasRealAi } from './env.js'
import type { AiSections } from './export/minutes-doc.js'

export interface MinutesResult { transcript: string; sections: AiSections }

function parseAiSections(raw: string, fallback: string): AiSections {
  // Tolerant parse: prefer strict JSON, otherwise fall back to a best-effort
  // bucketing so a messy model output never crashes the pipeline.
  const trimmed = (raw ?? '').trim()
  try {
    const parsed = JSON.parse(trimmed)
    if (parsed && typeof parsed === 'object') {
      const tasks = Array.isArray(parsed.nhiemVu) ? parsed.nhiemVu : []
      return {
        noiDungChinh: String(parsed.noiDungChinh ?? ''),
        ketLuan: String(parsed.ketLuan ?? ''),
        nhiemVu: tasks.map((t: Record<string, unknown>) => ({
          nhanVien: String(t?.nhanVien ?? ''),
          nhiemVu: String(t?.nhiemVu ?? t?.nhiem ?? ''),
          hanChien: String(t?.hanChien ?? t?.han ?? ''),
        })),
      }
    }
  } catch {
    // fall through to free-text fallback below
  }
  return { noiDungChinh: trimmed || fallback, ketLuan: '', nhiemVu: [] }
}

export async function transcribeAndSummarize(audioPath: string, meetingContext: string): Promise<MinutesResult> {
  if (!hasRealAi()) {
    return {
      transcript: '[Chế độ demo] Bản ghi âm sẽ được chuyển thành văn bản khi cấu hình OPENAI_API_KEY.',
      sections: {
        noiDungChinh: 'Chưa cấu hình dịch vụ AI. Vui lòng thêm OPENAI_API_KEY trên backend.',
        ketLuan: '',
        nhiemVu: [],
      },
    }
  }
  const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY })
  const transcript = await openai.audio.transcriptions.create({ file: createReadStream(audioPath), model: env.TRANSCRIBE_MODEL, language: 'vi', response_format: 'text' })
  const summary = await openai.chat.completions.create({
    model: env.SUMMARY_MODEL,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content: 'Bạn là thư ký cuộc họp Đảng ủy. Chỉ tóm tắt trung thực nội dung được cung cấp, không bịa thông tin, viết bằng tiếng Việt. Trả về JSON hợp lệ với các trường: "noiDungChinh" (nội dung sinh hoạt chính, dạng văn xuôi), "ketLuan" (ý kiến thảo luận và kết luận/chỉ đạo của chủ trì, dạng văn xuôi), "nhiemVu" (mảng nhiệm vụ được phân công; mỗi phần tử có "nhanVien", "nhiemVu", "hanChien"; để mảng rỗng nếu không có). Nếu transcript không nói rõ người hoặc hạn, để chuỗi rỗng, không suy đoán.',
      },
      {
        role: 'user',
        content: `Bối cảnh: ${meetingContext}\n\nBản ghi âm đã chuyển thành văn bản:\n${transcript}`,
      },
    ],
  })
  const raw = summary.choices[0]?.message?.content ?? ''
  const sections = parseAiSections(raw, raw)
  return { transcript, sections }
}
