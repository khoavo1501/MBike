import client from '../../api/client.js'

const normalizeError = (error) => {
  const status = error?.response?.status
  const payload = error?.response?.data
  let message = payload?.message || 'Không thể kết nối máy chủ lúc này. Vui lòng thử lại.'

  if (status === 429) {
    message = payload?.message || 'Bạn thao tác hơi nhanh, vui lòng thử lại sau ít giây.'
  } else if (status === 422) {
    const errors = payload?.errors
    const firstFieldError = errors && typeof errors === 'object'
      ? Object.values(errors).flat().find(Boolean)
      : null
    message = firstFieldError || payload?.message || 'Dữ liệu không hợp lệ.'
  } else if (status === 403) {
    message = payload?.message || 'Bạn không có quyền thực hiện thao tác này.'
  } else if (status === 404) {
    message = payload?.message || 'Không tìm thấy dữ liệu yêu cầu.'
  } else if (status === 502) {
    message = payload?.message || 'Dịch vụ AI đang gặp sự cố, vui lòng thử lại sau.'
  } else if (!status) {
    message = 'Không thể kết nối máy chủ lúc này. Vui lòng kiểm tra mạng và thử lại.'
  }

  const normalized = new Error(message)
  normalized.status = status
  return normalized
}

export const knowledgeService = {
  async listDocuments({ q = '', source_type = '', status = '', page = 1, perPage = 20 } = {}) {
    try {
      const params = { page, per_page: perPage }
      if (q) params.q = q
      if (source_type) params.source_type = source_type
      if (status) params.status = status
      const { data } = await client.get('/internal/knowledge/documents', { params, timeout: 20000 })
      return {
        items: Array.isArray(data?.data) ? data.data : [],
        meta: data?.meta ?? null,
      }
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async createDocument(payload) {
    try {
      const { data } = await client.post('/internal/knowledge/documents', payload, { timeout: 20000 })
      return data?.data ?? null
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async updateDocument(id, payload) {
    try {
      const { data } = await client.put(`/internal/knowledge/documents/${id}`, payload, { timeout: 20000 })
      return data?.data ?? null
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async deleteDocument(id) {
    try {
      const { data } = await client.delete(`/internal/knowledge/documents/${id}`, { timeout: 20000 })
      return data
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async reindex({ document_id = null, source_type = null, force = true } = {}) {
    try {
      const body = { force }
      if (document_id != null) body.document_id = document_id
      if (source_type) body.source_type = source_type
      const { data } = await client.post('/internal/knowledge/reindex', body, { timeout: 120000 })
      return data?.data ?? null
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async listUnanswered({ feedback = '', page = 1, perPage = 20 } = {}) {
    try {
      const params = { page, per_page: perPage }
      if (feedback) params.feedback = feedback
      const { data } = await client.get('/internal/knowledge/unanswered', { params, timeout: 20000 })
      return {
        items: Array.isArray(data?.data) ? data.data : [],
        meta: data?.meta ?? null,
      }
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async listLogs({ status = '', page = 1, perPage = 20 } = {}) {
    try {
      const params = { page, per_page: perPage }
      if (status) params.status = status
      const { data } = await client.get('/internal/chat/logs', { params, timeout: 20000 })
      return {
        items: Array.isArray(data?.data) ? data.data : [],
        meta: data?.meta ?? null,
      }
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async listProductOptions() {
    try {
      const { data } = await client.get('/internal/products', {
        params: { per_page: 100, status: 'active' },
        timeout: 20000,
      })
      const items = Array.isArray(data?.data) ? data.data : []
      return items.map((item) => ({ id: item.id, name: item.name }))
    } catch {
      return []
    }
  },
}
