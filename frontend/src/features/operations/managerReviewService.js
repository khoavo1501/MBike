import client from '../../api/client.js'

const SPECIAL_APPROVAL_THRESHOLD = 5_000_000

const pageData = (response) => {
  const payload = response.data?.data ?? response.data
  return {
    items: Array.isArray(payload) ? payload : (payload?.data ?? []),
    meta: payload?.meta ?? response.data?.meta ?? {},
  }
}

const mapOrderRequest = (request) => ({
  id: String(request.id),
  requestId: request.id,
  orderId: request.order_id ?? request.order?.id,
  orderCode: request.order?.order_code ?? `#${request.order_id}`,
  requestType: request.type,
  reason: request.reason || '',
  amount: request.refund?.amount ?? request.order?.grand_total ?? 0,
  customer: request.order?.receiver_name
    || request.order?.user?.full_name
    || request.requester?.full_name
    || request.requester?.email
    || 'Khách hàng',
  createdAt: request.created_at,
  status: request.status,
})

const mapSpecialOrder = (order) => ({
  id: `special-${order.id}`,
  orderId: order.id,
  orderCode: order.order_code,
  requestType: 'special',
  reason: order.note || '',
  amount: Number(order.grand_total ?? 0),
  customer: order.customer?.name || order.receiver_name || 'Khách hàng',
  createdAt: order.created_at,
  status: order.status,
})

export const managerReviewService = {
  async list(kind) {
    if (kind === 'refund') {
      const response = await client.get('/internal/order-requests', {
        params: { status: 'pending', per_page: 100 },
      })
      const page = pageData(response)
      const items = page.items
        .filter(
          (request) =>
            request.status === 'pending' &&
            ['cancel', 'return', 'refund', 'pos_void'].includes(request.type) &&
            request.order?.payment_status === 'paid',
        )
        .map(mapOrderRequest)

      return { items, meta: { ...page.meta, total: page.meta.total ?? items.length } }
    }

    const response = await client.get('/internal/orders', {
      params: { status: 'pending', per_page: 100 },
    })
    const page = pageData(response)
    const items = page.items
      .filter(
        (order) =>
          order.status === 'pending' &&
          Number(order.grand_total) > SPECIAL_APPROVAL_THRESHOLD &&
          !order.special_approval_status,
      )
      .map(mapSpecialOrder)

    return { items, meta: { ...page.meta, total: items.length } }
  },

  async approveRefund(requestId, note = '') {
    return this.decideOrderRequest(requestId, 'approved', note)
  },

  async decideOrderRequest(requestId, decision, note = '') {
    const response = await client.patch(
      `/internal/order-requests/${encodeURIComponent(requestId)}`,
      { decision, note: note.trim() || null },
    )
    return response.data?.data ?? response.data
  },

  async decideSpecial(orderId, decision, note = '') {
    const response = await client.post(
      `/internal/orders/${encodeURIComponent(orderId)}/approve-special`,
      { decision: decision === 'approve' ? 'approved' : 'rejected', note: note.trim() || null },
    )
    return response.data?.data ?? response.data
  },
}
