import client from '../../api/client.js'

export const posStripeService = {
  async searchProducts(query = '') {
    const { data } = await client.get('/internal/pos/products', {
      params: { q: query || undefined, per_page: 40 },
    })
    return data.data
  },

  async quote(items, couponCode) {
    const { data } = await client.post('/internal/pos/quote', {
      items,
      coupon_code: couponCode || null,
    })
    return data.data
  },

  async createOrder(items, paymentMethod, couponCode) {
    const { data } = await client.post('/internal/pos/orders', {
      items,
      payment_method: paymentMethod,
      coupon_code: couponCode || null,
    })
    return data.data
  },

  async createSession(orderId) {
    const { data } = await client.post(`/internal/pos/orders/${orderId}/stripe-session`)
    return data.data
  },

  async getPaymentStatus(orderId) {
    const { data } = await client.get(`/internal/pos/orders/${orderId}/payment`)
    return data.data
  },

  async sendBill(orderId, email) {
    const { data } = await client.post(`/internal/pos/bills/${orderId}/email`, { email })
    return data
  },

  async downloadBill(orderId) {
    const response = await client.get(`/internal/pos/bills/${orderId}/pdf`, {
      responseType: 'blob',
    })
    const url = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = url
    link.download = `MBike-bill-${orderId}.pdf`
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  },
}
