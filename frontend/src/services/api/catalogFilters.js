const keys = ['q', 'category', 'brand', 'type', 'price_min', 'price_max', 'frame_size', 'color', 'sort', 'page']
const sorts = ['newest', 'price_asc', 'price_desc', 'name_asc']

export function readCatalogFilters(params) {
  const filters = {}
  for (const key of keys) {
    const value = params.get(key)?.trim()
    if (!value) continue
    if (['category', 'brand', 'page'].includes(key) && !/^[1-9]\d*$/.test(value)) continue
    if (['price_min', 'price_max'].includes(key) && !/^\d+$/.test(value)) continue
    if (['category', 'brand', 'page', 'price_min', 'price_max'].includes(key) && !Number.isSafeInteger(Number(value))) continue
    if (key === 'sort' && !sorts.includes(value)) continue
    filters[key] = value
  }
  return { ...filters, page: Number(filters.page || 1) }
}

export function updateCatalogParams(params, changes, resetPage = true) {
  const next = new URLSearchParams(params)
  if (resetPage) next.delete('page')
  for (const [key, value] of Object.entries(changes)) {
    if (!keys.includes(key)) continue
    if (value == null || String(value).trim() === '') next.delete(key)
    else next.set(key, key === 'q' ? String(value) : String(value).trim())
  }
  return next
}

export function productGallery(product, variant) {
  const all = Array.isArray(product?.images) ? product.images : []
  const specific = Array.isArray(variant?.images) ? variant.images : []
  const shared = all.filter((image) => image.variant_id == null)
    .sort((a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)))
  const ordered = [...specific, ...shared]
  if (!ordered.length && !variant) ordered.push(...all)
  const seen = new Set()
  return ordered.filter((image) => {
    if (!image?.url || seen.has(image.url)) return false
    seen.add(image.url)
    return true
  })
}
