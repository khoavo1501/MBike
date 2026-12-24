import { products as seed } from '../../../data/products.js'

const slugify = (name) => String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const types = { Road: 'road', Mountain: 'mtb', Gravel: 'gravel', Hybrid: 'hybrid' }

export class CatalogMockError extends Error {
  constructor(message, status = 422) { super(message); this.status = status }
}

export function createCatalogMockStore() {
  const categories = Object.keys(types).map((name, index) => ({
    id: index + 1, name, slug: slugify(name), parent_id: null, is_active: true, sort_order: index, image_url: null,
  }))
  const brands = [...new Set(seed.map((item) => item.brand))].map((name, index) => ({ id: index + 1, name, slug: slugify(name) }))
  let sequence = 10000
  const next = () => ++sequence
  const products = seed.map((item, index) => ({
    id: index + 1, name: item.name, slug: item.slug, description: item.description, specs: item.specs,
    category_id: categories.find((c) => c.name === item.type)?.id,
    brand_id: brands.find((b) => b.name === item.brand)?.id, bike_type: types[item.type],
    base_price: item.price, status: 'active', is_featured: item.featured, stock: item.stock,
    avg_rating: item.rating, review_count: item.reviews, source_url: null,
    images: [{ id: next(), url: item.image, is_primary: true, variant_id: null, sort_order: 0 }],
    variants: item.variants.map((v) => ({ id: next(), sku: 'MOCK-' + v.id, frame_size: v.size,
      color: v.color, price: item.price, sale_price: null, is_active: true })),
  }))
  const tables = { categories, brands, products }
  const find = (table, id) => {
    const item = tables[table].find((row) => String(row.id) === String(id))
    if (!item) throw new CatalogMockError('Không tìm thấy dữ liệu.', 404)
    return item
  }
  const tree = (parent = null) => categories.filter((c) => c.parent_id === parent)
    .sort((a, b) => a.sort_order - b.sort_order).map((c) => ({ ...c, children: tree(c.id) }))
  const expanded = (p) => ({ ...p, category: categories.find((c) => c.id === p.category_id),
    brand: brands.find((b) => b.id === p.brand_id) })
  const checkUnique = (table, payload, id) => {
    for (const key of table === 'brands' ? ['name', 'slug'] : ['slug']) {
      if (payload[key] && tables[table].some((row) => row.id !== id && row[key] === payload[key])) {
        throw new CatalogMockError('Giá trị ' + key + ' đã tồn tại.')
      }
    }
  }
  function save(table, id, input) {
    const existing = id == null ? null : find(table, id)
    const payload = { ...input }
    if (!existing && !payload.slug && payload.name) payload.slug = slugify(payload.name)
    if (!existing && (!payload.name || !payload.slug)) throw new CatalogMockError('Thiếu tên hoặc slug.')
    checkUnique(table, payload, existing?.id)
    if (table === 'products') {
      find('categories', payload.category_id ?? existing?.category_id)
      find('brands', payload.brand_id ?? existing?.brand_id)
    }
    if (table === 'categories' && payload.parent_id != null) {
      let parent = find('categories', payload.parent_id)
      while (parent) {
        if (parent.id === existing?.id) throw new CatalogMockError('Danh mục cha không hợp lệ.')
        parent = parent.parent_id == null ? null : find('categories', parent.parent_id)
      }
    }
    const item = existing || { id: next(), ...(table === 'products' ? { variants: [], images: [], status: 'hidden', is_featured: false } :
      table === 'categories' ? { parent_id: null, is_active: true, sort_order: 0 } : {}) }
    Object.assign(item, payload)
    if (!existing) tables[table].push(item)
    return table === 'products' ? expanded(item) : item
  }
  function remove(table, id) {
    const item = find(table, id)
    if (table === 'categories' && (products.some((p) => p.category_id === item.id) || categories.some((c) => c.parent_id === item.id)) ||
      table === 'brands' && products.some((p) => p.brand_id === item.id)) {
      throw new CatalogMockError('Không thể xóa vì vẫn còn dữ liệu liên quan.', 409)
    }
    tables[table].splice(tables[table].indexOf(item), 1)
    return { message: 'Đã xóa.' }
  }
  function productPage(params, internal = false) {
    let rows = products.filter((p) => (internal || p.status === 'active') &&
      (!internal || !params.get('status') || p.status === params.get('status')) &&
      (!params.get('q') || (p.name + ' ' + (p.description || '') + ' ' + (brands.find((b) => b.id === p.brand_id)?.name || '')).toLowerCase().includes(params.get('q').toLowerCase())) &&
      (!params.get('category') || String(p.category_id) === params.get('category')) &&
      (!params.get('brand') || String(p.brand_id) === params.get('brand')) &&
      (!params.get('type') || p.bike_type === params.get('type')) &&
      (!params.has('is_featured') || Boolean(p.is_featured) === ['1', 'true'].includes(params.get('is_featured'))))
    if (['price_min', 'price_max', 'frame_size', 'color'].some((key) => params.get(key))) {
      rows = rows.filter((p) => p.variants.some((v) => v.is_active &&
        (!params.get('frame_size') || v.frame_size === params.get('frame_size')) &&
        (!params.get('color') || String(v.color).toLowerCase().includes(params.get('color').toLowerCase())) &&
        (!params.has('price_min') || Number(v.sale_price ?? v.price) >= Number(params.get('price_min'))) &&
        (!params.has('price_max') || Number(v.sale_price ?? v.price) <= Number(params.get('price_max')))))
    }
    const sort = params.get('sort')
    if (sort === 'price_asc') rows.sort((a, b) => a.base_price - b.base_price)
    else if (sort === 'price_desc') rows.sort((a, b) => b.base_price - a.base_price)
    else if (sort === 'name_asc') rows.sort((a, b) => a.name.localeCompare(b.name))
    else rows.reverse()
    const perPage = Math.max(1, Math.min(100, Number(params.get('per_page')) || 20))
    const page = Math.max(1, Number(params.get('page')) || 1)
    return { data: rows.slice((page - 1) * perPage, page * perPage).map(expanded),
      meta: { current_page: page, last_page: Math.max(1, Math.ceil(rows.length / perPage)), per_page: perPage, total: rows.length } }
  }
  function relation(productId, kind, id, payload, deleting = false) {
    const product = find('products', productId)
    const rows = product[kind]
    const item = id == null ? { id: next() } : rows.find((row) => String(row.id) === String(id))
    if (!item) throw new CatalogMockError('Không tìm thấy dữ liệu.', 404)
    if (deleting) rows.splice(rows.indexOf(item), 1)
    else {
      if (kind === 'variants' && (payload.price < 0 || payload.sale_price != null && payload.sale_price > payload.price ||
        products.some((p) => p.variants.some((v) => v.id !== item.id && v.sku === payload.sku)))) {
        throw new CatalogMockError('SKU hoặc giá biến thể không hợp lệ.')
      }
      if (kind === 'images' && payload.variant_id != null && !product.variants.some((v) => v.id === payload.variant_id)) {
        throw new CatalogMockError('Biến thể không hợp lệ.')
      }
      if (kind === 'images' && payload.is_primary) rows.forEach((row) => { row.is_primary = false })
      Object.assign(item, payload)
      if (id == null) rows.push(item)
    }
    if (kind === 'variants') {
      const prices = rows.filter((v) => v.is_active).map((v) => Number(v.sale_price ?? v.price))
      if (prices.length) product.base_price = Math.min(...prices)
    }
    return deleting ? { message: 'Đã xóa.' } : item
  }
  function related(id) {
    const current = find('products', id)
    if (current.status !== 'active') throw new CatalogMockError('Không tìm thấy sản phẩm.', 404)
    const rank = (p) => (p.category_id === current.category_id ? 0 : p.brand_id === current.brand_id ? 1 : 2)
    return products.filter((p) => p.id !== current.id && p.status === 'active' &&
      (p.category_id === current.category_id || p.brand_id === current.brand_id ||
        (current.bike_type && p.bike_type === current.bike_type)))
      .sort((a, b) => rank(a) - rank(b) ||
        Number(b.brand_id === current.brand_id) - Number(a.brand_id === current.brand_id) || b.id - a.id)
      .slice(0, 4).map(expanded)
  }
  function suggest(term) {
    const q = (term || '').trim().toLowerCase()
    if (q.length > 150) throw new CatalogMockError('Từ khóa quá dài.')
    if (q.length < 2) return []
    return products.filter((p) => p.status === 'active' &&
      (p.name + ' ' + (brands.find((b) => b.id === p.brand_id)?.name || '')).toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id).slice(0, 6).map((p) => ({
        id: p.id, name: p.name, slug: p.slug, brand: brands.find((b) => b.id === p.brand_id)?.name,
        base_price: p.base_price, image: p.images.find((image) => image.is_primary)?.url || p.images[0]?.url || null,
      }))
  }
  return { find, tree, tables, save, remove, productPage, relation, expanded, related, suggest }
}

export const catalogMockStore = createCatalogMockStore()
