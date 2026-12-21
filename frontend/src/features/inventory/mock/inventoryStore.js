import { products } from '../../../data/products.js'
const stock = new Map(products.map((product) => [product.id, product.stock]))
const reservations = new Map()
let reservationSequence = 0
const keyOf = (id) => (String(id).startsWith('bike-') ? String(id) : `bike-${id}`)
export const mockInventoryStore = {
  getStock(productId) {
    const key = keyOf(productId),
      available = stock.get(key)
    if (available === undefined) return null
    const reserved = [...reservations.values()]
      .filter((item) => keyOf(item.product_id) === key && item.status === 'reserved')
      .reduce((sum, item) => sum + item.quantity, 0)
    return { product_id: productId, available, reserved }
  },
  reserve(productId, quantity = 1, reference = null) {
    const key = keyOf(productId),
      available = stock.get(key)
    if (available === undefined) throw new Error('Không tìm thấy sản phẩm.')
    if (!Number.isInteger(quantity) || quantity < 1)
      throw new Error('Số lượng đặt giữ không hợp lệ.')
    if (quantity > available) throw new Error('Tồn kho không đủ.')
    stock.set(key, available - quantity)
    const item = {
      id: `RSV-${++reservationSequence}`,
      product_id: productId,
      quantity,
      reference,
      status: 'reserved',
    }
    reservations.set(item.id, item)
    return { ...item, available: available - quantity }
  },
  release(reservationId) {
    const item = reservations.get(reservationId)
    if (!item || item.status !== 'reserved')
      throw new Error('Không tìm thấy lượt giữ kho đang hoạt động.')
    const key = keyOf(item.product_id)
    stock.set(key, stock.get(key) + item.quantity)
    const released = { ...item, status: 'released' }
    reservations.set(reservationId, released)
    return released
  },
  adjust(productId, delta, reason) {
    const key = keyOf(productId),
      available = stock.get(key)
    if (available === undefined) throw new Error('Không tìm thấy sản phẩm.')
    if (!Number.isInteger(delta) || available + delta < 0)
      throw new Error('Điều chỉnh tồn kho không hợp lệ.')
    stock.set(key, available + delta)
    return { product_id: productId, delta, reason, available: available + delta }
  },
}
