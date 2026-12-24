import { products } from '../../data/products.js'

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const write = (key, value) => {
  localStorage.setItem(key, JSON.stringify(value))
  return value
}
export const mockRepository = {
  async listProducts(filters = {}) {
    await new Promise((resolve) => setTimeout(resolve, 160))
    return products.filter(
      (p) =>
        (!filters.q || `${p.name} ${p.brand}`.toLowerCase().includes(filters.q.toLowerCase())) &&
        (!filters.type || filters.type === 'Tất cả' || p.type === filters.type),
    )
  },
  getCart: () => read('mbike-cart', []),
  setCart: (cart) => {
    const saved = write('mbike-cart', cart)
    window.dispatchEvent(new Event('mbike:cart-updated'))
    return saved
  },
  getOrders: () => read('mbike-orders', []),
  updateOrderStatus: (id, status) => {
    const orders = read('mbike-orders', [])
    const updated = orders.map((order) =>
      order.id === id
        ? {
            ...order,
            status,
            timeline: [...order.timeline, { status, at: new Date().toISOString() }],
          }
        : order,
    )
    write('mbike-orders', updated)
    return updated.find((order) => order.id === id)
  },
  createOrder: (order) => {
    const orders = read('mbike-orders', [])
    const saved = {
      ...order,
      id: `MB${Date.now().toString().slice(-8)}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
      timeline: [{ status: 'pending', at: new Date().toISOString() }],
    }
    write('mbike-orders', [saved, ...orders])
    return saved
  },
  createPosOrder: (order) => {
    const orders = read('mbike-orders', [])
    const now = new Date().toISOString()
    const saved = {
      ...order,
      id: `POS${Date.now().toString().slice(-8)}`,
      status: 'completed',
      channel: 'pos',
      createdAt: now,
      timeline: [{ status: 'completed', at: now }],
    }
    write('mbike-orders', [saved, ...orders])
    return saved
  },
  getWishlist: () => read('mbike-wishlist', []),
  setWishlist: (items) => write('mbike-wishlist', items),
}
