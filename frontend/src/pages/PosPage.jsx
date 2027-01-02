import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Bike, LoaderCircle, Minus, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react'
import PosStripeCheckout from '../features/pos/components/PosStripeCheckout.jsx'
import { posStripeService } from '../features/pos/posStripeService.js'
import { useAuthStore } from '../store/authStore.js'

const money = (amount) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount)

export default function PosPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [products, setProducts] = useState([])
  const [cart, setCart] = useState([])
  const [paymentMethod, setPaymentMethod] = useState('stripe')
  const [couponDraft, setCouponDraft] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [discountTotal, setDiscountTotal] = useState(0)
  const [couponMessage, setCouponMessage] = useState('')
  const [applyingCoupon, setApplyingCoupon] = useState(false)
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [checkingOut, setCheckingOut] = useState(false)
  const [error, setError] = useState('')
  const orderId = searchParams.get('order_id')
  const resumePayment = ['success', 'cash'].includes(searchParams.get('payment'))

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      setLoadingProducts(true)
      setError('')

      try {
        const items = await posStripeService.searchProducts(query.trim())
        if (active) setProducts(items)
      } catch (requestError) {
        if (active) {
          setError(requestError.response?.data?.message || 'Không thể tải sản phẩm và tồn kho.')
        }
      } finally {
        if (active) setLoadingProducts(false)
      }
    }, 220)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query])

  const total = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart],
  )
  const grandTotal = Math.max(0, total - discountTotal)

  const clearAppliedCoupon = () => {
    setAppliedCoupon('')
    setDiscountTotal(0)
    setCouponMessage('')
  }

  const addToCart = (product) => {
    setError('')
    clearAppliedCoupon()
    setCart((current) => {
      const existing = current.find((item) => item.variant_id === product.variant_id)
      if (existing && existing.quantity >= product.available) return current

      if (existing) {
        return current.map((item) =>
          item.variant_id === product.variant_id ? { ...item, quantity: item.quantity + 1 } : item,
        )
      }

      return [...current, { ...product, quantity: 1 }]
    })
  }

  const changeQuantity = (variantId, delta) => {
    clearAppliedCoupon()
    setCart((current) =>
      current
        .map((item) => {
          if (item.variant_id !== variantId) return item
          return { ...item, quantity: Math.min(item.available, Math.max(0, item.quantity + delta)) }
        })
        .filter((item) => item.quantity > 0),
    )
  }

  const applyCoupon = async () => {
    if (cart.length === 0 || applyingCoupon) return

    const code = couponDraft.trim()
    if (!code) {
      clearAppliedCoupon()
      setCouponMessage('Nhập mã giảm giá trước khi áp dụng.')
      return
    }

    setApplyingCoupon(true)
    setCouponMessage('')

    try {
      const quote = await posStripeService.quote(
        cart.map(({ variant_id, quantity }) => ({ variant_id, quantity })),
        code,
      )
      setAppliedCoupon(quote.coupon_code)
      setDiscountTotal(quote.discount_total)
      setCouponMessage(`Đã áp dụng mã ${quote.coupon_code}.`)
    } catch (requestError) {
      setAppliedCoupon('')
      setDiscountTotal(0)
      setCouponMessage(
        requestError.response?.data?.errors?.coupon_code?.[0]
          || requestError.response?.data?.message
          || 'Không thể áp dụng mã giảm giá.',
      )
    } finally {
      setApplyingCoupon(false)
    }
  }

  const checkout = async () => {
    if (cart.length === 0 || checkingOut) return

    setCheckingOut(true)
    setError('')

    try {
      const order = await posStripeService.createOrder(
        cart.map(({ variant_id, quantity }) => ({ variant_id, quantity })),
        paymentMethod,
        appliedCoupon,
      )

      setCart([])
      clearAppliedCoupon()

      if (paymentMethod === 'cash') {
        setSearchParams({ order_id: String(order.id), payment: 'cash' })
        return
      }

      setSearchParams({ order_id: String(order.id) })
    } catch (requestError) {
      setError(
        requestError.response?.data?.errors?.items?.[0]
          || requestError.response?.data?.errors?.coupon_code?.[0]
          || requestError.response?.data?.message
          || 'Không thể hoàn tất thanh toán POS.',
      )
    } finally {
      setCheckingOut(false)
    }
  }

  if (orderId) {
    return (
      <main className="grid min-h-screen place-items-center bg-muted/50 p-4">
        <section className="w-full max-w-md space-y-4 rounded-2xl border bg-white p-5">
          <Link to="/pos" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <ArrowLeft className="size-4" />
            Quay lại POS
          </Link>
          <h1 className="text-lg font-semibold">Thanh toán đơn POS #{orderId}</h1>
          <PosStripeCheckout orderId={orderId} resume={resumePayment} />
        </section>
      </main>
    )
  }

  const role = useAuthStore.getState().role
  const dashboardPath = role === 'manager' ? '/manager/dashboard' : '/staff/dashboard'

  return (
    <div className="min-h-screen bg-muted/50">
      <header className="flex items-center justify-between border-b bg-white px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary text-white">
            <Bike />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-primary">MBike Retail</p>
            <h1 className="font-semibold">Điểm bán hàng POS</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/pos/history" className="rounded-xl border px-3 py-2 text-sm font-medium transition hover:border-primary hover:text-primary">Lịch sử bill</Link>
          <Link
            to={dashboardPath}
            className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:border-primary hover:text-primary"
          >
            <ArrowLeft className="size-4" />
            <span className="hidden sm:inline">Về dashboard</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1500px] gap-5 p-4 lg:grid-cols-[1fr_390px] lg:p-7">
        <section className="rounded-2xl border bg-white p-4">
          <label className="flex items-center gap-3 rounded-xl border px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm tên xe, thương hiệu hoặc SKU..."
              className="h-12 w-full outline-none"
            />
          </label>

          {loadingProducts ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Đang tải sản phẩm…
            </div>
          ) : null}

          {!loadingProducts && products.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Không có biến thể còn hàng phù hợp.
            </p>
          ) : null}

          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((product) => (
              <button
                key={product.variant_id}
                onClick={() => addToCart(product)}
                className="flex gap-3 rounded-xl border p-3 text-left transition hover:border-primary hover:bg-secondary/20"
              >
                {product.image ? (
                  <img src={product.image} alt="" className="size-20 rounded-lg object-cover" />
                ) : (
                  <span className="grid size-20 shrink-0 place-items-center rounded-lg bg-muted">
                    <Bike className="size-7 text-muted-foreground" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs text-muted-foreground">
                    {product.brand || 'MBike'} · {product.variant_label}
                  </span>
                  <span className="mt-1 block line-clamp-2 text-sm font-semibold">{product.name}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {product.sku} · còn {product.available}
                  </span>
                  <span className="mt-2 block text-sm font-bold text-primary">
                    {money(product.price)}
                  </span>
                </span>
                <Plus className="mt-1 size-4 shrink-0 text-primary" />
              </button>
            ))}
          </div>
        </section>

        <aside className="h-fit rounded-2xl border bg-white">
          <div className="flex items-center justify-between border-b p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <ShoppingCart className="size-4" />
              Giỏ hàng
            </h2>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs">
              {cart.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm
            </span>
          </div>

          <div className="max-h-[45vh] min-h-40 space-y-4 overflow-y-auto p-5">
            {cart.map((item) => (
              <div key={item.variant_id} className="flex gap-3">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium">{item.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{item.variant_label} · {item.sku}</p>
                  <p className="mt-1 text-sm font-semibold text-primary">
                    {money(item.price * item.quantity)}
                  </p>
                  <div className="mt-2 flex h-7 w-fit items-center rounded-md border">
                    <button
                      aria-label={`Giảm số lượng ${item.name}`}
                      onClick={() => changeQuantity(item.variant_id, -1)}
                      className="px-2"
                    >
                      <Minus className="size-3" />
                    </button>
                    <span className="w-6 text-center text-xs">{item.quantity}</span>
                    <button
                      aria-label={`Tăng số lượng ${item.name}`}
                      onClick={() => changeQuantity(item.variant_id, 1)}
                      className="px-2"
                      disabled={item.quantity >= item.available}
                    >
                      <Plus className="size-3" />
                    </button>
                  </div>
                </div>
                <button
                  aria-label={`Xóa ${item.name}`}
                  onClick={() => changeQuantity(item.variant_id, -item.quantity)}
                >
                  <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-4 border-t p-5">
            <label className="grid gap-2 text-sm font-medium">
              Phương thức thanh toán
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                className="h-10 rounded-lg border bg-white px-3 font-normal"
              >
                <option value="stripe">Thẻ qua Stripe</option>
                <option value="cash">Tiền mặt</option>
              </select>
            </label>

            <div className="grid gap-2">
              <label htmlFor="pos-coupon-code" className="text-sm font-medium">Mã giảm giá</label>
              <div className="flex gap-2">
                <input
                  id="pos-coupon-code"
                  value={couponDraft}
                  onChange={(event) => {
                    setCouponDraft(event.target.value)
                    clearAppliedCoupon()
                  }}
                  placeholder="Nhập mã giảm giá"
                  maxLength={50}
                  className="h-10 min-w-0 flex-1 rounded-lg border px-3 text-sm"
                  disabled={cart.length === 0 || checkingOut}
                />
                <button
                  type="button"
                  onClick={applyCoupon}
                  disabled={cart.length === 0 || applyingCoupon || checkingOut}
                  className="rounded-lg border px-3 text-sm font-semibold hover:border-primary hover:text-primary disabled:opacity-50"
                >
                  {applyingCoupon ? 'Đang kiểm tra…' : 'Áp dụng'}
                </button>
              </div>
              {couponMessage ? (
                <p className={`text-xs ${appliedCoupon ? 'text-emerald-700' : 'text-muted-foreground'}`} role="status">
                  {couponMessage}
                </p>
              ) : null}
            </div>

            <div className="flex justify-between text-sm">
              <span>Tạm tính</span>
              <span>{money(total)}</span>
            </div>
            {discountTotal > 0 ? (
              <div className="flex justify-between text-sm text-emerald-700">
                <span>Giảm giá ({appliedCoupon})</span>
                <span>−{money(discountTotal)}</span>
              </div>
            ) : null}
            <div className="flex justify-between font-semibold">
              <span>Tổng thanh toán</span>
              <span className="text-lg text-primary">{money(grandTotal)}</span>
            </div>
            {error ? (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>
            ) : null}
            <button
              disabled={cart.length === 0 || checkingOut}
              onClick={checkout}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {checkingOut ? <LoaderCircle className="size-4 animate-spin" /> : null}
              {checkingOut
                ? 'Đang xử lý thanh toán…'
                : paymentMethod === 'cash'
                  ? 'Thanh toán tiền mặt'
                  : 'Thanh toán thẻ Stripe'}
            </button>
            <p className="text-center text-xs text-muted-foreground">
              {paymentMethod === 'cash'
                ? 'Tồn kho được trừ ngay khi xác nhận thanh toán tiền mặt.'
                : 'Tồn kho được giữ khi tạo đơn và trừ sau webhook Stripe thành công.'}
            </p>
          </div>
        </aside>
      </main>
    </div>
  )
}
