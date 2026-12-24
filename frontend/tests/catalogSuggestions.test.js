import test from 'node:test'
import assert from 'node:assert/strict'
import { setupServer } from 'msw/node'
import { catalogHandlers } from '../src/features/catalog/mock/catalogHandlers.js'

test('suggestions and related products respect catalog limits and visibility', async () => {
  const server = setupServer(...catalogHandlers)
  server.listen({ onUnhandledRequest: 'error' })
  const base = 'http://localhost/api/v1'
  const get = async (path) => {
    const response = await fetch(base + path)
    return { status: response.status, data: (await response.json()).data }
  }
  try {
    assert.deepEqual((await get('/products/suggest?q=r')).data, [])
    const suggestions = (await get('/products/suggest?q=Giant')).data
    assert.ok(suggestions.length > 0 && suggestions.length <= 6)
    assert.ok(suggestions.every((item) => item.brand === 'Giant' && item.slug))
    const product = suggestions[0]
    const related = (await get('/products/' + product.id + '/related')).data
    assert.ok(related.length <= 4)
    assert.ok(related.every((item) => item.id !== product.id && item.status === 'active'))
    assert.equal((await get('/products/99999999/related')).status, 404)
  } finally { server.close() }
})
