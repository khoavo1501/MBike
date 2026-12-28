import { http, HttpResponse } from 'msw'

let nextBannerId = 3
let nextPageId = 5
let nextCouponId = 3

const mockCoupons = [
  {
    id: 1,
    code: 'MBIKE10',
    type: 'percent',
    value: 10,
    min_order_value: 500000,
    max_discount: 500000,
    usage_limit: 100,
    per_user_limit: 1,
    used_count: 12,
    starts_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    ends_at: new Date(Date.now() + 30 * 86400000).toISOString(),
    is_active: true,
  },
  {
    id: 2,
    code: 'GIAM100K',
    type: 'fixed',
    value: 100000,
    min_order_value: 1000000,
    max_discount: null,
    usage_limit: 50,
    per_user_limit: 1,
    used_count: 5,
    starts_at: new Date(Date.now() - 86400000).toISOString(),
    ends_at: new Date(Date.now() + 14 * 86400000).toISOString(),
    is_active: true,
  },
]

const mockBanners = [
  {
    id: 1,
    title: 'Bộ sưu tập Road & Gravel 2026',
    image_url:
      'https://images.unsplash.com/photo-1511994298241-608e28f14fde?auto=format&fit=crop&w=2200&q=90',
    link_url: '/products?type=Road',
    position: 'home_hero',
    sort_order: 1,
    starts_at: null,
    ends_at: null,
    is_active: true,
  },
  {
    id: 2,
    title: 'Chinh phục địa hình cùng MTB Series',
    image_url:
      'https://images.unsplash.com/photo-1571068316344-75bc76f77890?auto=format&fit=crop&w=2200&q=90',
    link_url: '/products?type=Mountain',
    position: 'home_hero',
    sort_order: 2,
    starts_at: null,
    ends_at: null,
    is_active: true,
  },
]

const mockPages = [
  {
    id: 1,
    slug: 'about',
    title: 'Về MBike Cycle Studio',
    content:
      'MBike Cycle Studio là hệ thống cửa hàng xe đạp thể thao chính hãng chuyên cung cấp các dòng xe Road, Mountain, Gravel và City/Hybrid.\n\nChúng tôi cam kết sản phẩm minh bạch nguồn gốc, tư vấn đúng kích cỡ khung theo vóc dáng người lái và đồng hành bảo dưỡng định kỳ 12 tháng miễn phí.',
    is_published: true,
    updated_at: new Date().toISOString(),
  },
  {
    id: 2,
    slug: 'faq',
    title: 'Câu hỏi thường gặp (FAQ)',
    content:
      '1. Làm sao chọn đúng size khung xe đạp?\nBạn có thể hỏi trực tiếp trợ lý AI MBike kèm chiều cao để được tư vấn khung S/M/L/XL phù hợp.\n\n2. MBike có hỗ trợ giao xe lắp sẵn không?\nVới đơn nội thành, xe được căn chỉnh hoàn chỉnh trước khi giao. Đơn tỉnh được đóng thùng bảo vệ 85% kèm hướng dẫn lắp nhanh.',
    is_published: true,
    updated_at: new Date().toISOString(),
  },
  {
    id: 3,
    slug: 'warranty',
    title: 'Chính sách bảo hành',
    content:
      'Khung sườn hợp kim / carbon: bảo hành 24–60 tháng tùy hãng sản xuất.\n\nBộ truyền động, phanh, phuộc: bảo hành 12 tháng đối với lỗi kỹ thuật từ nhà sản xuất.\n\nMiễn phí cân chỉnh phanh, đề và tra dầu định kỳ 12 tháng tại cửa hàng MBike.',
    is_published: true,
    updated_at: new Date().toISOString(),
  },
  {
    id: 4,
    slug: 'return-policy',
    title: 'Chính sách đổi trả',
    content:
      'Điều kiện đổi trả trong vòng 07 ngày kể từ khi nhận hàng:\n- Sản phẩm còn nguyên tem mác, chưa qua sử dụng ngoài trời, không trầy xước khung/bánh.\n- Đầy đủ phụ kiện, hóa đơn và hộp đóng gói ban đầu.',
    is_published: true,
    updated_at: new Date().toISOString(),
  },
]

export const promoHandlers = [
  http.get(/\/banners$/, ({ request }) => {
    const url = new URL(request.url)
    const position = url.searchParams.get('position')
    const data = mockBanners
      .filter((b) => b.is_active && (!position || b.position === position))
      .sort((a, b) => a.sort_order - b.sort_order || b.id - a.id)
    return HttpResponse.json({ data })
  }),

  http.get(/\/pages\/([^/]+)$/, ({ params }) => {
    const slug = String(params[0] || '')
    const page = mockPages.find((p) => p.slug === slug && p.is_published)
    if (!page) {
      return HttpResponse.json({ message: 'Không tìm thấy trang nội dung.' }, { status: 404 })
    }
    return HttpResponse.json({ data: page })
  }),

  http.post(/\/contact$/, async ({ request }) => {
    const body = await request.json()
    if (!body?.name || !body?.email || !body?.message) {
      return HttpResponse.json({ message: 'Vui lòng nhập đầy đủ thông tin.' }, { status: 422 })
    }
    return HttpResponse.json(
      {
        message: 'Đã tiếp nhận thông tin liên hệ. Chúng tôi sẽ phản hồi sớm nhất.',
        data: { id: Date.now(), ...body, status: 'new' },
      },
      { status: 201 },
    )
  }),

  http.get(/\/internal\/banners$/, () =>
    HttpResponse.json({
      data: [...mockBanners].sort((a, b) => a.sort_order - b.sort_order || b.id - a.id),
    }),
  ),

  http.post(/\/internal\/banners$/, async ({ request }) => {
    const body = await request.json()
    const created = {
      id: nextBannerId++,
      title: body.title,
      image_url: body.image_url,
      link_url: body.link_url || null,
      position: body.position || 'home_hero',
      sort_order: Number(body.sort_order) || 0,
      starts_at: body.starts_at || null,
      ends_at: body.ends_at || null,
      is_active: body.is_active ?? true,
    }
    mockBanners.push(created)
    return HttpResponse.json({ data: created }, { status: 201 })
  }),

  http.put(/\/internal\/banners\/(\d+)$/, async ({ params, request }) => {
    const id = Number(params[0])
    const index = mockBanners.findIndex((b) => b.id === id)
    if (index === -1) return HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
    const body = await request.json()
    mockBanners[index] = { ...mockBanners[index], ...body }
    return HttpResponse.json({ data: mockBanners[index] })
  }),

  http.delete(/\/internal\/banners\/(\d+)$/, ({ params }) => {
    const id = Number(params[0])
    const index = mockBanners.findIndex((b) => b.id === id)
    if (index !== -1) mockBanners.splice(index, 1)
    return HttpResponse.json({ message: 'Đã xóa banner.' })
  }),

  http.get(/\/internal\/pages$/, () =>
    HttpResponse.json({
      data: [...mockPages].sort((a, b) => a.slug.localeCompare(b.slug)),
    }),
  ),

  http.post(/\/internal\/pages$/, async ({ request }) => {
    const body = await request.json()
    if (mockPages.some((p) => p.slug === body.slug)) {
      return HttpResponse.json({ message: 'Slug đã tồn tại.' }, { status: 422 })
    }
    const created = {
      id: nextPageId++,
      slug: body.slug,
      title: body.title,
      content: body.content,
      is_published: body.is_published ?? true,
      updated_at: new Date().toISOString(),
    }
    mockPages.push(created)
    return HttpResponse.json({ data: created }, { status: 201 })
  }),

  http.put(/\/internal\/pages\/(\d+)$/, async ({ params, request }) => {
    const id = Number(params[0])
    const index = mockPages.findIndex((p) => p.id === id)
    if (index === -1) return HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
    const body = await request.json()
    mockPages[index] = {
      ...mockPages[index],
      ...body,
      updated_at: new Date().toISOString(),
    }
    return HttpResponse.json({ data: mockPages[index] })
  }),

  http.delete(/\/internal\/pages\/(\d+)$/, ({ params }) => {
    const id = Number(params[0])
    const index = mockPages.findIndex((p) => p.id === id)
    if (index !== -1) mockPages.splice(index, 1)
    return HttpResponse.json({ message: 'Đã xóa trang nội dung.' })
  }),

  http.get(/\/coupons\/available$/, () =>
    HttpResponse.json({
      data: mockCoupons.filter((c) => c.is_active),
    }),
  ),

  http.get(/\/internal\/coupons$/, ({ request }) => {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') || '').trim().toUpperCase()
    const isActive = url.searchParams.get('is_active')
    const filtered = mockCoupons.filter((c) => {
      const matchQ = !q || c.code.includes(q)
      const matchActive =
        isActive === null || isActive === ''
          ? true
          : c.is_active === (isActive === 'true' || isActive === '1')
      return matchQ && matchActive
    })
    return HttpResponse.json({
      data: filtered,
      current_page: 1,
      last_page: 1,
      total: filtered.length,
    })
  }),

  http.post(/\/internal\/coupons$/, async ({ request }) => {
    const body = await request.json()
    const code = String(body.code || '')
      .trim()
      .toUpperCase()
    if (!code || mockCoupons.some((c) => c.code === code)) {
      return HttpResponse.json({ message: 'Mã giảm giá không hợp lệ hoặc đã tồn tại.' }, { status: 422 })
    }
    const created = {
      id: nextCouponId++,
      code,
      type: body.type || 'percent',
      value: Number(body.value) || 0,
      min_order_value: Number(body.min_order_value) || 0,
      max_discount: body.max_discount ? Number(body.max_discount) : null,
      usage_limit: body.usage_limit ? Number(body.usage_limit) : null,
      per_user_limit: Number(body.per_user_limit) || 1,
      used_count: 0,
      starts_at: body.starts_at,
      ends_at: body.ends_at,
      is_active: body.is_active ?? true,
    }
    mockCoupons.unshift(created)
    return HttpResponse.json({ data: created }, { status: 201 })
  }),

  http.put(/\/internal\/coupons\/(\d+)$/, async ({ params, request }) => {
    const id = Number(params[0])
    const index = mockCoupons.findIndex((c) => c.id === id)
    if (index === -1) return HttpResponse.json({ message: 'Không tìm thấy.' }, { status: 404 })
    const body = await request.json()
    mockCoupons[index] = {
      ...mockCoupons[index],
      ...body,
      code: body.code ? String(body.code).trim().toUpperCase() : mockCoupons[index].code,
    }
    return HttpResponse.json({ data: mockCoupons[index] })
  }),

  http.delete(/\/internal\/coupons\/(\d+)$/, ({ params }) => {
    const id = Number(params[0])
    const item = mockCoupons.find((c) => c.id === id)
    if (item) item.is_active = false
    return HttpResponse.json({ message: 'Đã vô hiệu hóa mã giảm giá.' })
  }),
]

