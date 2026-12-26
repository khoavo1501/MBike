import client from '../api/client.js'
import { useAuthStore } from '../store/authStore.js'

const unwrap = (response) => response.data?.data ?? response.data

function isCustomerSession() {
  const { token, role } = useAuthStore.getState()
  return Boolean(token && role === 'customer')
}

function requireCustomerSession() {
  if (!isCustomerSession()) {
    throw new Error('Please sign in to use your wishlist.')
  }
}

let productIdsRequest

function clearCache() {
  productIdsRequest = undefined
}

function mapProduct(product) {
  const variant = product.variants?.[0]
  const image = product.images?.find((item) => item.is_primary) ?? product.images?.[0]

  return {
    ...product,
    slug: product.slug ?? String(product.id),
    brand: product.brand?.name ?? product.brand ?? '',
    type: product.category?.name ?? product.type ?? 'Xe đạp',
    price: Number(variant?.sale_price ?? variant?.price ?? product.price ?? 0),
    image: image?.url ?? image?.path ?? product.image ?? '',
    rating: Number(product.rating ?? 0),
    reviews: Number(product.reviews_count ?? product.reviews ?? 0),
  }
}

export const wishlistService = {
  async getProductIds() {
    requireCustomerSession()

    if (!productIdsRequest) {
      productIdsRequest = client
        .get('/wishlist')
        .then(unwrap)
        .then((items) => (items ?? []).map((item) => item.product_id))
        .catch((error) => {
          clearCache()
          throw error
        })
    }

    return productIdsRequest
  },

  async has(productId) {
    return (await this.getProductIds()).some((id) => String(id) === String(productId))
  },

  async toggle(product) {
    requireCustomerSession()

    if (!Number.isInteger(Number(product.id))) {
      throw new Error('Sản phẩm chưa có ID hợp lệ trên hệ thống.')
    }

    const exists = await this.has(product.id)
    const path = `/wishlist/${Number(product.id)}`
    if (exists) await client.delete(path)
    else await client.post(path)
    clearCache()
    return !exists
  },

  async getProducts() {
    requireCustomerSession()

    const response = await client.get('/wishlist')
    const items = unwrap(response) ?? []
    clearCache()
    productIdsRequest = Promise.resolve(items.map((item) => item.product_id))
    return items.map((item) => mapProduct(item.product)).filter((product) => product.id)
  },
}
