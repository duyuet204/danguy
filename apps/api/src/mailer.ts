import nodemailer from 'nodemailer'
import { env } from './env.js'

type MailTransporter = ReturnType<typeof nodemailer.createTransport>
let transporter: MailTransporter | null = null

if (env.SMTP_USER && env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  })
}

export async function sendOtpEmail(toEmail: string, otp: string, recipientName: string) {
  if (!transporter) {
    console.warn(`\n[MAILER] SMTP chưa được cấu hình (thiếu SMTP_USER hoặc SMTP_PASS trong .env). Không thể gửi thư thực tế qua Google đến ${toEmail}.`)
    return {
      sent: false,
      reason: 'NO_SMTP_CONFIG',
      message: 'Máy chủ chưa có cấu hình Gmail SMTP (Mật khẩu ứng dụng Google).',
    }
  }

  try {
    const info = await transporter.sendMail({
      from: env.SMTP_FROM || env.SMTP_USER,
      to: toEmail,
      subject: `[ĐẢNG ỦY] Mã OTP khôi phục mật khẩu: ${otp}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
          <div style="text-align: center; margin-bottom: 24px;">
            <h2 style="color: #1e293b; margin: 0; font-size: 20px; font-weight: bold;">ĐẢNG ỦY</h2>
            <p style="color: #dc2626; font-size: 12px; font-weight: bold; margin-top: 4px; letter-spacing: 1px;">YÊU CẦU ĐẶT LẠI MẬT KHẨU</p>
          </div>
          <p style="color: #334155; font-size: 14px; line-height: 1.6;">
            Kính gửi đồng chí <strong>${recipientName}</strong>,
          </p>
          <p style="color: #334155; font-size: 14px; line-height: 1.6;">
            Hệ thống nhận được yêu cầu khôi phục mật khẩu cho tài khoản của đồng chí. Mã xác thực OTP là:
          </p>
          <div style="text-align: center; margin: 28px 0;">
            <span style="display: inline-block; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #dc2626; background: #fef2f2; padding: 14px 28px; border-radius: 12px; border: 1px dashed #f87171;">
              ${otp}
            </span>
          </div>
          <p style="color: #64748b; font-size: 13px; line-height: 1.6;">
            Mã OTP này có hiệu lực trong <strong>15 phút</strong>. Nếu đồng chí không yêu cầu khôi phục mật khẩu, vui lòng bỏ qua thư này hoặc thông báo cho Quản trị viên chi bộ.
          </p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="color: #94a3b8; font-size: 11px; text-align: center; margin: 0;">
            Đây là email tự động từ Hệ thống Đảng ủy. Vui lòng không trả lời thư này.
          </p>
        </div>
      `,
    })
    console.log(`[MAILER] Đã gửi thư thành công đến ${toEmail} qua SMTP: ${info.messageId}`)
    return { sent: true, messageId: info.messageId }
  } catch (err: unknown) {
    console.error(`[MAILER] Lỗi khi gửi mail qua SMTP:`, err)
    return {
      sent: false,
      reason: 'SEND_FAILED',
      error: err instanceof Error ? err.message : String(err),
    }
  }
}
