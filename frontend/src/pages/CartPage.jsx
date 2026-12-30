import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { cartService } from '../services/cartService.js'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)

export default function CartPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [couponCode, setCouponCode] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState(null)
  const [couponError, setCouponError] = useState('')
  const [couponLoading, setCouponLoading] = useState(false)

  useEffect(() => {
    let active = true

    cartService
      .getItems()
      .then((cartItems) => {
        if (active) setItems(cartItems)
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || 'Không tải được giỏ hàng.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const refreshAppliedCoupon = async () => {
    if (!appliedCoupon) return

    try {
      const result = await cartService.applyCoupon(appliedCoupon.code)
      setAppliedCoupon({
        code: result.code,
        discount: Number(result.discount_total),
      })
    } catch (requestError) {
      try {
        await cartService.removeCoupon()
      } catch {
        // Keep the item update result visible even if the coupon cleanup request fails.
      }
      setAppliedCoupon(null)
      setCouponCode('')
      setCouponError(
        requestError.response?.data?.errors?.code?.[0] || 'Mã giảm giá không còn áp dụng được.',
      )
    }
  }

  const updateQuantity = async (item, quantity) => {
    setError('')

    try {
      await cartService.updateItem(item, quantity)
      setItems((current) =>
        current.map((cartItem) =>
          cartItem.key === item.key ? { ...cartItem, quantity } : cartItem,
        ),
      )

      await refreshAppliedCoupon()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không cập nhật được số lượng.')
    }
  }

  const removeItem = async (item) => {
    setError('')

    try {
      await cartService.removeItem(item)
      setItems((current) => current.filter((cartItem) => cartItem.key !== item.key))

      await refreshAppliedCoupon()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không xóa được sản phẩm.')
    }
  }

  const applyCoupon = async (event) => {
    event.preventDefault()
    setCouponError('')
    setCouponLoading(true)

    try {
      const result = await cartService.applyCoupon(couponCode.trim())
      setAppliedCoupon({
        code: result.code,
        discount: Number(result.discount_total),
      })
      setCouponCode(result.code)
    } catch (requestError) {
      const validationError = requestError.response?.data?.errors?.code?.[0]
      setCouponError(
        validationError || requestError.response?.data?.message || requestError.message,
      )
    } finally {
      setCouponLoading(false)
    }
  }

  const removeCoupon = async () => {
    setCouponError('')
    setCouponLoading(true)

    try {
      await cartService.removeCoupon()
      setAppliedCoupon(null)
      setCouponCode('')
    } catch (requestError) {
      setCouponError(requestError.response?.data?.message || requestError.message)
    } finally {
      setCouponLoading(false)
    }
  }

  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  const discount = appliedCoupon?.discount ?? 0
  const total = Math.max(0, subtotal - discount)

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:py-12 lg:px-8">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">Your bag</p>
      <h1 className="mt-2 text-3xl font-semibold">Giỏ hàng của bạn</h1>

      {error && (
        <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <div className="mt-10 rounded-2xl border bg-white p-8 text-center text-muted-foreground">
          Đang tải giỏ hàng...
        </div>
      ) : items.length ? (
        <div className="mt-6 grid min-w-0 gap-5 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
          <section className="min-w-0 divide-y rounded-2xl border bg-white px-4 sm:px-5">
            {items.map((item) => (
              <article key={item.key} className="grid grid-cols-[80px_minmax(0,1fr)] gap-3 py-4 sm:grid-cols-[120px_minmax(0,1fr)_auto] sm:gap-4 sm:py-5">
                <img
                  src={item.product.image}
                  alt={item.product.name}
                  className="aspect-[4/3] w-full rounded-xl bg-white object-contain"
                />
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">
                    {item.product.brand} · size {item.variant.size || '—'}
                  </p>
                  <Link to={`/products/${item.product.slug}`} className="mt-1 block font-semibold">
                    {item.product.name}
                  </Link>
                  <p className="mt-2 text-sm text-muted-foreground">{item.variant.color}</p>
                  <button
                    onClick={() => void removeItem(item)}
                    className="mt-4 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                    Xóa
                  </button>
                </div>
                <div className="col-start-2 flex flex-wrap items-center justify-between gap-2 sm:col-start-auto sm:flex-col sm:items-end">
                  <span className="font-semibold">{money(item.product.price * item.quantity)}</span>
                  <div className="flex h-9 items-center rounded-lg border">
                    <button
                      aria-label="Giảm số lượng"
                      onClick={() => void updateQuantity(item, Math.max(1, item.quantity - 1))}
                      className="px-2"
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <span className="w-7 text-center text-sm">{item.quantity}</span>
                    <button
                      aria-label="Tăng số lượng"
                      onClick={() => void updateQuantity(item, item.quantity + 1)}
                      className="px-2"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>

          <aside className="h-fit min-w-0 rounded-2xl border bg-white p-4 sm:p-6">
            <h2 className="text-lg font-semibold">Tóm tắt đơn hàng</h2>
            <div className="mt-5 flex justify-between text-sm">
              <span className="text-muted-foreground">Tạm tính</span>
              <span>{money(subtotal)}</span>
            </div>
            <div className="mt-3 flex justify-between text-sm">
              <span className="text-muted-foreground">Vận chuyển</span>
              <span className="text-primary">Miễn phí</span>
            </div>
            <form onSubmit={applyCoupon} className="mt-5 border-t pt-5">
              <label htmlFor="cart-coupon" className="text-sm font-medium">
                Mã giảm giá
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  id="cart-coupon"
                  value={couponCode}
                  onChange={(event) => setCouponCode(event.target.value)}
                  placeholder="Nhập mã giảm giá"
                  disabled={couponLoading || Boolean(appliedCoupon)}
                  className="h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm outline-none focus:border-primary"
                />
                {appliedCoupon ? (
                  <button
                    type="button"
                    onClick={() => void removeCoupon()}
                    disabled={couponLoading}
                    className="rounded-lg border px-3 text-sm font-medium hover:bg-muted disabled:opacity-60"
                  >
                    Gỡ
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={couponLoading || !couponCode.trim()}
                    className="rounded-lg bg-secondary px-4 text-sm font-semibold text-primary hover:bg-secondary/80 disabled:opacity-60"
                  >
                    {couponLoading ? 'Đang áp dụng...' : 'Áp dụng'}
                  </button>
                )}
              </div>
              {appliedCoupon && (
                <p className="mt-2 text-xs text-primary">Đã áp dụng mã {appliedCoupon.code}.</p>
              )}
              {couponError && (
                <p role="alert" className="mt-2 text-xs text-destructive">
                  {couponError}
                </p>
              )}
            </form>
            {appliedCoupon && (
              <div className="mt-4 flex justify-between text-sm text-primary">
                <span>Giảm giá ({appliedCoupon.code})</span>
                <span>-{money(discount)}</span>
              </div>
            )}
            <div className="mt-5 flex justify-between border-t pt-5 font-semibold">
              <span>Tổng cộng</span>
              <span>{money(total)}</span>
            </div>
            <Link
              to="/checkout"
              className="mt-6 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-white hover:bg-primary/90 hover:text-white"
              style={{ color: '#fff' }}
            >
              Tiến hành đặt hàng
              <ArrowRight className="size-4" />
            </Link>
            <Link
              to="/products"
              className="mt-4 block text-center text-sm text-muted-foreground hover:text-primary"
            >
              Tiếp tục mua sắm
            </Link>
          </aside>
        </div>
      ) : (
        <div className="mt-10 grid min-h-80 place-items-center rounded-2xl border border-dashed bg-white text-center">
          <div>
            <ShoppingBag className="mx-auto size-10 text-muted-foreground" />
            <h2 className="mt-4 text-lg font-semibold">Giỏ hàng đang trống</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Hãy khám phá bộ sưu tập và tìm người bạn đồng hành.
            </p>
            <Link
              to="/products"
              className="mt-5 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white"
            >
              Khám phá xe đạp
            </Link>
          </div>
        </div>
      )}
    </main>
  )
}
