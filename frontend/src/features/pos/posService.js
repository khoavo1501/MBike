import client from '../../api/client.js'

const unwrap = (response) => response.data?.data ?? response.data

const pageOf = (response, page) => {
  const body = response.data
  const payload = body?.data?.data ? body.data : body
  return {
    items: Array.isArray(payload?.data) ? payload.data : (Array.isArray(payload) ? payload : []),
    meta: payload?.meta ?? body?.meta ?? { current_page: page, last_page: 1, total: 0 },
  }
}

export const posService = {
  async listBills({ query = '', status = '', page = 1, perPage = 20 } = {}) {
    const response = await client.get('/internal/orders', {
      params: {
        channel: 'pos',
        q: query.trim() || undefined,
        status: status || undefined,
        page,
        per_page: perPage,
      },
    })
    return pageOf(response, page)
  },

  async getBill(orderId) {
    return unwrap(await client.get(`/internal/orders/${encodeURIComponent(orderId)}`))
  },

  async downloadBillPdf(orderId) {
    const response = await client.get(`/internal/pos/bills/${encodeURIComponent(orderId)}/pdf`, {
      responseType: 'blob',
    })
    return response.data
  },

  async requestVoid(orderId, reason) {
    return unwrap(await client.post(
      `/internal/pos/bills/${encodeURIComponent(orderId)}/void-request`,
      { reason },
    ))
  },

  async createCashSale(payload) {
    return unwrap(await client.post('/internal/pos/orders/cash', payload))
  },

  async createStripeSale(payload) {
    const response = await client.post('/internal/pos/orders/stripe', payload)
    return {
      order: response.data?.data,
      checkoutUrl: response.data?.checkout_url ?? null,
      mock: Boolean(response.data?.mock),
    }
  },

  async getOrder(orderId) {
    return unwrap(await client.get(`/internal/orders/${encodeURIComponent(orderId)}`))
  },
}
