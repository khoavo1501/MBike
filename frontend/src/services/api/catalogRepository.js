import client from '../../api/client.js'

const unwrap = (response) => response.data?.data ?? response.data
const list = (payload) => (Array.isArray(payload) ? payload : payload?.data || [])
const slug = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')

// UI label -> backend `bike_type` value accepted by GET /products?type=
const TYPE_FILTERS = {
  road: 'road',
  mountain: 'mtb',
  mtb: 'mtb',
  gravel: 'gravel',
  hybrid: 'hybrid',
  touring: 'hybrid',
}
// backend `bike_type` value -> UI label used by ProductsPage filters
const TYPE_LABELS = {
  road: 'Road',
  mountain: 'Mountain',
  mtb: 'Mountain',
  gravel: 'Gravel',
  hybrid: 'Hybrid',
  touring: 'Hybrid',
}
const toTypeFilter = (value) => {
  const key = String(value || '')
    .trim()
    .toLowerCase()
  if (!key || key === 'tất cả') return undefined
  return TYPE_FILTERS[key] || key
}
const toTypeLabel = (product) => {
  const bikeType = String(product.bike_type || '').toLowerCase()
  if (TYPE_LABELS[bikeType]) return TYPE_LABELS[bikeType]
  if (product.category?.name) return product.category.name
  return bikeType.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function adaptProduct(product) {
  const variants = (product.variants || []).map((variant) => ({
    id: variant.id,
    size: variant.frame_size,
    color: variant.color,
    price: Number(variant.sale_price ?? variant.price ?? product.base_price ?? 0),
    salePrice: variant.sale_price == null ? null : Number(variant.sale_price),
  }))
  return {
    ...product,
    brand: product.brand?.name ?? product.brand ?? '',
    type: toTypeLabel(product),
    price: Number(product.sale_price ?? product.base_price ?? 0),
    image: product.images?.find((item) => item.is_primary)?.url ?? product.images?.[0]?.url ?? '',
    rating: Number(product.avg_rating ?? 0),
    reviews: Number(product.review_count ?? 0),
    stock: Number(
      product.stock ??
        product.available_stock ??
        variants.reduce((sum, item) => sum + Number(item.stock || 0), 0),
    ),
    variants,
    specs: product.specs || {},
  }
}

async function getOptions(path) {
  const { data } = await client.get(path)
  return list(unwrap({ data }))
}

export const catalogRepository = {
  async listProducts(filters = {}) {
    let brandId
    if (filters.brand && filters.brand !== 'Tất cả') {
      const brands = await getOptions('/brands')
      brandId = brands.find(
        (item) =>
          String(item.id) === String(filters.brand) ||
          item.name === filters.brand ||
          item.slug === slug(filters.brand),
      )?.id
    }
    const sorts = { featured: 'newest', price: 'price_asc', 'price-desc': 'price_desc' }
    const { data } = await client.get('/products', {
      params: {
        q: filters.q || undefined,
        brand: brandId,
        type: toTypeFilter(filters.type),
        sort:
          sorts[filters.sort] ||
          (['newest', 'price_asc', 'price_desc', 'name_asc'].includes(filters.sort)
            ? filters.sort
            : undefined),
        per_page: 100,
      },
    })
    return list(unwrap({ data })).map(adaptProduct)
  },
  async getProduct(productSlug) {
    const { data } = await client.get(`/products/${encodeURIComponent(productSlug)}`)
    return adaptProduct(unwrap({ data }))
  },
  getCategories: () => getOptions('/categories'),
  getBrands: () => getOptions('/brands'),
}
