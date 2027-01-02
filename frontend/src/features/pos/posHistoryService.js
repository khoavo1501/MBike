import client from '../../api/client.js'

const unwrap = (response) => response.data?.data ?? response.data

export const posHistoryService = {
  async list({ page = 1, perPage = 15, q = '', status = '' } = {}) {
    const response = await client.get('/internal/orders', {
      params: {
        channel: 'pos',
        page,
        per_page: perPage,
        q: q.trim() || undefined,
        status: status || undefined,
      },
    })

    return {
      items: response.data?.data ?? [],
      meta: response.data?.meta ?? { current_page: page, last_page: 1, total: 0 },
    }
  },

  async get(id) {
    return unwrap(await client.get(`/internal/orders/${encodeURIComponent(id)}`))
  },

  async requestVoid(id, reason) {
    return unwrap(await client.post(`/internal/pos/orders/${encodeURIComponent(id)}/void-request`, { reason }))
  },
}
