import { http, HttpResponse } from 'msw'

let nextComplaintId = 2
let nextMessageId = 3
let nextActionId = 2

const mockComplaints = [
  {
    id: 1,
    code: 'KN8X2A1P',
    user_id: 2,
    order_id: 101,
    subject: 'Xe bị trầy nhẹ ở phuộc trước khi nhận',
    description: 'Khi mở thùng kiểm tra thấy có vết xước nhỏ ở phuộc trước bên trái.',
    status: 'processing',
    assigned_to: 3,
    escalated_to: null,
    resolution: null,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    messages: [
      {
        id: 1,
        complaint_id: 1,
        sender_id: 2,
        content: 'Nhờ shop kiểm tra hỗ trợ giúp mình nhé.',
        created_at: new Date(Date.now() - 80000000).toISOString(),
      },
      {
        id: 2,
        complaint_id: 1,
        sender_id: 3,
        content: 'MBike đã tiếp nhận và đang kiểm tra biên bản đóng gói với đơn vị vận chuyển.',
        created_at: new Date(Date.now() - 40000000).toISOString(),
      },
    ],
    actions: [
      {
        id: 1,
        complaint_id: 1,
        actor_id: 3,
        action: 'status_change',
        from_status: 'new',
        to_status: 'processing',
        note: 'Đã tiếp nhận xử lý',
        created_at: new Date(Date.now() - 40000000).toISOString(),
      },
    ],
  },
]

export const complaintHandlers = [
  http.get(/\/complaints$/, () =>
    HttpResponse.json({
      data: mockComplaints,
      current_page: 1,
      last_page: 1,
      total: mockComplaints.length,
    }),
  ),

  http.post(/\/complaints$/, async ({ request }) => {
    const body = await request.json()
    const created = {
      id: nextComplaintId++,
      code: `KN${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      user_id: 2,
      order_id: body.order_id ? Number(body.order_id) : null,
      subject: body.subject,
      description: body.description,
      status: 'new',
      assigned_to: null,
      escalated_to: null,
      resolution: null,
      created_at: new Date().toISOString(),
      messages: [],
      actions: [],
    }
    mockComplaints.unshift(created)
    return HttpResponse.json({ data: created }, { status: 201 })
  }),

  http.get(/\/complaints\/(\d+)$/, ({ params }) => {
    const item = mockComplaints.find((c) => c.id === Number(params[0]))
    return item
      ? HttpResponse.json({ data: item })
      : HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
  }),

  http.post(/\/complaints\/(\d+)\/messages$/, async ({ params, request }) => {
    const item = mockComplaints.find((c) => c.id === Number(params[0]))
    if (!item) return HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
    const body = await request.json()
    const msg = {
      id: nextMessageId++,
      complaint_id: item.id,
      sender_id: 2,
      content: body.content,
      created_at: new Date().toISOString(),
    }
    item.messages.push(msg)
    return HttpResponse.json({ data: msg }, { status: 201 })
  }),

  http.get(/\/internal\/complaints$/, ({ request }) => {
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    const filtered = status ? mockComplaints.filter((c) => c.status === status) : mockComplaints
    return HttpResponse.json({
      data: filtered,
      current_page: 1,
      last_page: 1,
      total: filtered.length,
    })
  }),

  http.get(/\/internal\/complaints\/(\d+)$/, ({ params }) => {
    const item = mockComplaints.find((c) => c.id === Number(params[0]))
    return item
      ? HttpResponse.json({ data: item })
      : HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
  }),

  http.patch(/\/internal\/complaints\/(\d+)\/assign$/, async ({ params, request }) => {
    const item = mockComplaints.find((c) => c.id === Number(params[0]))
    if (!item) return HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
    const body = await request.json()
    const from = item.status
    item.assigned_to = Number(body.assigned_to)
    if (item.status === 'new') item.status = 'received'
    item.actions.push({
      id: nextActionId++,
      complaint_id: item.id,
      actor_id: 4,
      action: 'assign',
      from_status: from,
      to_status: item.status,
      note: body.note || null,
      created_at: new Date().toISOString(),
    })
    return HttpResponse.json({ data: item })
  }),

  http.patch(/\/internal\/complaints\/(\d+)\/status$/, async ({ params, request }) => {
    const item = mockComplaints.find((c) => c.id === Number(params[0]))
    if (!item) return HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
    const body = await request.json()
    const from = item.status
    item.status = body.status
    item.actions.push({
      id: nextActionId++,
      complaint_id: item.id,
      actor_id: 3,
      action: 'status_change',
      from_status: from,
      to_status: body.status,
      note: body.note || null,
      created_at: new Date().toISOString(),
    })
    return HttpResponse.json({ data: item })
  }),

  http.post(/\/internal\/complaints\/(\d+)\/messages$/, async ({ params, request }) => {
    const item = mockComplaints.find((c) => c.id === Number(params[0]))
    if (!item) return HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
    const body = await request.json()
    const msg = {
      id: nextMessageId++,
      complaint_id: item.id,
      sender_id: 3,
      content: body.content,
      created_at: new Date().toISOString(),
    }
    item.messages.push(msg)
    return HttpResponse.json({ data: msg }, { status: 201 })
  }),

  http.post(/\/internal\/complaints\/(\d+)\/escalate$/, async ({ params, request }) => {
    const item = mockComplaints.find((c) => c.id === Number(params[0]))
    if (!item) return HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
    const body = await request.json()
    const from = item.status
    item.status = 'escalated'
    item.escalated_to = body.escalated_to || null
    item.actions.push({
      id: nextActionId++,
      complaint_id: item.id,
      actor_id: 3,
      action: 'escalate',
      from_status: from,
      to_status: 'escalated',
      note: body.note || null,
      created_at: new Date().toISOString(),
    })
    return HttpResponse.json({ data: item })
  }),

  http.post(/\/internal\/complaints\/(\d+)\/resolve$/, async ({ params, request }) => {
    const item = mockComplaints.find((c) => c.id === Number(params[0]))
    if (!item) return HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
    const body = await request.json()
    const from = item.status
    item.status = body.status
    item.resolution = body.resolution
    item.actions.push({
      id: nextActionId++,
      complaint_id: item.id,
      actor_id: 4,
      action: 'resolve',
      from_status: from,
      to_status: body.status,
      note: body.resolution,
      created_at: new Date().toISOString(),
    })
    return HttpResponse.json({ data: item })
  }),
]

