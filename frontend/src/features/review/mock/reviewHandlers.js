import { http, HttpResponse } from 'msw'

let nextReviewId = 3
let nextReplyId = 2

const mockReviews = [
  {
    id: 1,
    product_id: 1,
    user_id: 2,
    order_item_id: 101,
    rating: 5,
    comment: 'Xe đạp nhẹ, sang số mượt, giao hàng đóng gói kỹ.',
    is_visible: true,
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    replies: [
      {
        id: 1,
        review_id: 1,
        staff_id: 3,
        content: 'Cảm ơn bạn đã tin tưởng MBike! Chúc bạn có những cung đường thật vui.',
        created_at: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
  },
  {
    id: 2,
    product_id: 1,
    user_id: 5,
    order_item_id: 102,
    rating: 4,
    comment: 'Khung xe chắc chắn, yên hơi cứng lúc mới chạy nhưng đi quen rất ổn.',
    is_visible: true,
    created_at: new Date(Date.now() - 5 * 86400000).toISOString(),
    replies: [],
  },
]

export const reviewHandlers = [
  http.get(/\/products\/(\d+)\/reviews$/, ({ params }) => {
    const productId = Number(params[0])
    const visible = mockReviews.filter((r) => r.product_id === productId && r.is_visible)
    const count = visible.length
    const avg = count ? Number((visible.reduce((s, r) => s + r.rating, 0) / count).toFixed(2)) : 0
    return HttpResponse.json({
      data: visible,
      summary: { review_count: count, avg_rating: avg },
      current_page: 1,
      last_page: 1,
      total: count,
    })
  }),

  http.post(/\/products\/(\d+)\/reviews$/, async ({ params, request }) => {
    const productId = Number(params[0])
    const body = await request.json()
    if (!body?.order_item_id || !body?.rating) {
      return HttpResponse.json({ message: 'Vui lòng chọn sản phẩm đã mua và số sao.' }, { status: 422 })
    }
    const created = {
      id: nextReviewId++,
      product_id: productId,
      user_id: 2,
      order_item_id: Number(body.order_item_id),
      rating: Number(body.rating),
      comment: body.comment || '',
      is_visible: true,
      created_at: new Date().toISOString(),
      replies: [],
    }
    mockReviews.unshift(created)
    return HttpResponse.json({ data: created }, { status: 201 })
  }),

  http.put(/\/reviews\/(\d+)$/, async ({ params, request }) => {
    const id = Number(params[0])
    const item = mockReviews.find((r) => r.id === id)
    if (!item) return HttpResponse.json({ message: 'Không tìm thấy đánh giá.' }, { status: 404 })
    const body = await request.json()
    Object.assign(item, body)
    return HttpResponse.json({ data: item })
  }),

  http.delete(/\/reviews\/(\d+)$/, ({ params }) => {
    const id = Number(params[0])
    const idx = mockReviews.findIndex((r) => r.id === id)
    if (idx !== -1) mockReviews.splice(idx, 1)
    return HttpResponse.json({ message: 'Đã xóa đánh giá.' })
  }),

  http.get(/\/internal\/reviews$/, ({ request }) => {
    const url = new URL(request.url)
    const isVisible = url.searchParams.get('is_visible')
    const rating = url.searchParams.get('rating')
    const filtered = mockReviews.filter((r) => {
      const mVis = isVisible === null || isVisible === '' ? true : r.is_visible === (isVisible === 'true')
      const mRat = rating === null || rating === '' ? true : r.rating === Number(rating)
      return mVis && mRat
    })
    return HttpResponse.json({
      data: filtered,
      current_page: 1,
      last_page: 1,
      total: filtered.length,
    })
  }),

  http.post(/\/internal\/reviews\/(\d+)\/reply$/, async ({ params, request }) => {
    const id = Number(params[0])
    const review = mockReviews.find((r) => r.id === id)
    if (!review) return HttpResponse.json({ message: 'Không tìm thấy đánh giá.' }, { status: 404 })
    const body = await request.json()
    const reply = {
      id: nextReplyId++,
      review_id: id,
      staff_id: 3,
      content: body.content,
      created_at: new Date().toISOString(),
    }
    review.replies = [...(review.replies || []), reply]
    return HttpResponse.json({ data: reply }, { status: 201 })
  }),

  http.patch(/\/internal\/reviews\/(\d+)\/visibility$/, async ({ params, request }) => {
    const id = Number(params[0])
    const review = mockReviews.find((r) => r.id === id)
    if (!review) return HttpResponse.json({ message: 'Không tìm thấy đánh giá.' }, { status: 404 })
    const body = await request.json()
    review.is_visible = Boolean(body.is_visible)
    return HttpResponse.json({ data: review })
  }),
]

