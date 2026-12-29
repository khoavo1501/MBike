import { http, HttpResponse } from 'msw'
import { products } from '../../../data/products.js'
import { mockInventoryStore } from './inventoryStore.js'

const inventoryRows = () => products.map((product, index) => {
  const stock = mockInventoryStore.getStock(product.id)
  const reserved = stock?.reserved ?? 0
  const onHand = (stock?.available ?? product.stock) + reserved
  const variant = product.variants?.[0]

  return {
    id: index + 1,
    variant_id: index + 1,
    sku: `${product.brand.toUpperCase().replaceAll(' ', '-')}-${String(index + 1).padStart(3, '0')}`,
    on_hand: onHand,
    reserved,
    available: onHand - reserved,
    variant: {
      id: index + 1,
      frame_size: variant?.size ?? 'M',
      color: variant?.color ?? 'Đen',
      price: product.price,
      sale_price: null,
    },
    product: {
      id: index + 1,
      name: product.name,
      slug: product.slug,
      brand: product.brand,
      category: product.type,
    },
    updated_at: new Date().toISOString(),
  }
})

const paginated = (rows, url) => {
  const page = Math.max(1, Number(url.searchParams.get('page') || 1))
  const perPage = Math.min(100, Math.max(1, Number(url.searchParams.get('per_page') || 20)))
  const start = (page - 1) * perPage
  return {
    data: rows.slice(start, start + perPage),
    meta: {
      current_page: page,
      last_page: Math.max(1, Math.ceil(rows.length / perPage)),
      per_page: perPage,
      total: rows.length,
    },
  }
}

const filterRows = (url, lowStock) => {
  const query = (url.searchParams.get('q') || '').trim().toLowerCase()
  const threshold = Math.max(0, Number(url.searchParams.get('threshold') || 5))
  return inventoryRows()
    .filter((row) => !query || `${row.sku} ${row.product.name} ${row.product.brand}`.toLowerCase().includes(query))
    .filter((row) => !lowStock || row.available <= threshold)
    .sort((left, right) => lowStock ? left.available - right.available : left.product.name.localeCompare(right.product.name))
}

export const warehouseHandlers = [
  http.get(/\/internal\/inventory\/low-stock$/, ({ request }) => {
    const url = new URL(request.url)
    return HttpResponse.json(paginated(filterRows(url, true), url))
  }),
  http.get(/\/internal\/inventory\/(\d+)\/movements$/, () =>
    HttpResponse.json({
      data: [],
      meta: { current_page: 1, last_page: 1, per_page: 20, total: 0 },
    }),
  ),
  http.get(/\/internal\/inventory$/, ({ request }) => {
    const url = new URL(request.url)
    return HttpResponse.json(paginated(filterRows(url, false), url))
  }),
]
