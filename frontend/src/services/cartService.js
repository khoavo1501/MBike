import client from '../api/client.js'
import { useAuthStore } from '../store/authStore.js'
import { mockRepository } from './mock/repository.js'

const cartUpdatedEvent = 'mbike:cart-updated'
let guestCartMergeRequest

function notifyCartUpdated() {
  window.dispatchEvent(new Event(cartUpdatedEvent))
}

function isCustomerSession() {
  const { token, role } = useAuthStore.getState()
  return Boolean(token && role === 'customer')
}

function mapApiItem(item) {
  const variant = item.variant
  const product = variant?.product
  const unitPrice = Number(variant?.sale_price ?? variant?.price ?? 0)

  return {
    id: item.id,
    key: String(item.id),
    productId: product?.id,
    variantId: variant?.id,
    product: {
      id: product?.id,
      slug: product?.slug,
      name: product?.name ?? 'Sản phẩm',
      brand: product?.brand?.name ?? '',
      image:
        product?.images?.find((image) => image.is_primary)?.url ?? product?.images?.[0]?.url ?? '',
      price: unitPrice,
      stock: Number.MAX_SAFE_INTEGER,
    },
    variant: {
      id: variant?.id,
      size: variant?.frame_size,
      color: variant?.color,
    },
    quantity: Number(item.quantity),
  }
}

function unwrap(response) {
  return response.data?.data ?? response.data
}

export const cartService = {
  async mergeGuestCart() {
    if (!isCustomerSession()) {
      throw new Error('A customer session is required to merge the guest cart.')
    }

    if (guestCartMergeRequest) return guestCartMergeRequest

    const mergeRequest = (async () => {
      const guestItems = mockRepository.getCart()
      if (guestItems.length === 0) return false

      const items = guestItems.map((item) => {
        const variantId = Number(item.variantId ?? item.variant?.id)
        const quantity = Number(item.quantity)

        if (!Number.isInteger(variantId) || !Number.isInteger(quantity) || quantity < 1) {
          throw new Error('A guest cart item has an invalid variant or quantity.')
        }

        return { variant_id: variantId, quantity }
      })

      await client.post('/cart/merge', { items })
      mockRepository.setCart([])
      return true
    })()

    guestCartMergeRequest = mergeRequest
    try {
      return await mergeRequest
    } finally {
      if (guestCartMergeRequest === mergeRequest) guestCartMergeRequest = undefined
    }
  },

  async getItems() {
    if (!isCustomerSession()) {
      return mockRepository.getCart()
    }

    await this.mergeGuestCart()
    const cart = unwrap(await client.get('/cart'))
    return (cart.items ?? []).map(mapApiItem)
  },

  async getQuote(couponCode) {
    if (!isCustomerSession()) return null

    const response = await client.post('/checkout/quote', {
      ...(couponCode ? { coupon_code: couponCode } : {}),
    })
    return unwrap(response)
  },

  async addItem(product, variant, quantity = 1) {
    if (isCustomerSession()) {
      if (!Number.isInteger(Number(variant?.id))) {
        throw new Error('Biến thể sản phẩm không có ID hợp lệ để thêm vào giỏ hàng.')
      }

      await client.post('/cart/items', {
        variant_id: Number(variant.id),
        quantity,
      })
      notifyCartUpdated()
      return
    }

    const cart = mockRepository.getCart()
    const key = `${product.id}-${variant?.id ?? 'default'}`
    const existing = cart.find((item) => item.key === key)
    const next = existing
      ? cart.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + quantity } : item,
        )
      : [
          ...cart,
          { key, productId: product.id, variantId: variant?.id, product, variant, quantity },
        ]

    mockRepository.setCart(next)
  },

  async updateItem(item, quantity) {
    if (isCustomerSession()) {
      await client.put(`/cart/items/${item.id}`, { quantity })
      notifyCartUpdated()
      return
    }

    const cart = mockRepository
      .getCart()
      .map((cartItem) => (cartItem.key === item.key ? { ...cartItem, quantity } : cartItem))
    mockRepository.setCart(cart)
  },

  async applyCoupon(code) {
    if (!isCustomerSession()) {
      throw new Error('Đăng nhập để áp dụng mã giảm giá.')
    }

    const response = await client.post('/cart/coupon', { code })
    notifyCartUpdated()
    return unwrap(response)
  },

  async removeCoupon() {
    if (!isCustomerSession()) {
      throw new Error('Đăng nhập để quản lý mã giảm giá.')
    }

    await client.delete('/cart/coupon')
    notifyCartUpdated()
  },

  async removeItem(item) {
    if (isCustomerSession()) {
      await client.delete(`/cart/items/${item.id}`)
      notifyCartUpdated()
      return
    }

    mockRepository.setCart(mockRepository.getCart().filter((cartItem) => cartItem.key !== item.key))
  },
}
