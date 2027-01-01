import { http, HttpResponse } from 'msw'
import { catalogMockStore } from '../../catalog/mock/catalogMockStore.js'
import { deductForPos } from '../../inventory/mock/warehouseHandlers.js'

let sequence = 0
export const posOrders = []

function makeSale(body, paymentMethod) {
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return HttpResponse.json({ message: 'Thêm ít nhất một biến thể vào giỏ hàng.' }, { status: 422 })
  }

  const items = []
  for (const requested of body.items) {
    const match = catalogMockStore.tables.products
      .flatMap((product) => product.variants.map((variant) => ({ product, variant })))
      .find(({ variant }) => Number(variant.id) === Number(requested.variant_id))
    if (!match || match.variant.is_active === false || !Number.isInteger(Number(requested.quantity)) || Number(requested.quantity) < 1) {
      return HttpResponse.json({ message: 'Sản phẩm hoặc số lượng không hợp lệ.' }, { status: 422 })
    }

    const unitPrice = Number(match.variant.sale_price ?? match.variant.price)
    items.push({
      id: ++sequence,
      variant_id: Number(match.variant.id),
      product_name: match.product.name,
      variant_label: [match.variant.frame_size, match.variant.color].filter(Boolean).join(' / '),
      sku: match.variant.sku,
      unit_price: unitPrice,
      quantity: Number(requested.quantity),
      line_total: unitPrice * Number(requested.quantity),
    })
  }

  try {
    deductForPos(items)
  } catch (error) {
    return HttpResponse.json({ message: error.message }, { status: 409 })
  }

  const now = new Date().toISOString()
  const total = items.reduce((sum, item) => sum + item.line_total, 0)
  const order = {
    id: 700000 + sequence,
    order_code: `POS-MOCK-${String(sequence).padStart(5, '0')}`,
    channel: 'pos',
    status: 'completed',
    payment_status: 'paid',
    payment_method: paymentMethod,
    inventory_deducted: true,
    customer: {
      id: body.customer_id ?? null,
      name: body.receiver_name || 'Khách lẻ',
      email: null,
      phone: body.receiver_phone ?? null,
    },
    subtotal: total,
    shipping_fee: 0,
    discount_total: 0,
    grand_total: total,
    items_count: items.length,
    items,
    created_at: now,
    updated_at: now,
  }
  posOrders.unshift(order)

  return order
}

export const posHandlers = [
  http.post(/\/internal\/pos\/orders\/cash$/, async ({ request }) => {
    const order = makeSale(await request.json(), 'cash')
    if (order instanceof HttpResponse) return order
    return HttpResponse.json({ data: order }, { status: 201 })
  }),
  http.post(/\/internal\/pos\/orders\/stripe$/, async ({ request }) => {
    const order = makeSale(await request.json(), 'stripe')
    if (order instanceof HttpResponse) return order
    return HttpResponse.json({ data: order, checkout_url: null, mock: true }, { status: 201 })
  }),
]
