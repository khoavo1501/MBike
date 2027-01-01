import { http, HttpResponse } from 'msw'
import { posOrders } from '../../pos/mock/posHandlers.js'
import { restoreForPos } from '../../inventory/mock/warehouseHandlers.js'

const demoOrders = [
  {
    id: 301,
    order_code: 'MB-20261227-0301',
    channel: 'online',
    status: 'pending',
    payment_status: 'unpaid',
    payment_method: 'cod',
    customer: { id: 24, name: 'Nguyễn Minh Anh', email: 'minhanh@example.com', phone: '0901234567' },
    shipping_address: '12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    subtotal: 27900000,
    shipping_fee: 0,
    discount_total: 0,
    grand_total: 27900000,
    items_count: 1,
    created_at: '2026-12-27T08:30:00+07:00',
    items: [
      { id: 9001, variant_id: 1, product_name: 'Trek Marlin 7 Gen 3', variant_label: 'M · Đen', sku: 'TREK-MARLIN7-M', unit_price: 27900000, quantity: 1, line_total: 27900000 },
    ],
  },
  {
    id: 302,
    order_code: 'MB-20261227-0302',
    channel: 'online',
    status: 'confirmed',
    payment_status: 'paid',
    payment_method: 'bank_transfer',
    customer: { id: 31, name: 'Trần Gia Bảo', email: 'giabao@example.com', phone: '0912345678' },
    shipping_address: '88 Lê Lợi, Hải Châu, Đà Nẵng',
    subtotal: 19900000,
    shipping_fee: 0,
    discount_total: 500000,
    grand_total: 19400000,
    items_count: 1,
    created_at: '2026-12-26T15:12:00+07:00',
    order_requests: [
      {
        id: 7201,
        type: 'refund',
        reason: 'Khách đề nghị hoàn tiền do thay đổi nhu cầu.',
        amount: 19400000,
        status: 'pending',
        created_at: '2026-12-27T09:15:00+07:00',
      },
    ],
    items: [
      { id: 9002, variant_id: 2, product_name: 'Giant Talon 1', variant_label: 'M · Xanh rêu', sku: 'GIANT-TALON1-M', unit_price: 19900000, quantity: 1, line_total: 19900000 },
    ],
  },
  {
    id: 303,
    order_code: 'POS-20261226-0084',
    channel: 'pos',
    status: 'completed',
    payment_status: 'paid',
    payment_method: 'cash',
    customer: { id: null, name: 'Khách lẻ', email: null, phone: '0987654321' },
    shipping_address: null,
    subtotal: 24990000,
    shipping_fee: 0,
    discount_total: 0,
    grand_total: 24990000,
    items_count: 1,
    created_at: '2026-12-26T10:05:00+07:00',
    order_requests: [
      {
        id: 7301,
        type: 'pos_void',
        reason: 'Nhân viên yêu cầu hủy giao dịch POS do nhập nhầm khách hàng.',
        status: 'pending',
        created_at: '2026-12-27T10:20:00+07:00',
      },
    ],
    items: [
      { id: 9003, variant_id: 3, product_name: 'Trek Domane AL 2 Gen 4', variant_label: 'M · Trắng', sku: 'TREK-DOMANE-M', unit_price: 24990000, quantity: 1, line_total: 24990000 },
    ],
  },
]

const matchesQuery = (order, term) => {
  const haystack = [
    order.order_code,
    order.customer?.name,
    order.customer?.email,
    order.customer?.phone,
    ...order.items.map((item) => item.product_name),
  ].join(' ').toLowerCase()

  return haystack.includes(term)
}

const findOrder = (request) => {
  const id = decodeURIComponent(new URL(request.url).pathname.split('/').at(-2))
  return [...demoOrders, ...posOrders].find((item) => String(item.id) === id)
}
const findOrderRequest = (request) => {
  const id = decodeURIComponent(new URL(request.url).pathname.split('/').at(-1))
  for (const order of [...demoOrders, ...posOrders]) {
    const orderRequest = order.order_requests?.find((item) => String(item.id) === id)
    if (orderRequest) return { order, orderRequest }
  }
  return null
}
const conflict = (message) => HttpResponse.json({ message }, { status: 409 })
const allowedNextStatus = {
  confirmed: 'packing',
  packing: 'shipping',
  shipping: 'delivered',
  delivered: 'completed',
}
let posVoidRequestSequence = 0

export const orderHandlers = [
  http.get(/\/internal\/orders$/, ({ request }) => {
    const url = new URL(request.url)
    const status = url.searchParams.get('status') || ''
    const term = (url.searchParams.get('q') || '').trim().toLowerCase()
    const page = Math.max(1, Number(url.searchParams.get('page') || 1))
    const perPage = Math.min(100, Math.max(1, Number(url.searchParams.get('per_page') || 10)))
    const channel = url.searchParams.get('channel') || ''
    const filtered = [...demoOrders, ...posOrders].filter((order) =>
      (!status || order.status === status)
      && (!channel || order.channel === channel)
      && (!term || matchesQuery(order, term)),
    )
    const data = filtered.slice((page - 1) * perPage, page * perPage)

    return HttpResponse.json({
      data: {
        data: data.map((order) => {
          const listOrder = { ...order }
          delete listOrder.items
          return listOrder
        }),
        meta: {
          current_page: page,
          last_page: Math.max(1, Math.ceil(filtered.length / perPage)),
          per_page: perPage,
          total: filtered.length,
        },
      },
    })
  }),
  http.get(/\/internal\/order-requests$/, ({ request }) => {
    const url = new URL(request.url)
    const status = url.searchParams.get('status') || 'pending'
    const type = url.searchParams.get('type') || ''
    const page = Math.max(1, Number(url.searchParams.get('page') || 1))
    const perPage = Math.min(100, Math.max(1, Number(url.searchParams.get('per_page') || 20)))
    const requests = [...demoOrders, ...posOrders].flatMap((order) => (order.order_requests || [])
      .filter((item) => (!status || item.status === status) && (!type || item.type === type))
      .map((item) => ({
        ...item,
        order_id: order.id,
        order: {
          id: order.id,
          order_code: order.order_code,
          grand_total: order.grand_total,
        },
        requester: {
          full_name: order.customer?.name,
          email: order.customer?.email,
        },
        refund: item.refund ?? null,
      })))
    const data = requests.slice((page - 1) * perPage, page * perPage)

    return HttpResponse.json({
      data,
      meta: {
        current_page: page,
        last_page: Math.max(1, Math.ceil(requests.length / perPage)),
        per_page: perPage,
        total: requests.length,
      },
    })
  }),
  http.patch(/\/internal\/order-requests\/([^/]+)$/, async ({ request }) => {
    const found = findOrderRequest(request)
    if (!found) return HttpResponse.json({ message: 'Không tìm thấy yêu cầu.' }, { status: 404 })
    const { order, orderRequest } = found
    const { decision, note = null } = await request.json()
    if (!['approved', 'rejected'].includes(decision)) {
      return HttpResponse.json({ message: 'Quyết định không hợp lệ.' }, { status: 422 })
    }
    if (orderRequest.status !== 'pending') return conflict('Yêu cầu này đã được xử lý.')

    orderRequest.status = decision
    orderRequest.decision_note = String(note || '').trim() || null
    orderRequest.decided_at = new Date().toISOString()
    const refund = decision === 'approved' && ['refund', 'pos_void'].includes(orderRequest.type)
      ? { id: `refund-${orderRequest.id}`, status: 'succeeded', amount: orderRequest.amount ?? order.grand_total }
      : null
    if (refund) {
      orderRequest.refund = refund
      order.payment_status = 'refunded'
    }
    if (decision === 'approved' && orderRequest.type === 'pos_void') {
      if (order.inventory_deducted) {
        restoreForPos(order.items, orderRequest.decision_note || orderRequest.reason)
        order.inventory_deducted = false
      }
      const previousStatus = order.status
      order.status = 'cancelled'
      order.cancel_reason = orderRequest.decision_note || orderRequest.reason
      order.status_histories ??= []
      order.status_histories.push({
        from_status: previousStatus,
        to_status: 'cancelled',
        note: order.cancel_reason,
        created_at: orderRequest.decided_at,
      })
    }
    return HttpResponse.json({ data: orderRequest, refund })
  }),
  http.get(/\/internal\/orders\/([^/]+)$/, ({ request }) => {
    const id = decodeURIComponent(new URL(request.url).pathname.split('/').at(-1))
    const order = [...demoOrders, ...posOrders].find((item) => String(item.id) === id)

    return order
      ? HttpResponse.json({ data: order })
      : HttpResponse.json({ message: 'Không tìm thấy đơn hàng.' }, { status: 404 })
  }),
  http.post(/\/internal\/pos\/bills\/(\d+)\/void-request$/, async ({ request }) => {
    const id = decodeURIComponent(new URL(request.url).pathname.split('/').at(-2))
    const order = [...demoOrders, ...posOrders].find((item) => String(item.id) === id && item.channel === 'pos')
    if (!order) return HttpResponse.json({ message: 'Không tìm thấy bill POS.' }, { status: 404 })
    const { reason = '' } = await request.json()
    const note = String(reason).trim()
    if (!note || note.length > 1000) return HttpResponse.json({ message: 'Nhập lý do hủy bill (tối đa 1000 ký tự).' }, { status: 422 })
    if (order.status !== 'completed' || order.payment_status !== 'paid') {
      return HttpResponse.json({ message: 'Chỉ có thể yêu cầu hủy bill POS đã hoàn tất và thanh toán.' }, { status: 409 })
    }
    if (order.order_requests?.some((item) => item.type === 'pos_void' && item.status === 'pending')) {
      return HttpResponse.json({ message: 'Bill này đã có yêu cầu hủy đang chờ Manager duyệt.' }, { status: 409 })
    }

    const orderRequest = {
      id: 800000 + ++posVoidRequestSequence,
      order_id: order.id,
      type: 'pos_void',
      reason: note,
      status: 'pending',
      created_at: new Date().toISOString(),
    }
    order.order_requests ??= []
    order.order_requests.unshift(orderRequest)
    order.pos_void_request = orderRequest
    return HttpResponse.json({ data: orderRequest }, { status: 201 })
  }),
  http.patch(/\/internal\/orders\/([^/]+)\/confirm$/, ({ request }) => {
    const order = findOrder(request)
    if (!order) return HttpResponse.json({ message: 'Không tìm thấy đơn hàng.' }, { status: 404 })
    if (order.status !== 'pending') return conflict('Đơn hàng không còn ở trạng thái chờ xác nhận.')

    order.status = 'confirmed'
    order.confirmed_at = new Date().toISOString()
    return HttpResponse.json({ data: order })
  }),
  http.patch(/\/internal\/orders\/([^/]+)\/reject$/, async ({ request }) => {
    const order = findOrder(request)
    if (!order) return HttpResponse.json({ message: 'Không tìm thấy đơn hàng.' }, { status: 404 })
    if (order.status !== 'pending') return conflict('Chỉ có thể từ chối đơn đang chờ xác nhận.')
    const { reason } = await request.json()
    if (!String(reason || '').trim()) return HttpResponse.json({ message: 'Vui lòng nhập lý do từ chối.' }, { status: 422 })

    order.status = 'rejected'
    order.cancel_reason = String(reason).trim()
    return HttpResponse.json({ data: order })
  }),
  http.patch(/\/internal\/orders\/([^/]+)\/status$/, async ({ request }) => {
    const order = findOrder(request)
    if (!order) return HttpResponse.json({ message: 'Không tìm thấy đơn hàng.' }, { status: 404 })
    const { status } = await request.json()
    if (allowedNextStatus[order.status] !== status) return conflict('Trạng thái đơn hàng không thể chuyển theo bước này.')

    order.status = status
    return HttpResponse.json({ data: order })
  }),
  http.post(/\/internal\/orders\/([^/]+)\/escalate$/, async ({ request }) => {
    const order = findOrder(request)
    if (!order) return HttpResponse.json({ message: 'Không tìm thấy đơn hàng.' }, { status: 404 })
    const { note = '' } = await request.json()
    order.escalated_to = 2
    order.escalation_note = note
    return HttpResponse.json({ data: order })
  }),
  http.post(/\/internal\/orders\/([^/]+)\/approve-special$/, async ({ request }) => {
    const order = findOrder(request)
    if (!order) return HttpResponse.json({ message: 'Không tìm thấy đơn hàng.' }, { status: 404 })
    const { decision, note = '' } = await request.json()
    if (!['approved', 'rejected'].includes(decision)) return HttpResponse.json({ message: 'Quyết định không hợp lệ.' }, { status: 422 })
    if (order.status !== 'pending' || Number(order.grand_total) <= 5_000_000 || order.special_approval_status) {
      return conflict('Đơn hàng không còn chờ duyệt đặc biệt.')
    }
    order.special_approval_status = decision
    order.special_approval_note = String(note).trim() || null
    if (decision === 'rejected') order.status = 'rejected'
    return HttpResponse.json({ data: order })
  }),
]
