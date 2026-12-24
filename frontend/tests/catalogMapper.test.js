import test from 'node:test'
import assert from 'node:assert/strict'
import { mapProduct, mapProductPage } from '../src/services/api/catalogMapper.js'

test('maps product prices, images, variants and catalog labels', () => {
  const product = mapProduct({
    id: 7, name: 'Bike', slug: 'bike', bike_type: 'mtb', base_price: '4500000',
    brand: { id: 2, name: 'Giant' }, category: { id: 3, name: 'Địa hình' },
    is_featured: true, avg_rating: '4.50', review_count: '3',
    images: [
      { id: 1, url: 'gallery.jpg', variant_id: 9 },
      { id: 2, url: 'primary.jpg', is_primary: true },
    ],
    variants: [{ id: 9, sku: 'BIKE-M', frame_size: 'M', color: 'Black', price: 5000000, sale_price: 4500000 }],
    specs: { Frame: 'Aluminium' },
  })
  assert.equal(product.brand, 'Giant')
  assert.equal(product.type, 'Mountain')
  assert.equal(product.price, 4500000)
  assert.equal(product.image, 'primary.jpg')
  assert.equal(product.variants[0].sku, 'BIKE-M')
  assert.equal(product.variants[0].price, 4500000)
  assert.equal(product.variants[0].size, 'M')
  assert.equal(product.variants[0].images[0].url, 'gallery.jpg')
  assert.equal(product.isFeatured, true)
  assert.equal(product.rating, 4.5)
  assert.equal(product.reviews, 3)
})

test('handles missing optional fields without inventing stock', () => {
  const product = mapProduct({ id: 1, base_price: 0, specs: null })
  assert.equal(product.image, '')
  assert.equal(product.price, 0)
  assert.equal(product.stock, null)
  assert.deepEqual(product.variants, [])
  assert.deepEqual(product.specs, {})
})

test('uses variant images supplied by the detail resource', () => {
  const product = mapProduct({ variants: [{ id: 2, price: 100, images: [{ url: 'variant.jpg' }] }] })
  assert.equal(product.variants[0].images[0].url, 'variant.jpg')
  assert.equal(product.variants[0].salePrice, null)
})

test('preserves Laravel pagination metadata and supports unpaginated mocks', () => {
  const page = mapProductPage({
    data: [{ id: 1, base_price: 10 }],
    meta: { current_page: 2, last_page: 5, per_page: 20, total: 95 },
    links: { next: '/products?page=3' },
  })
  assert.equal(page.items[0].id, 1)
  assert.deepEqual(page.meta, { currentPage: 2, lastPage: 5, perPage: 20, total: 95 })
  assert.equal(page.links.next, '/products?page=3')
  assert.equal(mapProductPage([{ id: 1 }]).meta.total, 1)
  assert.equal(mapProductPage({ data: [] }).meta.lastPage, 1)
})
