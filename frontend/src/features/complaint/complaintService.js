import client from '../../api/client.js'

export const complaintService = {
  async listMy(page = 1) {
    const { data } = await client.get('/complaints', { params: { page } })
    return {
      items: data.data ?? [],
      currentPage: data.current_page ?? 1,
      lastPage: data.last_page ?? 1,
    }
  },

  async create(payload) {
    const { data } = await client.post('/complaints', payload)
    return data.data
  },

  async showMy(id) {
    const { data } = await client.get(`/complaints/${id}`)
    return data.data
  },

  async sendMyMessage(id, content) {
    const { data } = await client.post(`/complaints/${id}/messages`, { content })
    return data.data
  },

  async listInternal({ status = '', assigned_to = '', page = 1 } = {}) {
    const params = { page }
    if (status) params.status = status
    if (assigned_to) params.assigned_to = assigned_to
    const { data } = await client.get('/internal/complaints', { params })
    return {
      items: data.data ?? [],
      currentPage: data.current_page ?? 1,
      lastPage: data.last_page ?? 1,
    }
  },

  async showInternal(id) {
    const { data } = await client.get(`/internal/complaints/${id}`)
    return data.data
  },

  async assign(id, assigned_to, note = '') {
    const { data } = await client.patch(`/internal/complaints/${id}/assign`, {
      assigned_to: Number(assigned_to),
      note: note || undefined,
    })
    return data.data
  },

  async updateStatus(id, status, note = '') {
    const { data } = await client.patch(`/internal/complaints/${id}/status`, {
      status,
      note: note || undefined,
    })
    return data.data
  },

  async sendInternalMessage(id, content) {
    const { data } = await client.post(`/internal/complaints/${id}/messages`, { content })
    return data.data
  },

  async escalate(id, escalated_to, note = '') {
    const { data } = await client.post(`/internal/complaints/${id}/escalate`, {
      escalated_to: escalated_to ? Number(escalated_to) : null,
      note: note || undefined,
    })
    return data.data
  },

  async resolve(id, status, resolution) {
    const { data } = await client.post(`/internal/complaints/${id}/resolve`, {
      status,
      resolution,
    })
    return data.data
  },
}

