import { http, HttpResponse } from 'msw'
import { mockInventoryStore } from '../features/inventory/mock/inventoryStore.js'
import { promoHandlers } from '../features/promo/mock/promoHandlers.js'
import { notifyHandlers } from '../features/notify/mock/notifyHandlers.js'
import { reviewHandlers } from '../features/review/mock/reviewHandlers.js'
import { complaintHandlers } from '../features/complaint/mock/complaintHandlers.js'
import { catalogHandlers } from '../features/catalog/mock/catalogHandlers.js'
import { orderHandlers } from '../features/operations/mock/orderHandlers.js'
import { warehouseHandlers } from '../features/inventory/mock/warehouseHandlers.js'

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
  ...catalogHandlers,
  ...orderHandlers,
  ...warehouseHandlers,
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
  ...notifyHandlers,
  ...reviewHandlers,
  ...complaintHandlers,
]
