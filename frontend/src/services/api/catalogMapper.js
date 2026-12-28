const typeLabels = {
  road: 'Road',
  mtb: 'Mountain',
  mountain: 'Mountain',
  gravel: 'Gravel',
  hybrid: 'Hybrid',
  touring: 'Touring',
}

const asList = (value) => (Array.isArray(value) ? value : [])
const numberOr = (value, fallback = 0) => {
  if (value == null || value === '') return fallback
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

export function mapProduct(product = {}) {
  const images = asList(product.images).filter((image) => image?.url)
  const bikeType = String(product.bike_type || '').toLowerCase()
  const variants = asList(product.variants).map((variant) => ({
    ...variant,
    size: variant.frame_size ?? null,
    color: variant.color ?? null,
    price: numberOr(variant.sale_price ?? variant.price ?? product.base_price),
    regularPrice: numberOr(variant.price, null),
    salePrice: numberOr(variant.sale_price, null),
    images: asList(variant.images).length
      ? variant.images
      : images.filter((image) => image.variant_id != null && image.variant_id === variant.id),
  }))

  return {
    ...product,
    brandInfo: product.brand ?? null,
    brand: product.brand?.name ?? product.brand ?? '',
    type: typeLabels[bikeType] || product.category?.name || bikeType,
    price: numberOr(product.sale_price ?? product.base_price),
    images,
    image: images.find((image) => image.is_primary)?.url ?? images[0]?.url ?? '',
    variants,
    rating: numberOr(product.avg_rating),
    reviews: numberOr(product.review_count),
    isFeatured: Boolean(product.is_featured),
    stock: numberOr(
      product.stock ?? product.available_stock,
      variants.length && variants.every((variant) => variant.stock != null)
        ? variants.reduce((sum, variant) => sum + numberOr(variant.stock), 0)
        : null,
    ),
    specs: product.specs && typeof product.specs === 'object' && !Array.isArray(product.specs)
      ? product.specs
      : {},
  }
}

export function mapProductPage(payload = {}) {
  const meta = payload.meta || {}
  const items = asList(Array.isArray(payload) ? payload : payload.data).map(mapProduct)
  return {
    items,
    meta: {
      currentPage: numberOr(meta.current_page, 1),
      lastPage: numberOr(meta.last_page, 1),
      perPage: numberOr(meta.per_page, items.length),
      total: numberOr(meta.total, items.length),
    },
    links: payload.links || {},
  }
}
