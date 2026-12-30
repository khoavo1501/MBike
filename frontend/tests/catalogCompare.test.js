import test from 'node:test'
import assert from 'node:assert/strict'
import { COMPARE_LIMIT, compareItem, normalizeCompareItems, formatSpec } from '../src/features/catalog/compare/compareUtils.js'

test('normalizes saved selections, removes duplicates and limits the list', () => {
  const products = Array.from({ length: 6 }, (_, index) => ({ id: index + 1, slug: `bike-${index + 1}`, name: `Bike ${index + 1}` }))
  const items = normalizeCompareItems([null, products[0], products[0], { ...products[1], slug: products[0].slug }, ...products.slice(1)])
  assert.equal(items.length, COMPARE_LIMIT)
  assert.deepEqual(items.map((item) => item.id), ['1', '2', '3', '4'])
  assert.equal(compareItem({ id: 1 }), null)
  assert.deepEqual(normalizeCompareItems({}), [])
})

test('formats missing and structured technical specifications', () => {
  assert.equal(formatSpec(null), '—')
  assert.equal(formatSpec(false), 'Không')
  assert.equal(formatSpec(['carbon', 'aluminium']), 'carbon, aluminium')
  assert.equal(formatSpec({ frame_size: 52 }), 'frame size: 52')
})
