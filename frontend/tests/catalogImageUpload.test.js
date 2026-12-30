import test from 'node:test'
import assert from 'node:assert/strict'
import { setupServer } from 'msw/node'
import { catalogHandlers } from '../src/features/catalog/mock/catalogHandlers.js'
import { catalogMockStore } from '../src/features/catalog/mock/catalogMockStore.js'

test('mock catalog accepts multipart image uploads and replacements', async () => {
  const server = setupServer(...catalogHandlers)
  server.listen({ onUnhandledRequest: 'error' })
  try {
    const product = catalogMockStore.tables.products[0]
    const endpoint = 'http://localhost/api/v1/internal/products/' + product.id + '/images'
    const form = new FormData()
    form.append('image', new Blob(['image bytes'], { type: 'image/png' }), 'bike.png')
    form.append('is_primary', '1')
    form.append('sort_order', '2')
    const response = await fetch(endpoint, { method: 'POST', body: form })
    assert.equal(response.status, 201)
    const { data } = await response.json()
    assert.match(data.url, /^data:image\/png;base64,/)
    assert.equal(data.is_primary, true)
    const replacement = new FormData()
    replacement.append('image', new Blob(['replacement'], { type: 'image/webp' }), 'bike.webp')
    replacement.append('_method', 'PUT')
    const updated = await fetch(endpoint + '/' + data.id, { method: 'POST', body: replacement })
    assert.equal(updated.status, 200)
    assert.match((await updated.json()).data.url, /^data:image\/webp;base64,/)
  } finally {
    server.close()
  }
})
