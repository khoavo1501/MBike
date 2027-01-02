import client from '../../api/client.js'

export const reviewService = {
  async listByProduct(productId, page = 1) {
    const { data } = await client.get(`/products/${productId}/reviews`, { params: { page } })
    return {
      items: data.data ?? [],
      summary: data.summary ?? { review_count: 0, avg_rating: 0 },
      currentPage: data.current_page ?? 1,
      lastPage: data.last_page ?? 1,
    }
  },

  async create(productId, payload) {
    const { data } = await client.post(`/products/${productId}/reviews`, payload)
    return data.data
  },

  async update(id, payload) {
    const { data } = await client.put(`/reviews/${id}`, payload)
    return data.data
  },

  async remove(id) {
    const { data } = await client.delete(`/reviews/${id}`)
    return data
  },

  async listInternal({ is_visible = '', rating = '', page = 1 } = {}) {
    const params = { page }
    if (is_visible !== '') params.is_visible = is_visible
    if (rating !== '') params.rating = rating
    const { data } = await client.get('/internal/reviews', { params })
    return {
      items: data.data ?? [],
      currentPage: data.current_page ?? 1,
      lastPage: data.last_page ?? 1,
      total: data.total ?? (data.data?.length ?? 0),
    }
  },

  async reply(id, content) {
    const { data } = await client.post(`/internal/reviews/${id}/reply`, { content })
    return data.data
  },

  async toggleVisibility(id, is_visible) {
    const { data } = await client.patch(`/internal/reviews/${id}/visibility`, { is_visible })
    return data.data
  },
}

