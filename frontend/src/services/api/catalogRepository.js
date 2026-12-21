import client from '../../api/client.js'

const unwrap = (response) => response.data?.data ?? response.data
const list = (payload) => (Array.isArray(payload) ? payload : payload?.data || [])
const slug = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')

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
    type:
      product.category?.name ??
      String(product.bike_type ?? '')
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase()),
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
    const [brands, categories] = await Promise.all([
      getOptions('/brands'),
      getOptions('/categories'),
    ])
    const brand =
      filters.brand && filters.brand !== 'Tất cả'
        ? brands.find(
            (item) =>
              String(item.id) === String(filters.brand) ||
              item.name === filters.brand ||
              item.slug === slug(filters.brand),
          )
        : null
    const category =
      filters.type && filters.type !== 'Tất cả'
        ? categories.find(
            (item) =>
              String(item.id) === String(filters.type) ||
              item.name === filters.type ||
              item.slug === slug(filters.type),
          )
        : null
    const sorts = { featured: 'newest', price: 'price_asc', 'price-desc': 'price_desc' }
    const { data } = await client.get('/products', {
      params: {
        q: filters.q || undefined,
        brand: brand?.id,
        category: category?.id,
        sort:
          sorts[filters.sort] ||
          (['newest', 'price_asc', 'price_desc', 'name_asc'].includes(filters.sort)
            ? filters.sort
            : undefined),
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
