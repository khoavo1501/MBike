import client from '../api/client.js'

export const orderService = {
  async create(payload) {
    const response = await client.post('/orders', payload)
    return response.data?.data ?? response.data
  },

  async list({ page = 1, perPage = 10, status } = {}) {
    const response = await client.get('/orders', {
      params: {
        page,
        per_page: perPage,
        ...(status ? { status } : {}),
      },
    })

    return {
      items: Array.isArray(response.data?.data) ? response.data.data : [],
      meta: response.data?.meta ?? { current_page: page, last_page: page, total: 0 },
    }
  },

  async get(id) {
    const response = await client.get(`/orders/${id}`)
    return response.data?.data ?? response.data
  },

  async timeline(id) {
    const response = await client.get(`/orders/${id}/timeline`)
    return response.data?.data ?? response.data
  },

  async update(id, payload) {
    const response = await client.put(`/orders/${id}`, payload)
    return response.data?.data ?? response.data
  },

  async cancel(id, reason) {
    const response = await client.post(`/orders/${id}/cancel`, {
      ...(reason ? { reason } : {}),
    })
    return response.data?.data ?? response.data
  },

  async requestChange(id, payload) {
    const response = await client.post(`/orders/${id}/return-request`, payload)
    return response.data?.data ?? response.data
  },
}
