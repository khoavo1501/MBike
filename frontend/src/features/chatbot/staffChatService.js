import client from '../../api/client.js'

const normalizeError = (error) => {
  const status = error?.response?.status
  const payload = error?.response?.data
  let message = payload?.message || 'Không thể kết nối máy chủ lúc này. Vui lòng thử lại.'

  if (status === 429) message = 'Bạn thao tác hơi nhanh, vui lòng thử lại sau ít giây.'
  else if (status === 422) {
    const fieldError =
      payload?.errors?.content?.[0] ||
      payload?.errors?.reason?.[0] ||
      payload?.errors?.status?.[0]
    message = fieldError || payload?.message || 'Dữ liệu không hợp lệ.'
  } else if (status === 403) message = payload?.message || 'Bạn không có quyền thực hiện thao tác này.'
  else if (status === 404) message = payload?.message || 'Không tìm thấy phiên chat.'
  else if (status === 409) message = payload?.message || 'Phiên chat đã thay đổi trạng thái, vui lòng tải lại.'
  else if (!status) message = 'Không thể kết nối máy chủ lúc này. Vui lòng kiểm tra mạng và thử lại.'

  const normalized = new Error(message)
  normalized.status = status
  return normalized
}

export const staffChatService = {
  async listSessions({ status = '', perPage = 20 } = {}) {
    try {
      const params = { per_page: perPage }
      if (status) params.status = status
      const { data } = await client.get('/internal/chat/sessions', { params, timeout: 15000 })
      return {
        items: Array.isArray(data?.data) ? data.data : [],
        meta: data?.meta ?? null,
      }
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async getSession(id) {
    try {
      const { data } = await client.get(`/internal/chat/sessions/${id}`, { timeout: 15000 })
      return data?.data ?? null
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async acceptSession(id) {
    try {
      const { data } = await client.post(`/internal/chat/sessions/${id}/accept`, {}, { timeout: 15000 })
      return data?.data ?? null
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async sendMessage(id, content) {
    try {
      const { data } = await client.post(
        `/internal/chat/sessions/${id}/messages`,
        { content },
        { timeout: 15000 },
      )
      return data?.data ?? null
    } catch (error) {
      throw normalizeError(error)
    }
  },

  async closeSession(id) {
    try {
      const { data } = await client.post(`/internal/chat/sessions/${id}/close`, {}, { timeout: 15000 })
      return data?.data ?? null
    } catch (error) {
      throw normalizeError(error)
    }
  },
}
