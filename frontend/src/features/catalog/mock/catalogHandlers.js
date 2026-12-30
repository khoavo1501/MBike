import { http, HttpResponse } from 'msw'
import { catalogMockStore as store, CatalogMockError } from './catalogMockStore.js'

const handle = (operation, status = 200) => async (args) => {
  try {
    return HttpResponse.json(await operation(args), { status })
  } catch (error) {
    return HttpResponse.json({ message: error.message }, { status: error.status || 500 })
  }
}
const data = (value) => ({ data: value })
const idFrom = (request, offset = 1) => new URL(request.url).pathname.split('/').at(-offset)
const paramsOf = (request) => new URL(request.url).searchParams
const publicTree = (items) => items.filter((item) => item.is_active).map((item) => ({
  ...item, children: publicTree(item.children || []),
}))

async function relationPayload(request) {
  if (!request.headers.get('content-type')?.includes('multipart/form-data')) return request.json()
  const form = await request.formData()
  const file = form.get('image')
  if (!file || typeof file.arrayBuffer !== 'function' || file.size > 2 * 1024 * 1024 ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new CatalogMockError('Ảnh không hợp lệ. Chọn JPG, PNG hoặc WebP tối đa 2 MB.')
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return {
    url: 'data:' + file.type + ';base64,' + btoa(binary),
    variant_id: form.get('variant_id') ? Number(form.get('variant_id')) : null,
    is_primary: form.get('is_primary') === '1',
    sort_order: Number(form.get('sort_order') || 0),
  }
}

export const catalogHandlers = [
  http.get(/\/internal\/products$/, handle(({ request }) => store.productPage(paramsOf(request), true))),
  http.get(/\/internal\/products\/\d+$/, handle(({ request }) => data(store.expanded(store.find('products', idFrom(request)))))),
  http.post(/\/internal\/products$/, handle(async ({ request }) => data(store.save('products', null, await request.json())), 201)),
  http.put(/\/internal\/products\/\d+$/, handle(async ({ request }) => data(store.save('products', idFrom(request), await request.json())))),
  http.patch(/\/internal\/products\/\d+\/status$/, handle(async ({ request }) => data(store.save('products', idFrom(request, 2), await request.json())))),
  http.delete(/\/internal\/products\/\d+$/, handle(({ request }) => store.remove('products', idFrom(request)))),
  ...['variants', 'images'].flatMap((kind) => {
    const base = new RegExp('/internal/products/\\d+/' + kind + '$')
    const item = new RegExp('/internal/products/\\d+/' + kind + '/\\d+$')
    return [
      http.post(base, handle(async ({ request }) => data(store.relation(idFrom(request, 2), kind, null, await relationPayload(request))), 201)),
      ...(kind === 'images' ? [http.post(item, handle(async ({ request }) =>
        data(store.relation(idFrom(request, 3), kind, idFrom(request), await relationPayload(request)))))] : []),
      http.put(item, handle(async ({ request }) => data(store.relation(idFrom(request, 3), kind, idFrom(request), await request.json())))),
      http.delete(item, handle(({ request }) => store.relation(idFrom(request, 3), kind, idFrom(request), {}, true))),
    ]
  }),
  ...['categories', 'brands'].flatMap((table) => [
    http.get(new RegExp('/internal/' + table + '$'), handle(() => data(table === 'categories' ? store.tree() : store.tables.brands))),
    http.post(new RegExp('/internal/' + table + '$'), handle(async ({ request }) => data(store.save(table, null, await request.json())), 201)),
    http.put(new RegExp('/internal/' + table + '/\\d+$'), handle(async ({ request }) => data(store.save(table, idFrom(request), await request.json())))),
    http.delete(new RegExp('/internal/' + table + '/\\d+$'), handle(({ request }) => store.remove(table, idFrom(request)))),
  ]),
  http.get(/\/products$/, handle(({ request }) => store.productPage(paramsOf(request)))),
  http.get(/\/products\/suggest$/, handle(({ request }) => data(store.suggest(paramsOf(request).get('q'))))),
  http.get(/\/products\/\d+\/related$/, handle(({ request }) => data(store.related(idFrom(request, 2))))),
  http.get(/\/products\/[^/]+$/, handle(({ request }) => {
    const slug = decodeURIComponent(idFrom(request))
    const product = store.tables.products.find((item) => item.slug === slug && item.status === 'active')
    if (!product) throw new CatalogMockError('Không tìm thấy sản phẩm.', 404)
    return data(store.expanded(product))
  })),
  http.get(/\/categories$/, handle(() => data(publicTree(store.tree())))),
  http.get(/\/brands$/, handle(() => data(store.tables.brands))),
]
