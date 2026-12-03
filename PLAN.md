# Kế hoạch triển khai OpenAI-only cho MVP

## Context

Luồng AI hiện tại đã dùng OpenAI cho chuyển giọng nói thành văn bản nhưng dùng Anthropic Claude cho bước tóm tắt biên bản. Mục tiêu MVP mới là chỉ dùng OpenAI: giữ nguyên endpoint upload, trạng thái `minutes`, schema output và giao diện hiện có; loại bỏ dependency/runtime Anthropic khỏi pipeline, giảm cấu hình và đơn giản hóa triển khai.

## Phạm vi thay đổi

1. **Chuyển summary sang OpenAI**
   - Sửa [apps/api/src/ai.ts](apps/api/src/ai.ts): bỏ import Anthropic; giữ `openai.audio.transcriptions.create` cho STT; gọi OpenAI Chat Completions cho phần tóm tắt.
   - Thêm `SUMMARY_MODEL` vào cấu hình, mặc định `gpt-4o-mini`.
   - Giữ output nội bộ `{ noiDungChinh, ketLuan, nhiemVu }` và parser tolerant hiện có để không làm thay đổi route/export/frontend.
   - Dùng JSON response format và prompt tiếng Việt yêu cầu không suy diễn, nhiệm vụ có `nhanVien`, `nhiemVu`, `hanChien`.

2. **Cập nhật trạng thái cấu hình AI**
   - Sửa [apps/api/src/env.ts](apps/api/src/env.ts): chỉ cần `OPENAI_API_KEY` để bật production AI; bỏ `ANTHROPIC_API_KEY` và `CLAUDE_MODEL` khỏi runtime config.
   - Sửa thông báo demo trong `ai.ts` và log health trong [apps/api/src/index.ts](apps/api/src/index.ts) để nói rõ OpenAI STT + summary.

3. **Cập nhật cấu hình/tài liệu**
   - Sửa [.env.example](.env.example), [README.md](README.md), [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md): chỉ hướng dẫn `OPENAI_API_KEY`, `TRANSCRIBE_MODEL`, `SUMMARY_MODEL`.
   - Không xóa package Anthropic ngay trong MVP nếu chưa có lockfile/root package rõ ràng; sau khi typecheck/build xác nhận không còn import runtime, có thể loại bỏ dependency nếu package manifest/lockfile phù hợp.

## Verification

- Chạy `npm run typecheck` hoặc script tương ứng trong `apps/api`.
- Chạy build backend để kiểm tra SDK OpenAI và TypeScript types.
- Grep source (bỏ qua `node_modules`/`dist`) để bảo đảm không còn import hoặc cấu hình Anthropic trong runtime.
- Kiểm tra chế độ demo khi thiếu `OPENAI_API_KEY` không làm crash API.
- Kiểm tra endpoint health báo `demo`/`configured` theo đúng presence của OpenAI key.
- Không gọi API thật trong bước kiểm tra tự động để tránh phát sinh chi phí; luồng thật sẽ được kiểm tra sau bằng một file audio được người dùng cho phép và API key hợp lệ.
