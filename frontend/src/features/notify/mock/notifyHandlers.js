import { http, HttpResponse } from 'msw'

const mockNotifications = [
  {
    id: 'notif-1',
    type: 'order_status',
    title: 'Đặt hàng thành công',
    body: 'Đơn hàng ORD-2026-001 đã được ghi nhận và đang chờ xác nhận.',
    data: { order_code: 'ORD-2026-001' },
    read_at: null,
    created_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  },
  {
    id: 'notif-2',
    type: 'order_status',
    title: 'Cập nhật trạng thái đơn hàng',
    body: 'Đơn hàng ORD-2026-001 đã chuyển sang trạng thái: confirmed.',
    data: { order_code: 'ORD-2026-001', status: 'confirmed' },
    read_at: null,
    created_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
  },
  {
    id: 'notif-3',
    type: 'complaint_update',
    title: 'Cập nhật khiếu nại',
    body: 'Khiếu nại KN8X2A1P vừa có cập nhật mới.',
    data: { complaint_code: 'KN8X2A1P' },
    read_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
]

function buildResponse() {
  const unreadCount = mockNotifications.filter((n) => !n.read_at).length
  return HttpResponse.json({
    data: mockNotifications,
    unread_count: unreadCount,
    current_page: 1,
    last_page: 1,
    total: mockNotifications.length,
  })
}

export const notifyHandlers = [
  http.get(/\/notifications$/, () => buildResponse()),
  http.get(/\/internal\/notifications$/, () => buildResponse()),

  http.patch(/\/(internal\/)?notifications\/([^/]+)\/read$/, ({ params }) => {
    const id = String(params[1] || '')
    const item = mockNotifications.find((n) => n.id === id)
    if (!item) {
      return HttpResponse.json({ message: 'Không tìm thấy thông báo.' }, { status: 404 })
    }
    if (!item.read_at) {
      item.read_at = new Date().toISOString()
    }
    return HttpResponse.json({ data: item })
  }),

  http.post(/\/(internal\/)?notifications\/read-all$/, () => {
    const now = new Date().toISOString()
    mockNotifications.forEach((item) => {
      if (!item.read_at) item.read_at = now
    })
    return HttpResponse.json({ message: 'Đã đánh dấu tất cả thông báo là đã đọc.' })
  }),
]

