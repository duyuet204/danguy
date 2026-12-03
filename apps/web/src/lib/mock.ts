import { NotificationItem } from '../types'

// UI demo data only. These blocks have no backend yet:
// - mockNotifications (bell notifications)
// - mockMinutes (minutes sample content; real content comes from the
//   recordings/minutes pipeline once AI keys are configured)

export const mockNotifications: NotificationItem[] = [
  { id: 'n1', title: 'Sinh hoạt Chi bộ tháng 11', description: 'Nhắc lịch họp 08:00, địa điểm Hội trường A', time: '07:00', type: 'meeting', unread: true },
  { id: 'n2', title: 'Yêu cầu đăng ký khuôn mặt', description: 'Để tham gia điểm danh tự động, vui lòng đăng ký khuôn mặt tại mục Hồ sơ', time: 'Hôm qua', type: 'system', unread: true },
  { id: 'n3', title: 'Biên bản họp 09/11 đã được phê duyệt', description: 'Bạn có thể xem lại biên bản trong mục Cuộc họp', time: '08/11', type: 'approval' },
]

export const mockMinutes = {
  meetingTitle: 'Sinh hoạt chuyên đề: Học tập và làm theo tư tưởng, đạo đức, phong cách Hồ Chí Minh',
  date: '09/11/2025',
  recordingDuration: '42:15',
  sections: [
    { heading: 'Nội dung chính', body: 'Chi bộ tổ chức sinh hoạt chuyên đề về việc học tập và làm theo tư tưởng, đạo đức, phong cách Hồ Chí Minh gắn với đặc điểm đơn vị. Các đồng chí đã thảo luận các biểu hiện cụ thể trong công tác chuyên môn, tinh thần trách nhiệm và mối quan hệ với nhân dân.' },
    { heading: 'Kết luận, chỉ đạo của đồng chí chủ trì', body: 'Đề nghị toàn thể đảng viên nêu cao tinh thần tự giác, đưa nội dung chuyên đề vào kế hoạch sinh hoạt định kỳ; Ban Chi bộ tổng hợp ý kiến, xây dựng tiêu chuẩn thi đua phù hợp trong năm.' },
    { heading: 'Phân công nhiệm vụ', body: 'Đồng chí Phó Bí thư chủ trì việc xây dựng kế hoạch tháng 12; Ủy viên kiểm tra thực hiện chế độ sinh hoạt chi bộ; các đồng chí đảng viên gửi bản cam kết phấn đấu về Chi bộ trước 15/11.' },
  ],
  attendance: 'Điểm danh: 7/8 đảng viên tham gia (1 đồng chí vắng có lý do được báo cáo đầu buổi).',
}
