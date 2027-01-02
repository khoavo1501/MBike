import client from '../api/client.js'

export const refundService = {
  async list({ page = 1, status = null } = {}) {
    const response = await client.get('/refunds', {
      params: { page, ...(status ? { status: status.join(',') } : {}) },
    })
    const payload = response.data?.data ?? []

    return {
      items: Array.isArray(payload) ? payload : [],
      meta: {
        currentPage: Number(response.data?.current_page ?? 1),
        lastPage: Number(response.data?.last_page ?? 1),
        total: Number(response.data?.total ?? 0),
      },
    }
  },
}
