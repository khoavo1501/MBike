import { http, HttpResponse } from 'msw'
import { catalogMockStore } from '../../catalog/mock/catalogMockStore.js'
import { mockInventoryStore } from './inventoryStore.js'

const catalogProducts = () => catalogMockStore.tables.products
const brandName = (brandId) => catalogMockStore.tables.brands.find((brand) => Number(brand.id) === Number(brandId))?.name ?? ''
const findVariant = (variantId) => {
  for (const product of catalogProducts()) {
    const variant = product.variants.find((item) => Number(item.id) === Number(variantId))
    if (variant) return { product, variant }
  }
  return null
}

const onHand = new Map(catalogProducts().flatMap((product) =>
  product.variants.map((variant) => [Number(variant.id), product.stock ?? 0])))
const documents = []
const movements = new Map(catalogProducts().flatMap((product) => product.variants.map((variant) => [Number(variant.id), []])))
let documentSequence = 0
let movementSequence = 0

const productForVariant = (variantId) => findVariant(variantId)?.product
const skuFor = (variantId) => findVariant(variantId)?.variant.sku ?? null

const inventoryRows = () => catalogProducts().flatMap((product) => product.variants
  .filter((variant) => variant.is_active !== false)
  .map((variant) => {
  const variantId = Number(variant.id)
  const reserved = mockInventoryStore.getStock(product.id)?.reserved ?? 0
  const quantity = onHand.get(variantId) ?? product.stock

  return {
    id: variantId,
    variant_id: variantId,
    sku: skuFor(variantId),
    on_hand: quantity,
    reserved,
    available: quantity - reserved,
    variant: {
      id: variantId,
      frame_size: variant.frame_size,
      color: variant.color,
      price: variant.price,
      sale_price: variant.sale_price,
    },
    product: { id: product.id, name: product.name, slug: product.slug, brand: brandName(product.brand_id), category: product.bike_type },
    updated_at: new Date().toISOString(),
  }
}))

export function deductForPos(items) {
  const rowsByVariant = new Map(inventoryRows().map((row) => [Number(row.variant_id), row]))
  for (const item of items) {
    const row = rowsByVariant.get(Number(item.variant_id))
    if (!row) throw new Error('Không tìm thấy biến thể trong kho.')
    if (Number(item.quantity) < 1 || row.available < Number(item.quantity)) {
      throw new Error(`Tồn khả dụng của ${row.product.name} không đủ.`)
    }
  }

  for (const item of items) {
    appendMovement({
      variantId: Number(item.variant_id),
      type: 'deduct',
      quantity: Number(item.quantity),
      reason: 'POS sale',
      documentId: null,
    })
  }
}

export function restoreForPos(items, reason = 'POS bill cancellation approved') {
  for (const item of items || []) {
    appendMovement({
      variantId: Number(item.variant_id),
      type: 'restore',
      quantity: Number(item.quantity),
      reason,
      documentId: null,
    })
  }
}

const paginated = (rows, url) => {
  const page = Math.max(1, Number(url.searchParams.get('page') || 1))
  const perPage = Math.min(100, Math.max(1, Number(url.searchParams.get('per_page') || 20)))
  const start = (page - 1) * perPage
  return {
    data: rows.slice(start, start + perPage),
    meta: { current_page: page, last_page: Math.max(1, Math.ceil(rows.length / perPage)), per_page: perPage, total: rows.length },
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

const appendMovement = ({ variantId, type, quantity, reason, documentId }) => {
  const before = onHand.get(variantId) ?? 0
  const signedQuantity = type === 'receipt' || type === 'restore' || (type === 'adjustment' && quantity > 0) ? quantity : -quantity
  const after = before + signedQuantity
  onHand.set(variantId, after)
  const list = movements.get(variantId) || []
  list.unshift({
    id: ++movementSequence,
    inventory_id: variantId,
    variant_id: variantId,
    sku: skuFor(variantId),
    inventory_document_id: documentId,
    order_id: null,
    actor_id: 'mock-staff',
    type,
    quantity: Math.abs(quantity),
    on_hand_before: before,
    on_hand_after: after,
    reserved_before: mockInventoryStore.getStock(productForVariant(variantId)?.id)?.reserved ?? 0,
    reserved_after: mockInventoryStore.getStock(productForVariant(variantId)?.id)?.reserved ?? 0,
    reason,
    created_at: new Date().toISOString(),
    document: documents.find((item) => item.id === documentId) ?? null,
  })
  movements.set(variantId, list)
}

const makeDocument = (type, body) => {
  const items = Array.isArray(body.items) ? body.items : []
  if (!String(body.reason || '').trim() || !items.length) {
    return { error: HttpResponse.json({ message: 'Cần nhập lý do và ít nhất một sản phẩm.' }, { status: 422 }) }
  }

  const seen = new Set()
  for (const item of items) {
    const variantId = Number(item.variant_id)
    const quantity = type === 'adjustment' ? Number(item.delta) : Number(item.quantity)
    if (!productForVariant(variantId) || seen.has(variantId) || !Number.isInteger(quantity) || quantity === 0 || (type !== 'adjustment' && quantity < 1)) {
      return { error: HttpResponse.json({ message: 'Sản phẩm hoặc số lượng trong phiếu không hợp lệ.' }, { status: 422 }) }
    }
    if (type === 'issue') {
      const row = inventoryRows()[variantId - 1]
      if (quantity > row.available) return { error: HttpResponse.json({ message: 'Tồn kho khả dụng không đủ để xuất.' }, { status: 409 }) }
    }
    seen.add(variantId)
  }

  const id = ++documentSequence
  const now = new Date().toISOString()
  const document = {
    id,
    code: `${type === 'receipt' ? 'IN' : type === 'issue' ? 'OUT' : 'ADJ'}-MOCK-${String(id).padStart(4, '0')}`,
    type,
    status: type === 'adjustment' ? 'pending_approval' : 'completed',
    reason: String(body.reason).trim(),
    created_by: 'mock-staff',
    reviewed_by: null,
    reviewed_at: null,
    review_note: null,
    created_at: now,
    items: items.map((item, index) => ({
      id: id * 100 + index + 1,
      inventory_id: Number(item.variant_id),
      variant_id: Number(item.variant_id),
      sku: skuFor(Number(item.variant_id)),
      ...(type === 'adjustment' ? { delta: Number(item.delta) } : { quantity: Number(item.quantity) }),
    })),
  }

  documents.unshift(document)
  if (type !== 'adjustment') {
    for (const item of items) {
      appendMovement({
        variantId: Number(item.variant_id),
        type,
        quantity: Number(item.quantity),
        reason: document.reason,
        documentId: id,
      })
    }
  }
  return { document }
}

const listDocuments = (url) => {
  const type = url.searchParams.get('type') || ''
  const status = url.searchParams.get('status') || ''
  return paginated(documents.filter((document) => (!type || document.type === type) && (!status || document.status === status)), url)
}

export const warehouseHandlers = [
  http.get(/\/internal\/inventory\/low-stock$/, ({ request }) => {
    const url = new URL(request.url)
    return HttpResponse.json(paginated(filterRows(url, true), url))
  }),
  http.get(/\/internal\/inventory\/documents$/, ({ request }) => {
    const url = new URL(request.url)
    return HttpResponse.json(listDocuments(url))
  }),
  http.get(/\/internal\/inventory\/documents\/(\d+)$/, ({ request }) => {
    const id = Number(new URL(request.url).pathname.split('/').at(-1))
    const document = documents.find((item) => item.id === id)
    return document ? HttpResponse.json({ data: document }) : HttpResponse.json({ message: 'Không tìm thấy phiếu kho.' }, { status: 404 })
  }),
  http.post(/\/internal\/inventory\/(receipts|issues|adjustments)$/, async ({ request }) => {
    const body = await request.json()
    const endpoint = new URL(request.url).pathname.split('/').at(-1)
    const type = endpoint === 'receipts' ? 'receipt' : endpoint === 'issues' ? 'issue' : 'adjustment'
    const result = makeDocument(type, body)
    return result.error ?? HttpResponse.json({ data: result.document }, { status: 201 })
  }),
  http.patch(/\/internal\/inventory\/adjustments\/(\d+)\/approve$/, async ({ request }) => {
    const id = Number(new URL(request.url).pathname.split('/').at(-2))
    const document = documents.find((item) => item.id === id)
    const body = await request.json()
    if (!document || document.type !== 'adjustment') return HttpResponse.json({ message: 'Không tìm thấy yêu cầu điều chỉnh.' }, { status: 404 })
    if (document.status !== 'pending_approval') return HttpResponse.json({ message: 'Yêu cầu đã được xử lý.' }, { status: 409 })
    if (!['approve', 'reject'].includes(body.decision)) return HttpResponse.json({ message: 'Quyết định không hợp lệ.' }, { status: 422 })
    if (body.decision === 'approve' && document.items.some((item) => {
      const product = productForVariant(item.variant_id)
      const reserved = mockInventoryStore.getStock(product?.id)?.reserved ?? 0
      return (onHand.get(item.variant_id) ?? 0) + item.delta < reserved
    })) {
      return HttpResponse.json({ message: 'Điều chỉnh không thể làm tồn kho thấp hơn số lượng đang giữ.' }, { status: 409 })
    }

    document.status = body.decision === 'approve' ? 'approved' : 'rejected'
    document.reviewed_by = 'mock-manager'
    document.reviewed_at = new Date().toISOString()
    document.review_note = body.review_note || null
    if (body.decision === 'approve') {
      for (const item of document.items) {
        appendMovement({ variantId: item.variant_id, type: 'adjustment', quantity: item.delta, reason: document.reason, documentId: id })
      }
    }
    return HttpResponse.json({ data: document })
  }),
  http.get(/\/internal\/inventory\/(\d+)\/movements$/, ({ request }) => {
    const url = new URL(request.url)
    const variantId = Number(url.pathname.split('/').at(-2))
    return HttpResponse.json(paginated(movements.get(variantId) || [], url))
  }),
  http.get(/\/internal\/inventory$/, ({ request }) => {
    const url = new URL(request.url)
    return HttpResponse.json(paginated(filterRows(url, false), url))
  }),
]
