import client from '../../api/client.js'

const unwrapPage = (response) => {
  const outer = response.data
  const payload = outer?.data?.data ? outer.data : outer
  const items = Array.isArray(payload) ? payload : (payload?.data ?? [])
  return {
    items,
    meta: (Array.isArray(outer?.data) ? outer.meta : payload?.meta) ?? {
      current_page: 1,
      last_page: 1,
      per_page: Array.isArray(payload) ? payload.length : 20,
      total: Array.isArray(payload) ? payload.length : 0,
    },
  }
}

export const WarehouseService = {
  async listStock({ query = '', lowStock = false, threshold = 5, page = 1, perPage = 20 } = {}) {
    const response = await client.get(
      lowStock ? '/internal/inventory/low-stock' : '/internal/inventory',
      {
        params: {
          q: query || undefined,
          threshold: lowStock ? threshold : undefined,
          page,
          per_page: perPage,
        },
      },
    )

    return unwrapPage(response)
  },

  async listMovements(variantId, { page = 1, perPage = 20 } = {}) {
    const response = await client.get(`/internal/inventory/${encodeURIComponent(variantId)}/movements`, {
      params: { page, per_page: perPage },
    })

    return unwrapPage(response)
  },
}
