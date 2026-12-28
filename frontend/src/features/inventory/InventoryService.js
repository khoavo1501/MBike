import client from '../../api/client.js'

const unwrap = (response) => response.data?.data ?? response.data

/** Shared inventory API used by storefront, operations and other feature modules. */
export const InventoryService = {
  async getStock(productId) {
    const response = await client.get(`/inventory/${encodeURIComponent(productId)}`)
    return unwrap(response)
  },

  async reserve(productId, quantity = 1, reference = null) {
    const response = await client.post('/inventory/reservations', {
      product_id: productId,
      quantity,
      reference,
    })
    return unwrap(response)
  },

  async release(reservationId) {
    const response = await client.post(
      `/inventory/reservations/${encodeURIComponent(reservationId)}/release`,
    )
    return unwrap(response)
  },

  async adjust(productId, delta, reason = 'manual adjustment') {
    const response = await client.post('/inventory/adjustments', {
      product_id: productId,
      delta,
      reason,
    })
    return unwrap(response)
  },
}
