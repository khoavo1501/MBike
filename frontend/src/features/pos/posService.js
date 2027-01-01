import client from '../../api/client.js'

const unwrap = (response) => response.data?.data ?? response.data

export const posService = {
  async createCashSale(payload) {
    return unwrap(await client.post('/internal/pos/orders/cash', payload))
  },

  async createStripeSale(payload) {
    const response = await client.post('/internal/pos/orders/stripe', payload)
    return {
      order: response.data?.data,
      checkoutUrl: response.data?.checkout_url ?? null,
      mock: Boolean(response.data?.mock),
    }
  },

  async getOrder(orderId) {
    return unwrap(await client.get(`/internal/orders/${encodeURIComponent(orderId)}`))
  },
}
