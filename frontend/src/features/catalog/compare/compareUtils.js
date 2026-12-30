export const COMPARE_LIMIT = 4
export const COMPARE_STORAGE_KEY = 'mbike:product-compare:v1'

export function compareItem(product) {
  if (product?.id == null || typeof product.slug !== 'string' || !product.slug.trim()) return null
  const id = String(product.id)
  if (!id.trim()) return null
  return { id, slug: product.slug, name: String(product.name || product.slug), image: typeof product.image === 'string' ? product.image : '' }
}

export function normalizeCompareItems(value) {
  if (!Array.isArray(value)) return []
  const items = []
  for (const product of value) {
    const item = compareItem(product)
    if (item && !items.some((existing) => existing.id === item.id || existing.slug === item.slug)) items.push(item)
    if (items.length === COMPARE_LIMIT) break
  }
  return items
}

export function formatSpec(value) {
  if (value == null || value === '') return '—'
  if (Array.isArray(value)) return value.length ? value.map(formatSpec).join(', ') : '—'
  if (typeof value === 'object') {
    const entries = Object.entries(value)
    return entries.length ? entries.map(([key, entry]) => `${key.replaceAll('_', ' ')}: ${formatSpec(entry)}`).join(', ') : '—'
  }
  if (typeof value === 'boolean') return value ? 'Có' : 'Không'
  return String(value)
}
