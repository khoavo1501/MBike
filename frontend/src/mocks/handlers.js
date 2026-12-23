import { http, HttpResponse } from 'msw'
import { mockInventoryStore } from '../features/inventory/mock/inventoryStore.js'
import { promoHandlers } from '../features/promo/mock/promoHandlers.js'
import { products } from '../data/products.js'

const staffAccounts = {
  ad001: { role: 'admin', full_name: 'Nguyễn Minh Anh', password: 'Admin123!' },
  mg001: { role: 'manager', full_name: 'Trần Quốc Huy', password: 'Demo@123' },
  st001: { role: 'staff', full_name: 'Lê Thu Hà', password: 'Demo@123' },
}
const customer = {
  id: 'customer-1',
  role: 'customer',
  full_name: 'Khách hàng MBike',
  email: 'customer@mbike.local',
}
const sessions = new Map(),
  users = new Map([[customer.email, { ...customer, password: 'Password123!' }]]),
  resetOtps = new Map(),
  resetTokens = new Map()
let userSequence = 1,
  tokenSequence = 0
const tokenFrom = (request) => request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
const fail = (message, status = 400) => HttpResponse.json({ message }, { status })
const brands = [...new Set(products.map((product) => product.brand))].map((name, index) => ({
  id: index + 1,
  name,
  slug: name.toLowerCase(),
}))
const categories = ['Road', 'Mountain', 'Gravel', 'Hybrid'].map((name, index) => ({
  id: index + 1,
  name,
  slug: name.toLowerCase(),
}))
// Same mapping as catalogRepository: UI label -> backend bike_type value
const BIKE_TYPES = { Road: 'road', Mountain: 'mtb', Gravel: 'gravel', Hybrid: 'hybrid' }
const bikeTypeOf = (product) => BIKE_TYPES[product.type] || product.type.toLowerCase()
const resource = (product) => ({
  id: Number(product.id.replace('bike-', '')),
  slug: product.slug,
  name: product.name,
  description: product.description,
  base_price: product.price,
  bike_type: bikeTypeOf(product),
  brand: brands.find((item) => item.name === product.brand),
  category: categories.find((item) => item.name === product.type),
  is_featured: product.featured,
  images: [{ id: Number(product.id.replace('bike-', '')), url: product.image, is_primary: true, variant_id: null, sort_order: 0 }],
  avg_rating: product.rating,
  review_count: product.reviews,
  stock: product.stock,
  specs: product.specs,
  variants: product.variants.map((variant) => ({
    id: variant.id,
    sku: `MOCK-${variant.id}`,
    frame_size: variant.size,
    color: variant.color,
    price: product.price,
    sale_price: null,
  })),
})

export const handlers = [
  http.post(/\/internal\/auth\/login$/, async ({ request }) => {
    const { username, password } = await request.json()
    const account = staffAccounts[String(username || '').toLowerCase()]
    if (!account || account.password !== password)
      return fail('Thông tin đăng nhập không đúng.', 401)
    const user = { id: username, role: account.role, full_name: account.full_name, username }
    const token = `mock-${++tokenSequence}`
    sessions.set(token, user)
    return HttpResponse.json({ data: { token, user, role: user.role } })
  }),
  http.get(/\/internal\/me$/, ({ request }) => {
    const user = sessions.get(tokenFrom(request))
    return user
      ? HttpResponse.json({ data: { user, role: user.role } })
      : fail('Phiên đăng nhập không hợp lệ.', 401)
  }),
  http.post(/\/internal\/auth\/logout$/, ({ request }) => {
    sessions.delete(tokenFrom(request))
    return HttpResponse.json({ message: 'Đã đăng xuất.' })
  }),
  http.post(/\/auth\/login$/, async ({ request }) => {
    const { email, password } = await request.json()
    const user = users.get(String(email || '').toLowerCase())
    if (!user || user.password !== password) return fail('Email hoặc mật khẩu không đúng.', 401)
    const { password: _secret, ...publicUser } = user
    const token = `mock-${++tokenSequence}`
    sessions.set(token, publicUser)
    return HttpResponse.json({ data: { token, user: publicUser, role: publicUser.role } })
  }),
  http.post(/\/auth\/logout$/, ({ request }) => {
    sessions.delete(tokenFrom(request))
    return HttpResponse.json({ message: 'Đã đăng xuất.' })
  }),
  http.post(/\/auth\/register$/, async ({ request }) => {
    const { full_name, email, password, password_confirmation, phone } = await request.json()
    const address = String(email || '').toLowerCase()
    if (users.has(address)) return fail('Email đã được đăng ký.', 409)
    if (
      !full_name ||
      !password ||
      password !== password_confirmation ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
    )
      return fail('Thông tin đăng ký chưa hợp lệ.', 422)
    const user = {
      id: `customer-${++userSequence}`,
      role: 'customer',
      full_name,
      email: address,
      phone: phone || null,
    }
    users.set(address, { ...user, password })
    const token = `mock-${++tokenSequence}`
    sessions.set(token, user)
    return HttpResponse.json({ data: { user, token, token_type: 'Bearer' } }, { status: 201 })
  }),
  http.post(/\/auth\/forgot-password$/, async ({ request }) => {
    const { email } = await request.json()
    const address = String(email || '').toLowerCase()
    if (!users.has(address)) return fail('Không tìm thấy tài khoản.', 404)
    resetOtps.set(address, { otp: '123456', expiresAt: Date.now() + 600000 })
    return HttpResponse.json({ message: 'Mã xác minh đã được gửi.' })
  }),
  http.post(/\/auth\/verify-otp$/, async ({ request }) => {
    const { email, otp } = await request.json()
    const address = String(email || '').toLowerCase(),
      pending = resetOtps.get(address)
    if (!pending) return fail('Yêu cầu xác minh không tồn tại.', 404)
    if (Date.now() > pending.expiresAt) return fail('Mã OTP đã hết hạn.', 410)
    if (otp !== pending.otp) return fail('Mã OTP không chính xác.', 422)
    const reset_token = `reset-${++tokenSequence}`
    resetTokens.set(reset_token, { email: address, expiresAt: Date.now() + 600000 })
    resetOtps.delete(address)
    return HttpResponse.json({ data: { reset_token } })
  }),
  http.post(/\/auth\/reset-password$/, async ({ request }) => {
    const { email, reset_token, password, password_confirmation } = await request.json()
    const address = String(email || '').toLowerCase(),
      pending = resetTokens.get(reset_token)
    if (!pending || pending.email !== address) return fail('Reset token không hợp lệ.', 422)
    if (Date.now() > pending.expiresAt) return fail('Reset token đã hết hạn.', 410)
    if (!password || password !== password_confirmation)
      return fail('Mật khẩu xác nhận chưa khớp.', 422)
    const user = users.get(address)
    if (!user) return fail('Không tìm thấy tài khoản.', 404)
    users.set(address, { ...user, password })
    resetTokens.delete(reset_token)
    return HttpResponse.json({ message: 'Đã cập nhật mật khẩu.' })
  }),
  http.get(/\/products$/, ({ request }) => {
    const params = new URL(request.url).searchParams,
      q = (params.get('q') || '').toLowerCase(),
      brandId = Number(params.get('brand')),
      categoryId = Number(params.get('category'))
    let result = products.filter(
      (product) =>
        (!q || `${product.name} ${product.brand}`.toLowerCase().includes(q)) &&
        (!params.has('brand') ||
          brands.find((item) => item.name === product.brand)?.id === brandId) &&
        (!params.has('category') ||
          categories.find((item) => item.name === product.type)?.id === categoryId) &&
        (!params.has('type') || bikeTypeOf(product) === params.get('type')) &&
        (!params.has('is_featured') || Boolean(product.featured) === ['1', 'true'].includes(params.get('is_featured'))),
    )
    result = result.filter((product) => {
      const variants = product.variants.filter((variant) =>
        (!params.has('frame_size') || variant.size === params.get('frame_size')) &&
        (!params.has('color') || String(variant.color).toLowerCase().includes(params.get('color').toLowerCase())) &&
        (!params.has('price_min') || product.price >= Number(params.get('price_min'))) &&
        (!params.has('price_max') || product.price <= Number(params.get('price_max'))),
      )
      return variants.length > 0
    })
    const sort = params.get('sort')
    if (sort === 'price_asc') result.sort((a, b) => a.price - b.price)
    if (sort === 'price_desc') result.sort((a, b) => b.price - a.price)
    if (sort === 'name_asc') result.sort((a, b) => a.name.localeCompare(b.name))
    if (sort === 'newest') result.reverse()
    const perPage = Math.max(1, Math.min(100, Number(params.get('per_page')) || 20))
    const page = Math.max(1, Number(params.get('page')) || 1)
    const lastPage = Math.max(1, Math.ceil(result.length / perPage))
    const pageUrl = (number) => {
      const url = new URL(request.url)
      url.searchParams.set('page', String(number))
      return url.toString()
    }
    return HttpResponse.json({
      data: result.slice((page - 1) * perPage, page * perPage).map(resource),
      meta: { current_page: page, last_page: lastPage, per_page: perPage, total: result.length },
      links: {
        first: pageUrl(1), last: pageUrl(lastPage),
        prev: page > 1 ? pageUrl(page - 1) : null,
        next: page < lastPage ? pageUrl(page + 1) : null,
      },
    })
  }),
  http.get(/\/products\/([^/]+)$/, ({ request }) => {
    const slug = decodeURIComponent(new URL(request.url).pathname.split('/').at(-1))
    const product = products.find((item) => item.slug === slug)
    return product
      ? HttpResponse.json({ data: resource(product) })
      : fail('Không tìm thấy sản phẩm.', 404)
  }),
  http.get(/\/categories$/, () => HttpResponse.json({ data: categories })),
  http.get(/\/brands$/, () => HttpResponse.json({ data: brands })),
  http.get(/\/inventory\/([^/]+)$/, ({ request }) => {
    const id = decodeURIComponent(new URL(request.url).pathname.split('/').at(-1)),
      stock = mockInventoryStore.getStock(id)
    return stock ? HttpResponse.json({ data: stock }) : fail('Không tìm thấy sản phẩm.', 404)
  }),
  http.post(/\/inventory\/reservations$/, async ({ request }) => {
    try {
      const body = await request.json()
      return HttpResponse.json(
        { data: mockInventoryStore.reserve(body.product_id, body.quantity, body.reference) },
        { status: 201 },
      )
    } catch (error) {
      return fail(error.message, 409)
    }
  }),
  http.post(/\/inventory\/reservations\/([^/]+)\/release$/, ({ request }) => {
    const id = decodeURIComponent(new URL(request.url).pathname.split('/').at(-2))
    try {
      return HttpResponse.json({ data: mockInventoryStore.release(id) })
    } catch (error) {
      return fail(error.message, 404)
    }
  }),
  http.post(/\/inventory\/adjustments$/, async ({ request }) => {
    try {
      const body = await request.json()
      return HttpResponse.json({
        data: mockInventoryStore.adjust(body.product_id, body.delta, body.reason),
      })
    } catch (error) {
      return fail(error.message, 400)
    }
  }),
  ...promoHandlers,
]
