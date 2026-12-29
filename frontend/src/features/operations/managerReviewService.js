import client from '../../api/client.js'

const unwrap = (response) => response.data?.data ?? response.data

const requestKind = (request) => {
  if (request.type === 'refund') return 'refund'
  if (['special', 'cancel', 'return', 'pos_void'].includes(request.type)) return 'special'
  return null
}

export const managerReviewService = {
  async list(kind) {
    const response = await client.get('/internal/orders', { params: { per_page: 100 } })
    const page = unwrap(response)
    const orders = Array.isArray(page) ? page : (page?.data ?? [])
    const items = orders.flatMap((order) => {
      const requests = order.order_requests ?? order.requests ?? []
      return requests
        .filter((request) => request.status === 'pending' && requestKind(request) === kind)
        .map((request) => ({
          id: `${order.id}-${request.id}`,
          requestId: request.id,
          orderId: order.id,
          orderCode: order.order_code,
          requestType: request.type,
          reason: request.reason || order.note || '',
          amount: request.amount ?? request.refund_amount ?? order.refund_amount ?? order.grand_total,
          customer: order.customer?.name || order.receiver_name || 'Khách hàng',
          createdAt: request.created_at || order.created_at,
          status: request.status,
        }))
    })

    return { items, meta: page?.meta ?? { total: items.length, current_page: 1, last_page: 1 } }
  },

  async approveRefund(orderId) {
    const response = await client.post(`/internal/orders/${encodeURIComponent(orderId)}/refund`)
    return unwrap(response)
  },

  async decideSpecial(orderId, decision, note = '') {
    const response = await client.post(
      `/internal/orders/${encodeURIComponent(orderId)}/approve-special`,
      { decision, note: note.trim() || null },
    )
    return unwrap(response)
  },
}
