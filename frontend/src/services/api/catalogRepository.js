import client from '../../api/client.js'
import { mapProduct, mapProductPage } from './catalogMapper.js'

const unwrap = (data) => data?.data ?? data
const list = (data) => (Array.isArray(data) ? data : [])
const slug = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
const typeFilters = { mountain: 'mtb' }
const sortFilters = { featured: 'newest', price: 'price_asc', 'price-desc': 'price_desc' }

function productParams(filters) {
  const type = String(filters.type || '').trim().toLowerCase()
  const sort = sortFilters[filters.sort] || filters.sort
  return {
    q: filters.q || undefined,
    category: filters.category || undefined,
    brand: filters.brand || undefined,
    type: !type || type === 'tất cả' ? undefined : typeFilters[type] || type,
    is_featured: filters.is_featured ?? undefined,
    price_min: filters.price_min ?? undefined,
    price_max: filters.price_max ?? undefined,
    frame_size: filters.frame_size || undefined,
    color: filters.color || undefined,
    sort: ['newest', 'price_asc', 'price_desc', 'name_asc'].includes(sort) ? sort : undefined,
    page: filters.page || 1,
    per_page: filters.per_page || 20,
  }
}

async function getOptions(path) {
  const { data } = await client.get(path)
  return list(unwrap(data))
}

async function getProductPage(filters = {}) {
  const { data } = await client.get('/products', { params: productParams(filters) })
  return mapProductPage(data)
}

export const catalogRepository = {
  getProductPage,
  // Existing pages pass brand names and expect an array.
  async listProducts(filters = {}) {
    let brand = filters.brand
    if (!brand || brand === 'Tất cả') {
      brand = undefined
    } else if (!/^\d+$/.test(String(brand))) {
      const brands = await getOptions('/brands')
      const match = brands.find((item) => item.name === brand || item.slug === slug(brand))
      if (!match) return []
      brand = match.id
    }
    const page = await getProductPage({ ...filters, brand, per_page: filters.per_page || 100 })
    return page.items
  },
  async getProduct(productSlug) {
    const { data } = await client.get(`/products/${encodeURIComponent(productSlug)}`)
    return mapProduct(unwrap(data))
  },
  async getRelatedProducts(id) {
    const { data } = await client.get('/products/' + encodeURIComponent(id) + '/related')
    return list(unwrap(data)).map(mapProduct)
  },
  async getSuggestions(q) {
    const { data } = await client.get('/products/suggest', { params: { q } })
    return list(unwrap(data))
  },
  getCategories: () => getOptions('/categories'),
  getBrands: () => getOptions('/brands'),
}
