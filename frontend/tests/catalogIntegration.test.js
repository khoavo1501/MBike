import test from 'node:test'
import assert from 'node:assert/strict'
import { setupServer } from 'msw/node'
import { catalogHandlers } from '../src/features/catalog/mock/catalogHandlers.js'

test('catalog publishing, variant pricing and filtered browsing work together', async () => {
  const server = setupServer(...catalogHandlers)
  server.listen({ onUnhandledRequest: 'error' })
  async function call(path, method = 'GET', body) {
    const response = await fetch('http://localhost/api/v1' + path, {
      method, headers: { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    return { status: response.status, body: await response.json() }
  }
  try {
    const category = (await call('/internal/categories', 'POST', { name: 'Flow category', slug: 'flow-category' })).body.data
    const brand = (await call('/internal/brands', 'POST', { name: 'Flow brand', slug: 'flow-brand' })).body.data
    const product = (await call('/internal/products', 'POST', {
      name: 'Flow bike', slug: 'flow-bike', category_id: category.id, brand_id: brand.id,
      base_price: 1000, bike_type: 'road',
    })).body.data
    const path = '/internal/products/' + product.id
    assert.equal((await call('/products/flow-bike')).status, 404)
    assert.equal((await call(path + '/variants', 'POST', {
      sku: 'FLOW-BAD', price: 1000, sale_price: 1100, is_active: true,
    })).status, 422)
    const variant = (await call(path + '/variants', 'POST', {
      sku: 'FLOW-M', price: 1000, frame_size: 'M', color: 'Black', is_active: true,
    })).body.data
    assert.equal((await call(path + '/variants/' + variant.id, 'PUT', {
      sku: 'FLOW-M', price: 1000, sale_price: 800, frame_size: 'M', color: 'Black', is_active: true,
    })).status, 200)
    assert.equal((await call(path + '/status', 'PATCH', { status: 'active' })).status, 200)
    const listing = await call('/products?category=' + category.id + '&brand=' + brand.id +
      '&type=road&frame_size=M&color=black&price_max=850&per_page=1&page=1')
    assert.equal(listing.body.meta.total, 1)
    assert.equal(listing.body.data[0].id, product.id)
    assert.equal((await call('/products/flow-bike')).body.data.base_price, 800)
    assert.equal((await call(path + '/status', 'PATCH', { status: 'hidden' })).status, 200)
    assert.equal((await call('/products/flow-bike')).status, 404)
  } finally { server.close() }
})
