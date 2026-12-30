import client from '../../api/client.js'

export const promoService = {
  async getBanners(position) {
    const params = position ? { position } : undefined
    const { data } = await client.get('/banners', { params })
    return data.data ?? []
  },

  async getPage(slug) {
    const { data } = await client.get(`/pages/${encodeURIComponent(slug)}`)
    return data.data
  },

  async sendContact(payload) {
    const { data } = await client.post('/contact', payload)
    return data
  },

  async listInternalBanners() {
    const { data } = await client.get('/internal/banners')
    return data.data ?? []
  },

  async createBanner(payload) {
    const { data } = await client.post('/internal/banners', payload)
    return data.data
  },

  async updateBanner(id, payload) {
    const { data } = await client.put(`/internal/banners/${id}`, payload)
    return data.data
  },

  async deleteBanner(id) {
    const { data } = await client.delete(`/internal/banners/${id}`)
    return data
  },

  async listInternalPages() {
    const { data } = await client.get('/internal/pages')
    return data.data ?? []
  },

  async createPage(payload) {
    const { data } = await client.post('/internal/pages', payload)
    return data.data
  },

  async updatePage(id, payload) {
    const { data } = await client.put(`/internal/pages/${id}`, payload)
    return data.data
  },

  async deletePage(id) {
    const { data } = await client.delete(`/internal/pages/${id}`)
    return data
  },

  async getAvailableCoupons() {
    const { data } = await client.get('/coupons/available')
    return data.data ?? []
  },

  async listInternalCoupons({ q = '', is_active = '', page = 1 } = {}) {
    const params = { page }
    if (q) params.q = q
    if (is_active !== '') params.is_active = is_active
    const { data } = await client.get('/internal/coupons', { params })
    return {
      items: data.data ?? [],
      currentPage: data.current_page ?? 1,
      lastPage: data.last_page ?? 1,
      total: data.total ?? (data.data?.length ?? 0),
    }
  },

  async createCoupon(payload) {
    const { data } = await client.post('/internal/coupons', payload)
    return data.data
  },

  async updateCoupon(id, payload) {
    const { data } = await client.put(`/internal/coupons/${id}`, payload)
    return data.data
  },

  async deleteCoupon(id) {
    const { data } = await client.delete(`/internal/coupons/${id}`)
    return data
  },
}

