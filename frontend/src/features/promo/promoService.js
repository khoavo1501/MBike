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
}

