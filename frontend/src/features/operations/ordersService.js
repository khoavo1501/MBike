import client from '../../api/client.js'

const unwrap = (response) => response.data?.data ?? response.data

export const ordersService = {
  async list({ status = '', q = '', page = 1, perPage = 10 } = {}) {
    const response = await client.get('/internal/orders', {
      params: {
        status: status || undefined,
        q: q.trim() || undefined,
        page,
        per_page: perPage,
      },
    })
    // Laravel paginated resources return { data: [...], meta: {...} },
    // while the MSW mock wraps that payload once more as { data: { data, meta } }.
    const payload = response.data?.data ?? response.data
    const pageData = Array.isArray(payload) ? response.data : payload

    return {
      items: Array.isArray(payload) ? payload : (pageData?.data ?? []),
      meta: pageData?.meta ?? { current_page: page, last_page: 1, total: 0 },
    }
  },

  async get(id) {
    const response = await client.get(`/internal/orders/${encodeURIComponent(id)}`)
    return unwrap(response)
  },

  async confirm(id) {
    const response = await client.patch(`/internal/orders/${encodeURIComponent(id)}/confirm`)
    return unwrap(response)
  },

  async reject(id, reason) {
    const response = await client.patch(`/internal/orders/${encodeURIComponent(id)}/reject`, { reason })
    return unwrap(response)
  },

  async updateStatus(id, status) {
    const response = await client.patch(`/internal/orders/${encodeURIComponent(id)}/status`, { status })
    return unwrap(response)
  },

  async escalate(id, note = '') {
    const response = await client.post(`/internal/orders/${encodeURIComponent(id)}/escalate`, { note })
    return unwrap(response)
  },
}
