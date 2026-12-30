import client from '../../api/client.js'

export const notifyService = {
  async list({ internal = false, page = 1 } = {}) {
    const endpoint = internal ? '/internal/notifications' : '/notifications'
    const { data } = await client.get(endpoint, { params: { page } })
    return {
      items: data.data ?? [],
      unreadCount: data.unread_count ?? 0,
      meta: {
        currentPage: data.current_page ?? 1,
        lastPage: data.last_page ?? 1,
        total: data.total ?? (data.data?.length ?? 0),
      },
    }
  },

  async markRead(id, { internal = false } = {}) {
    const endpoint = internal
      ? `/internal/notifications/${encodeURIComponent(id)}/read`
      : `/notifications/${encodeURIComponent(id)}/read`
    const { data } = await client.patch(endpoint)
    return data.data
  },

  async readAll({ internal = false } = {}) {
    const endpoint = internal ? '/internal/notifications/read-all' : '/notifications/read-all'
    const { data } = await client.post(endpoint)
    return data
  },
}

