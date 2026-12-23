import test from 'node:test'
import assert from 'node:assert/strict'
import { setupServer } from 'msw/node'
import { catalogHandlers } from '../src/features/catalog/mock/catalogHandlers.js'
import { flattenCategories, productPayload, variantPayload } from '../src/features/catalog/catalogForms.js'

test('validates product and variant form values', () => {
  assert.throws(() => variantPayload({ sku: 'A', price: '100', sale_price: '101' }))
  assert.throws(() => variantPayload({ sku: 'A', price: '' }))
  assert.throws(() => variantPayload({ sku: 'A', price: '9007199254740992' }))
  assert.equal(variantPayload({ sku: ' A ', price: '100', sale_price: '80', is_active: true }).sale_price, 80)
  const form = { name: 'Bike', slug: '', category_id: '1', brand_id: '2', base_price: '100',
    specs: '{"Frame":"Aluminium"}', bike_type: '', description: '', source_url: '', is_featured: false }
  assert.equal(productPayload(form).category_id, 1)
  assert.throws(() => productPayload({ ...form, specs: '[]' }))
  assert.throws(() => productPayload({ ...form, base_price: null }))
  assert.equal(flattenCategories([{ id: 1, children: [{ id: 2 }] }])[1].depth, 1)
})

test('mock catalog management updates the public catalog', async () => {
  const server = setupServer(...catalogHandlers)
  server.listen({ onUnhandledRequest: 'error' })
  const base = 'http://localhost/api/v1'
  async function call(path, method = 'GET', body) {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}) })
    return { status: response.status, body: await response.json() }
  }
  try {
    const category = (await call('/internal/categories', 'POST', { name: 'Test category', slug: 'test-category', is_active: true, parent_id: null })).body.data
    const brand = (await call('/internal/brands', 'POST', { name: 'Test brand', slug: 'test-brand' })).body.data
    const product = (await call('/internal/products', 'POST', { name: 'Test bike', slug: 'test-bike',
      category_id: category.id, brand_id: brand.id, base_price: 100, status: 'hidden' })).body.data
    const variant = await call('/internal/products/' + product.id + '/variants', 'POST', { sku: 'TEST-SKU', price: 100, is_active: true })
    assert.equal(variant.status, 201)
    const image = await call('/internal/products/' + product.id + '/images', 'POST', { url: 'https://example.com/bike.jpg', is_primary: true })
    assert.equal(image.status, 201)
    await call('/internal/products/' + product.id + '/status', 'PATCH', { status: 'active' })
    assert.equal((await call('/products/test-bike')).body.data.images.length, 1)
    assert.equal((await call('/internal/categories/' + category.id, 'DELETE')).status, 409)
    await call('/internal/products/' + product.id, 'DELETE')
    assert.equal((await call('/products/test-bike')).status, 404)
    assert.equal((await call('/internal/categories/' + category.id, 'DELETE')).status, 200)
    assert.equal((await call('/internal/brands/' + brand.id, 'DELETE')).status, 200)
  } finally { server.close() }
})
