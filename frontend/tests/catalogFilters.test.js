import test from 'node:test'
import assert from 'node:assert/strict'
import { readCatalogFilters, updateCatalogParams, productGallery } from '../src/services/api/catalogFilters.js'

test('reads valid catalog filters and ignores invalid pagination and sorting', () => {
  const filters = readCatalogFilters(new URLSearchParams('q=xe&category=3&brand=2&price_min=0&page=-1&sort=unknown'))
  assert.deepEqual(filters, { q: 'xe', category: '3', brand: '2', price_min: '0', page: 1 })
  assert.deepEqual(readCatalogFilters(new URLSearchParams('category=99999999999999999999&price_max=99999999999999999999&page=99999999999999999999')), { page: 1 })
})

test('changing filters resets the page while changing page preserves filters', () => {
  const params = new URLSearchParams('brand=2&page=3')
  const changed = updateCatalogParams(params, { color: 'Đen' })
  assert.equal(changed.has('page'), false)
  assert.equal(changed.get('brand'), '2')
  assert.equal(updateCatalogParams(changed, { page: 2 }, false).get('page'), '2')
  assert.equal(params.get('page'), '3')
})

test('gallery prioritizes the selected variant and shared images without duplicates', () => {
  const shared = { url: 'shared.jpg', variant_id: null }
  const specific = { url: 'red.jpg', variant_id: 2 }
  const other = { url: 'blue.jpg', variant_id: 3 }
  assert.deepEqual(productGallery({ images: [shared, specific, other] }, { images: [specific] }), [specific, shared])
  assert.deepEqual(productGallery({}, null), [])
  assert.deepEqual(productGallery({ images: [other] }, { images: [] }), [])
})
