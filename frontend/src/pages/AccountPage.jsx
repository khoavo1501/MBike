import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bell,
  CircleDollarSign,
  Heart,
  MapPin,
  PackageCheck,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { useAuthStore } from '../store/authStore.js'
import { orderService } from '../services/orderService.js'
import { wishlistService } from '../services/wishlistService.js'
import { accountApi, extractApiError } from '../features/account/api/accountApi.js'
import CheckoutAddressDialog from '../features/account/components/CheckoutAddressDialog.jsx'
import OrderChangeRequestDialog from '../features/account/components/OrderChangeRequestDialog.jsx'
import OrderEditDialog from '../features/account/components/OrderEditDialog.jsx'
import ProductCard from '../components/storefront/ProductCard.jsx'
import client from '../api/client.js'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)

const orderStatusLabels = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  packing: 'Đang đóng gói',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  completed: 'Hoàn tất',
  rejected: 'Bị từ chối',
  cancelled: 'Đã hủy',
  returned: 'Đã trả hàng',
}

const orderStatusStyles = {
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  confirmed: 'border-blue-200 bg-blue-50 text-blue-800',
  packing: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  shipping: 'border-violet-200 bg-violet-50 text-violet-800',
  delivered: 'border-teal-200 bg-teal-50 text-teal-800',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  rejected: 'border-red-200 bg-red-50 text-red-800',
  cancelled: 'border-slate-200 bg-slate-100 text-slate-700',
  returned: 'border-rose-200 bg-rose-50 text-rose-800',
}

const orderStatusDotStyles = {
  pending: 'bg-amber-500',
  confirmed: 'bg-blue-500',
  packing: 'bg-indigo-500',
  shipping: 'bg-violet-500',
  delivered: 'bg-teal-500',
  completed: 'bg-emerald-500',
  rejected: 'bg-red-500',
  cancelled: 'bg-slate-500',
  returned: 'bg-rose-500',
}

const orderStatusClass = (status) =>
  orderStatusStyles[status] || 'border-border bg-muted text-foreground'

const paymentMethodLabels = {
  cod: 'COD',
  stripe: 'Stripe',
}

const paymentStatusLabels = {
  unpaid: 'Chưa thanh toán',
  paid: 'Đã thanh toán',
  failed: 'Thanh toán thất bại',
  refunded: 'Đã hoàn tiền',
}

const requestTypeLabels = {
  cancel: 'Hủy đơn',
}

const getRequestTypeLabel = (type, paymentStatus) => {
  if (type === 'return') {
    return paymentStatus === 'paid' ? 'Trả hàng và hoàn tiền' : 'Trả hàng'
  }
  if (type === 'refund') return 'Chỉ hoàn tiền (không trả hàng)'

  return requestTypeLabels[type] || type
}

const requestStatusLabels = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Bị từ chối',
}

const refundStatusLabels = {
  pending: 'Đang chờ xử lý',
  processing: 'Đang xử lý',
  succeeded: 'Đã hoàn tiền',
  failed: 'Hoàn tiền thất bại',
}

const menu = [
  [UserRound, 'Tổng quan', '/account'],
  [UserRound, 'Hồ sơ cá nhân', '/account/profile'],
  [PackageCheck, 'Đơn hàng', '/account/orders'],
  [CircleDollarSign, 'Hoàn tiền', '/account/refunds'],
  [MapPin, 'Địa chỉ', '/account/addresses'],
  [Heart, 'Yêu thích', '/account/wishlist'],
  [Bell, 'Thông báo', '/account/notifications'],
  [ShieldCheck, 'Bảo mật', '/account/security'],
]

export default function AccountPage() {
  const user = useAuthStore((state) => state.user)
  const location = useLocation()
  const { id: orderId } = useParams()
  const [orders, setOrders] = useState([])
  const [ordersMeta, setOrdersMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [ordersError, setOrdersError] = useState('')
  const [orderPage, setOrderPage] = useState(1)
  const [orderDetail, setOrderDetail] = useState(null)
  const [orderTimeline, setOrderTimeline] = useState([])
  const [orderDetailLoading, setOrderDetailLoading] = useState(false)
  const [orderDetailError, setOrderDetailError] = useState('')
  const [editingOrder, setEditingOrder] = useState(false)
  const [orderAddresses, setOrderAddresses] = useState([])
  const [orderActionLoading, setOrderActionLoading] = useState(false)
  const [orderActionError, setOrderActionError] = useState('')
  const [requestDialogOpen, setRequestDialogOpen] = useState(false)
  const [requestSubmitting, setRequestSubmitting] = useState(false)
  const [requestError, setRequestError] = useState('')
  const [requestNotice, setRequestNotice] = useState('')
  const [addressDialogOpen, setAddressDialogOpen] = useState(false)
  const [addressSaving, setAddressSaving] = useState(false)
  const [addressSaveError, setAddressSaveError] = useState('')
  const [paymentAction, setPaymentAction] = useState(false)
  const [wishlist, setWishlist] = useState([])
  const [wishlistLoading, setWishlistLoading] = useState(true)
  const [wishlistError, setWishlistError] = useState('')
  const title = location.pathname.split('/').filter(Boolean).at(-1)
  const isWishlist = title === 'wishlist'
  const isOrders = title === 'orders'
  const isOrderDetail = Boolean(orderId)
  const isAccountOverview = title === 'account'
  const isAddresses = title === 'addresses'

  useEffect(() => {
    if (!isOrders && !isAccountOverview) return
    let active = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrdersLoading(true)
    setOrdersError('')

    orderService
      .list({ page: orderPage, perPage: 10 })
      .then(({ items, meta }) => {
        if (!active) return
        setOrders(items)
        setOrdersMeta(meta)
      })
      .catch((error) => {
        if (!active) return
        setOrdersError(
          error.response?.data?.message || 'Không tải được lịch sử đơn hàng. Vui lòng thử lại.',
        )
      })
      .finally(() => {
        if (active) setOrdersLoading(false)
      })

    return () => {
      active = false
    }
  }, [isOrders, isAccountOverview, orderPage])

  useEffect(() => {
    if (!orderId) return
    let active = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrderDetailLoading(true)
    setOrderDetailError('')

    Promise.all([
      orderService.get(orderId),
      orderService.timeline(orderId),
      client.get(`/orders/${orderId}/payment`).catch(() => null),
    ])
      .then(([order, timeline, paymentResponse]) => {
        if (!active) return
        setOrderDetail({ ...order, paid_at: paymentResponse?.data?.paid_at ?? null })
        setOrderTimeline(Array.isArray(timeline) ? timeline : [])
      })
      .catch((error) => {
        if (!active) return
        setOrderDetailError(error.response?.data?.message || 'Không tải được chi tiết đơn hàng.')
      })
      .finally(() => {
        if (active) setOrderDetailLoading(false)
      })

    return () => {
      active = false
    }
  }, [orderId])

  const saveOrderChanges = async (payload) => {
    setOrderActionLoading(true)
    setOrderActionError('')
    try {
      const updated = await orderService.update(orderId, payload)
      setOrderDetail(updated)
      setEditingOrder(false)
    } catch (error) {
      if (error.response?.status === 409) {
        setOrderActionError('Đơn đã được xác nhận. Đang tải lại trạng thái đơn hàng...')
        window.setTimeout(() => window.location.reload(), 900)
      } else {
        setOrderActionError(
          error.response?.data?.message || 'Không cập nhật được đơn hàng. Vui lòng thử lại.',
        )
      }
    } finally {
      setOrderActionLoading(false)
    }
  }

  const startEditingOrder = async () => {
    setOrderActionLoading(true)
    setOrderActionError('')
    try {
      const response = await accountApi.listAddresses()
      const addresses = response?.data ?? []
      setOrderAddresses(addresses)
      setEditingOrder(true)
    } catch (error) {
      setOrderActionError(error.response?.data?.message || 'Không tải được sổ địa chỉ.')
    } finally {
      setOrderActionLoading(false)
    }
  }

  const saveNewAddress = async (form) => {
    setAddressSaving(true)
    setAddressSaveError('')
    try {
      await accountApi.createAddress(form)
      const response = await accountApi.listAddresses()
      setOrderAddresses(response?.data ?? [])
      setAddressDialogOpen(false)
      setEditingOrder(true)
    } catch (error) {
      setAddressSaveError(
        error.response?.data?.message || 'Không lưu được địa chỉ mới. Vui lòng thử lại.',
      )
    } finally {
      setAddressSaving(false)
    }
  }

  const cancelOrder = async () => {
    if (!window.confirm('Bạn có chắc muốn hủy đơn hàng này?')) return
    setOrderActionLoading(true)
    setOrderActionError('')
    try {
      const cancelled = await orderService.cancel(orderId)
      setOrderDetail(cancelled)
      setOrderTimeline(await orderService.timeline(orderId))
      setEditingOrder(false)
    } catch (error) {
      setOrderActionError(
        error.response?.data?.message || 'Không hủy được đơn hàng. Vui lòng thử lại.',
      )
    } finally {
      setOrderActionLoading(false)
    }
  }

  const submitOrderRequest = async (payload) => {
    setRequestSubmitting(true)
    setRequestError('')
    setRequestNotice('')

    try {
      const createdRequest = await orderService.requestChange(orderId, payload)
      setOrderDetail((current) => ({
        ...current,
        requests: [createdRequest, ...(current?.requests || [])],
      }))
      setRequestDialogOpen(false)
      setRequestNotice('Yêu cầu đã được gửi. Cửa hàng sẽ xem xét và cập nhật kết quả tại đây.')
    } catch (error) {
      setRequestError(extractApiError(error, 'Không gửi được yêu cầu. Vui lòng thử lại.'))
    } finally {
      setRequestSubmitting(false)
    }
  }

  const payOrder = async () => {
    setPaymentAction(true)
    setOrderActionError('')
    try {
      const { data } = await client.post('/payments/stripe/intent', { order_id: orderId })
      window.location.assign(data.url)
    } catch (error) {
      setOrderActionError(error.response?.data?.message || 'Không thể mở thanh toán Stripe.')
    } finally {
      setPaymentAction(false)
    }
  }

  const downloadInvoice = async () => {
    setPaymentAction(true)
    setOrderActionError('')
    try {
      const response = await client.get(`/orders/${orderId}/invoice`, { responseType: 'blob' })
      const url = URL.createObjectURL(response.data)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${orderDetail.order_code}.pdf`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      setOrderActionError(error.response?.data?.message || 'Không thể tải hóa đơn.')
    } finally {
      setPaymentAction(false)
    }
  }

  useEffect(() => {
    if (!isWishlist) return
    let active = true
    wishlistService
      .getProducts()
      .then((items) => {
        if (!active) return
        setWishlistError('')
        setWishlist(items)
      })
      .catch((error) => {
        if (active) {
          setWishlistError(error.response?.data?.message || 'Không tải được danh sách yêu thích.')
        }
      })
      .finally(() => {
        if (active) setWishlistLoading(false)
      })

    return () => {
      active = false
    }
  }, [isWishlist])

  const heading = isWishlist
    ? 'Xe yêu thích'
    : isOrderDetail
      ? 'Chi tiết đơn hàng'
      : isOrders
        ? 'Lịch sử đơn hàng'
        : isAddresses
          ? 'Sổ địa chỉ'
          : 'Tài khoản của tôi'

  const orderRequestTypes = orderDetail
    ? [
        ...(['confirmed', 'packing', 'shipping'].includes(orderDetail.status)
          ? [{ value: 'cancel', label: 'Hủy đơn' }]
          : []),
        ...(['delivered', 'completed'].includes(orderDetail.status)
          ? [
              {
                value: 'return',
                label: getRequestTypeLabel('return', orderDetail.payment_status),
              },
            ]
          : []),
      ]
    : []
  const requestButtonLabel =
    orderRequestTypes[0]?.value === 'return' ? 'Yêu cầu trả hàng' : 'Yêu cầu hủy đơn'
  const hasPendingOrderRequest = (orderDetail?.requests || []).some(
    (request) => request.status === 'pending',
  )

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 lg:px-8">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        Quay lại trang chủ
      </Link>
      <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">My MBike</p>
      <h1 className="mt-2 text-3xl font-semibold">Xin chào, {user?.full_name || 'bạn'}!</h1>

      <div className="mt-8 grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav className="h-fit rounded-2xl border bg-white p-3">
          {menu.map(([Icon, label, to]) => (
            <Link
              key={to}
              to={to}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm ${
                location.pathname === to || (to === '/account/orders' && isOrderDetail)
                  ? 'bg-secondary font-semibold text-primary'
                  : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          ))}
        </nav>

        <section className="min-w-0 rounded-2xl border bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold">{heading}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {user?.email || 'customer@example.com'}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">
              Customer
            </span>
          </div>
          {isWishlist ? (
            wishlistLoading ? (
              <p className="mt-6 text-sm text-muted-foreground">Đang tải danh sách yêu thích...</p>
            ) : wishlistError ? (
              <p role="alert" className="mt-6 text-sm text-destructive">
                {wishlistError}
              </p>
            ) : wishlist.length ? (
              <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {wishlist.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-dashed p-10 text-center">
                <Heart className="mx-auto size-9 text-muted-foreground" />
                <p className="mt-3 font-semibold">Chưa có xe yêu thích</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Lưu mẫu xe bạn quan tâm để xem lại tại đây.
                </p>
                <Link
                  to="/products"
                  className="mt-3 inline-block text-sm font-medium text-primary underline"
                >
                  Khám phá sản phẩm
                </Link>
              </div>
            )
          ) : isAddresses ? (
            <div className="mt-6 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              Chưa có địa chỉ giao hàng.
            </div>
          ) : isOrderDetail ? (
            orderDetailLoading ? (
              <p className="mt-6 text-sm text-muted-foreground">Đang tải chi tiết đơn hàng...</p>
            ) : orderDetailError ? (
              <p
                role="alert"
                className="mt-6 rounded-xl border border-destructive/30 bg-white p-4 text-sm text-destructive"
              >
                {orderDetailError}
              </p>
            ) : orderDetail ? (
              <div className="mt-6 space-y-5">
                <Link
                  to="/account/orders"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  ← Quay lại danh sách đơn hàng
                </Link>
                <section className="rounded-xl border p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold">Đơn {orderDetail.order_code}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {orderDetail.created_at
                          ? new Date(orderDetail.created_at).toLocaleString('vi-VN')
                          : '—'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${orderStatusClass(orderDetail.status)}`}
                    >
                      {orderStatusLabels[orderDetail.status] || orderDetail.status}
                    </span>
                  </div>
                  <div className="mt-5 grid gap-2 border-t pt-4 text-sm sm:grid-cols-2">
                    <p>
                      <span className="text-muted-foreground">Người nhận: </span>
                      {orderDetail.receiver_name}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Điện thoại: </span>
                      {orderDetail.receiver_phone}
                    </p>
                    <p className="sm:col-span-2">
                      <span className="text-muted-foreground">Địa chỉ: </span>
                      {orderDetail.shipping_address}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Phương thức: </span>
                      {paymentMethodLabels[orderDetail.payment_method] || '—'}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Trạng thái thanh toán: </span>
                      {paymentStatusLabels[orderDetail.payment_status] || 'Chưa thanh toán'}
                    </p>
                    {orderDetail.paid_at && (
                      <p>
                        <span className="text-muted-foreground">Thời điểm trả: </span>
                        {new Date(orderDetail.paid_at).toLocaleString('vi-VN')}
                      </p>
                    )}
                  </div>
                  {orderDetail.payment_method === 'stripe' &&
                    orderDetail.status === 'pending' &&
                    orderDetail.payment_status !== 'paid' && (
                      <button
                        type="button"
                        onClick={() => void payOrder()}
                        disabled={paymentAction}
                        className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                      >
                        {paymentAction ? 'Đang mở Stripe...' : 'Thanh toán lại'}
                      </button>
                    )}
                  {orderDetail.payment_status === 'paid' && (
                    <button
                      type="button"
                      onClick={() => void downloadInvoice()}
                      disabled={paymentAction}
                      className="mt-4 rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50"
                    >
                      {paymentAction ? 'Đang tạo hóa đơn...' : 'Tải hóa đơn'}
                    </button>
                  )}
                  {orderDetail.status === 'pending' && !editingOrder && (
                    <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
                      <button
                        type="button"
                        disabled={orderActionLoading}
                        onClick={() => void startEditingOrder()}
                        className="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
                      >
                        Sửa thông tin
                      </button>
                      <button
                        type="button"
                        disabled={orderActionLoading}
                        onClick={() => void cancelOrder()}
                        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 disabled:opacity-50"
                      >
                        {orderActionLoading ? 'Đang hủy...' : 'Hủy đơn'}
                      </button>
                    </div>
                  )}
                  {orderActionError && !editingOrder && (
                    <p role="alert" className="mt-3 text-sm text-destructive">
                      {orderActionError}
                    </p>
                  )}
                  {requestNotice && (
                    <p role="status" className="mt-3 text-sm text-emerald-700">
                      {requestNotice}
                    </p>
                  )}
                  {orderRequestTypes.length > 0 && !hasPendingOrderRequest && (
                    <div className="mt-4 border-t pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          setRequestError('')
                          setRequestDialogOpen(true)
                        }}
                        className="rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-muted"
                      >
                        {requestButtonLabel}
                      </button>
                    </div>
                  )}
                </section>

                {(orderDetail.requests || []).length > 0 && (
                  <section className="rounded-xl border p-5">
                    <h3 className="font-semibold">Yêu cầu đã gửi</h3>
                    <div className="mt-3 space-y-3">
                      {orderDetail.requests.map((request) => (
                        <article key={request.id} className="rounded-lg bg-muted/40 p-4 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold">
                              {getRequestTypeLabel(request.type, orderDetail.payment_status)}
                            </p>
                            <span className="rounded-full bg-white px-3 py-1 text-xs font-medium">
                              {requestStatusLabels[request.status] || request.status}
                            </span>
                          </div>
                          <p className="mt-2 text-muted-foreground">Lý do: {request.reason}</p>
                          {request.decision_note && (
                            <p className="mt-2">
                              <span className="font-medium">Ghi chú của Manager: </span>
                              {request.decision_note}
                            </p>
                          )}
                          {request.refund && (
                            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                              <p>
                                <span className="font-medium">Hoàn tiền: </span>
                                {refundStatusLabels[request.refund.status] || request.refund.status}
                              </p>
                              <p>{money(Number(request.refund.amount || 0))}</p>
                              {request.refund.processed_at && (
                                <p className="text-muted-foreground">
                                  {new Date(request.refund.processed_at).toLocaleString('vi-VN')}
                                </p>
                              )}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                <section className="rounded-xl border p-5">
                  <h3 className="font-semibold">Sản phẩm trong đơn</h3>
                  <div className="mt-3 divide-y">
                    {(orderDetail.order_items || []).map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap justify-between gap-3 py-3 text-sm"
                      >
                        <div>
                          <p className="font-medium">{item.product_name}</p>
                          <p className="mt-1 text-muted-foreground">
                            {item.variant_label} · {item.sku} · SL {item.quantity}
                          </p>
                        </div>
                        <span className="font-medium">{money(Number(item.line_total || 0))}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 grid gap-2 border-t pt-4 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Tiền hàng</span>
                      <span>{money(Number(orderDetail.subtotal || 0))}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Phí vận chuyển</span>
                      <span>{money(Number(orderDetail.shipping_fee || 0))}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Giảm giá</span>
                      <span>-{money(Number(orderDetail.discount_total || 0))}</span>
                    </div>
                    <div className="flex justify-between border-t pt-3 font-semibold">
                      <span>Tổng đơn</span>
                      <span>{money(Number(orderDetail.grand_total || 0))}</span>
                    </div>
                  </div>
                </section>

                <section className="rounded-xl border p-5">
                  <h3 className="font-semibold">Tiến trình đơn hàng</h3>
                  {orderTimeline.length ? (
                    <ol className="mt-4 space-y-4">
                      {orderTimeline.map((entry) => (
                        <li key={entry.id} className="flex gap-3 text-sm">
                          <span
                            className={`mt-1.5 size-2 shrink-0 rounded-full ${orderStatusDotStyles[entry.to_status] || 'bg-primary'}`}
                          />
                          <div>
                            <p className="font-medium">
                              {orderStatusLabels[entry.to_status] || entry.to_status}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {entry.created_at
                                ? new Date(entry.created_at).toLocaleString('vi-VN')
                                : ''}
                              {entry.note ? ` · ${entry.note}` : ''}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-3 text-sm text-muted-foreground">
                      Chưa có lịch sử trạng thái.
                    </p>
                  )}
                </section>
              </div>
            ) : null
          ) : isOrders ? (
            ordersLoading ? (
              <p className="mt-6 text-sm text-muted-foreground">Đang tải lịch sử đơn hàng...</p>
            ) : ordersError ? (
              <p
                role="alert"
                className="mt-6 rounded-xl border border-destructive/30 bg-white p-4 text-sm text-destructive"
              >
                {ordersError}
              </p>
            ) : orders.length ? (
              <div className="mt-6 space-y-3">
                {orders.map((order) => (
                  <article key={order.id} className="rounded-xl border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold">Đơn hàng {order.order_code}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {order.created_at
                            ? new Date(order.created_at).toLocaleDateString('vi-VN')
                            : '—'}
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Thanh toán:{' '}
                          <span className="font-medium text-foreground">
                            {paymentMethodLabels[order.payment_method] || '—'}
                          </span>
                          <span className="mx-2">·</span>
                          <span
                            className={
                              order.payment_status === 'paid'
                                ? 'font-medium text-emerald-700'
                                : order.payment_status === 'failed'
                                  ? 'font-medium text-destructive'
                                  : 'font-medium text-amber-700'
                            }
                          >
                            {paymentStatusLabels[order.payment_status] || 'Chưa thanh toán'}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${orderStatusClass(order.status)}`}
                      >
                        {orderStatusLabels[order.status] || order.status}
                      </span>
                    </div>
                    <div className="mt-4 flex justify-between border-t pt-3 text-sm">
                      <span className="text-muted-foreground">Tổng đơn</span>
                      <span className="font-semibold">{money(Number(order.grand_total || 0))}</span>
                    </div>
                    <Link
                      to={`/account/orders/${order.id}`}
                      className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
                    >
                      Xem chi tiết
                    </Link>
                  </article>
                ))}
                {ordersMeta.last_page > 1 && (
                  <div className="flex items-center justify-between border-t pt-4 text-sm">
                    <button
                      type="button"
                      disabled={orderPage <= 1 || ordersLoading}
                      onClick={() => setOrderPage((page) => Math.max(1, page - 1))}
                      className="rounded-lg border px-3 py-2 disabled:opacity-50"
                    >
                      Trang trước
                    </button>
                    <span className="text-muted-foreground">
                      Trang {ordersMeta.current_page} / {ordersMeta.last_page}
                    </span>
                    <button
                      type="button"
                      disabled={orderPage >= ordersMeta.last_page || ordersLoading}
                      onClick={() =>
                        setOrderPage((page) => Math.min(ordersMeta.last_page, page + 1))
                      }
                      className="rounded-lg border px-3 py-2 disabled:opacity-50"
                    >
                      Trang sau
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-dashed p-10 text-center">
                <PackageCheck className="mx-auto size-9 text-muted-foreground" />
                <p className="mt-3 font-semibold">Bạn chưa có đơn hàng nào</p>
                <Link to="/products" className="mt-2 inline-block text-sm text-primary underline">
                  Bắt đầu mua sắm
                </Link>
              </div>
            )
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Link to="/account/orders" className="rounded-xl border p-5 hover:border-primary">
                <PackageCheck className="size-5 text-primary" />
                <p className="mt-3 font-semibold">Đơn hàng của tôi</p>
                <p className="mt-1 text-sm text-muted-foreground">{ordersMeta.total} đơn hàng</p>
              </Link>
              <Link to="/account/wishlist" className="rounded-xl border p-5 hover:border-primary">
                <Heart className="size-5 text-primary" />
                <p className="mt-3 font-semibold">Xe yêu thích</p>
                <p className="mt-1 text-sm text-muted-foreground">Danh sách đã lưu</p>
              </Link>
            </div>
          )}
        </section>
      </div>
      <OrderEditDialog
        open={editingOrder}
        order={orderDetail}
        addresses={orderAddresses}
        saving={orderActionLoading}
        error={orderActionError}
        onOpenChange={setEditingOrder}
        onSave={saveOrderChanges}
        onAddAddress={() => {
          setOrderActionError('')
          setEditingOrder(false)
          setAddressSaveError('')
          setAddressDialogOpen(true)
        }}
      />
      <CheckoutAddressDialog
        open={addressDialogOpen}
        address={null}
        isFirstAddress={orderAddresses.length === 0}
        saving={addressSaving}
        error={addressSaveError}
        onOpenChange={(open) => {
          if (!open && !addressSaving) setAddressDialogOpen(false)
        }}
        onSave={saveNewAddress}
      />
      {orderDetail && requestDialogOpen && (
        <OrderChangeRequestDialog
          open
          order={orderDetail}
          requestTypes={orderRequestTypes}
          submitting={requestSubmitting}
          error={requestError}
          onOpenChange={setRequestDialogOpen}
          onSubmit={submitOrderRequest}
        />
      )}
    </main>
  )
}
