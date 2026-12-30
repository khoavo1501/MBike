import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  CreditCard,
  ChevronDown,
  MapPin,
  PackageCheck,
  Plus,
  ShoppingBag,
  Truck,
} from 'lucide-react'
import { cartService } from '../services/cartService.js'
import { orderService } from '../services/orderService.js'
import { useAuthStore } from '../store/authStore.js'
import { accountApi, extractApiError } from '../features/account/api/accountApi.js'
import client from '../api/client.js'
import AddressRadioCard from '../features/account/components/AddressRadioCard.jsx'
import CheckoutAddressDialog from '../features/account/components/CheckoutAddressDialog.jsx'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)

export default function CheckoutPage() {
  const token = useAuthStore((state) => state.token)
  const role = useAuthStore((state) => state.role)
  const navigate = useNavigate()
  const location = useLocation()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [addresses, setAddresses] = useState([])
  const [addressesLoading, setAddressesLoading] = useState(true)
  const [addressError, setAddressError] = useState('')
  const [addressSaveError, setAddressSaveError] = useState('')
  const [addressSaving, setAddressSaving] = useState(false)
  const [selectedAddressId, setSelectedAddressId] = useState(null)
  const [showAllAddresses, setShowAllAddresses] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('cod')
  const [discountCode, setDiscountCode] = useState('')
  const [appliedDiscount, setAppliedDiscount] = useState(null)
  const [couponAttached, setCouponAttached] = useState(false)
  const [discountError, setDiscountError] = useState('')
  const [discountLoading, setDiscountLoading] = useState(false)
  const [quote, setQuote] = useState(null)
  const [notice, setNotice] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [addressDialog, setAddressDialog] = useState(null)

  const addAddress = () => {
    if (!token || role !== 'customer') {
      navigate('/login', {
        state: { from: `${location.pathname}${location.search}${location.hash}` },
      })
      return
    }

    setAddressSaveError('')
    setAddressDialog({ mode: 'add', address: null })
    setNotice('')
  }

  const editAddress = (address) => {
    setAddressSaveError('')
    setAddressDialog({ mode: 'edit', address })
    setNotice('')
  }

  const loadAddresses = async () => {
    const response = await accountApi.listAddresses()
    const list = response?.data ?? []
    setAddresses(list)
    setSelectedAddressId((current) => {
      if (list.some((address) => String(address.id) === String(current))) return current
      return list.find((address) => address.is_default)?.id ?? list[0]?.id ?? null
    })
    return list
  }

  const saveAddress = async (form) => {
    if (!addressDialog) return
    setAddressSaving(true)
    setAddressSaveError('')

    try {
      const response =
        addressDialog.mode === 'edit'
          ? await accountApi.updateAddress(addressDialog.address.id, form)
          : await accountApi.createAddress(form)
      const savedAddress = response?.data?.data ?? response?.data ?? response
      const nextAddresses = await loadAddresses()
      setSelectedAddressId(
        nextAddresses.find((address) => String(address.id) === String(savedAddress?.id))?.id ??
          nextAddresses.find((address) => address.is_default)?.id ??
          nextAddresses[0]?.id ??
          null,
      )
      setAddressDialog(null)
    } catch (error) {
      setAddressSaveError(extractApiError(error, 'Không thể lưu địa chỉ giao hàng.'))
    } finally {
      setAddressSaving(false)
    }
  }

  useEffect(() => {
    let active = true

    const fetchAddresses = async () => {
      setAddressesLoading(true)
      setAddressError('')
      if (!token || role !== 'customer') {
        setAddresses([])
        setAddressesLoading(false)
        return
      }

      try {
        const response = await accountApi.listAddresses()
        if (!active) return
        const list = response?.data ?? []
        setAddresses(list)
        setSelectedAddressId(list.find((address) => address.is_default)?.id ?? list[0]?.id ?? null)
        setAddressError('')
      } catch (error) {
        if (active) setAddressError(extractApiError(error, 'Không tải được sổ địa chỉ.'))
      } finally {
        if (active) setAddressesLoading(false)
      }
    }

    void fetchAddresses()
    return () => {
      active = false
    }
  }, [role, token])

  useEffect(() => {
    let active = true

    cartService
      .getItems()
      .then((cartItems) => {
        if (!active) return
        setItems(cartItems)
        return cartService
          .getQuote()
          .then((nextQuote) => {
            if (!active || !nextQuote) return

            setQuote(nextQuote)
            if (nextQuote.coupon) {
              setDiscountCode(nextQuote.coupon.code)
              setCouponAttached(true)
              if (nextQuote.coupon.valid) {
                setAppliedDiscount({
                  code: nextQuote.coupon.code,
                  amount: Number(nextQuote.discount_total ?? nextQuote.coupon.discount_total ?? 0),
                })
              } else {
                setDiscountError(nextQuote.coupon.message)
              }
            }
          })
          .catch(() => {})
      })
      .catch((error) => {
        if (active) {
          setLoadError(error.response?.data?.message || 'Không tải được giỏ hàng.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const subtotal = Number(
    quote?.subtotal ?? items.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
  )
  const shippingFee = Number(quote?.shipping_fee ?? 0)
  const discountTotal = Number(quote?.discount_total ?? appliedDiscount?.amount ?? 0)
  const total = Number(quote?.grand_total ?? Math.max(0, subtotal + shippingFee - discountTotal))

  const applyDiscount = async () => {
    setDiscountError('')
    setNotice('')
    setDiscountLoading(true)

    try {
      const result = await cartService.applyCoupon(discountCode.trim())
      const nextQuote = await cartService.getQuote(result.code)
      if (nextQuote) setQuote(nextQuote)
      setAppliedDiscount({
        code: result.code,
        amount: Number(result.discount_total),
      })
      setCouponAttached(true)
      setDiscountCode(result.code)
    } catch (error) {
      const validationError = error.response?.data?.errors?.code?.[0]
      setDiscountError(validationError || error.response?.data?.message || error.message)
    } finally {
      setDiscountLoading(false)
    }
  }

  const removeDiscount = async () => {
    setDiscountError('')
    setNotice('')
    setDiscountLoading(true)

    try {
      await cartService.removeCoupon()
      const nextQuote = await cartService.getQuote()
      if (nextQuote) setQuote(nextQuote)
      setAppliedDiscount(null)
      setCouponAttached(false)
      setDiscountCode('')
    } catch (error) {
      setDiscountError(error.response?.data?.message || error.message)
    } finally {
      setDiscountLoading(false)
    }
  }

  const submitOrder = async (event) => {
    event.preventDefault()
    setNotice('')
    setSubmitError('')

    if (!token || role !== 'customer') {
      navigate('/login', {
        state: { from: `${location.pathname}${location.search}${location.hash}` },
      })
      return
    }

    if (!selectedAddressId) {
      setSubmitError('Vui lòng chọn địa chỉ giao hàng.')
      return
    }

    setSubmitting(true)
    try {
      const order = await orderService.create({
        address_id: Number(selectedAddressId),
        payment_method: paymentMethod,
        coupon_code: appliedDiscount?.code || quote?.coupon?.code || undefined,
      })
      window.dispatchEvent(new Event('mbike:cart-updated'))

      if (paymentMethod === 'stripe') {
        try {
          const { data } = await client.post('/payments/stripe/intent', { order_id: order.id })
          window.location.assign(data.url)
          return
        } catch {
          navigate(`/account/orders/${order.id}`, { state: { paymentStartFailed: true } })
          return
        }
      }

      navigate('/checkout/success', {
        state: {
          order: {
            order_code: order?.order_code,
            grand_total: order?.grand_total,
            payment_method: order?.payment_method,
          },
        },
      })
    } catch (error) {
      const firstError = Object.values(error.response?.data?.errors ?? {})
        .flat()
        .find(Boolean)
      setSubmitError(
        firstError || error.response?.data?.message || 'Không thể đặt hàng. Vui lòng thử lại.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 lg:px-8">
        <div className="rounded-2xl border bg-white p-8 text-center text-muted-foreground">
          Đang tải thông tin checkout...
        </div>
      </main>
    )
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 lg:px-8">
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-white p-5 text-sm text-destructive"
        >
          {loadError}
        </p>
        <Link
          to="/cart"
          className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-primary"
        >
          <ArrowLeft className="size-4" />
          Quay lại giỏ hàng
        </Link>
      </main>
    )
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-20 text-center">
        <ShoppingBag className="mx-auto size-10 text-muted-foreground" />
        <h1 className="mt-4 text-2xl font-semibold">Giỏ hàng đang trống</h1>
        <Link className="mt-4 inline-block font-medium text-primary underline" to="/products">
          Khám phá sản phẩm
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 lg:px-8">
      <Link
        to="/cart"
        className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        Quay lại giỏ hàng
      </Link>
      <h1 className="mt-7 text-3xl font-semibold">Xác nhận đơn hàng</h1>

      <form onSubmit={submitOrder} className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <section className="rounded-2xl border bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-secondary text-primary">
                <MapPin className="size-5" />
              </span>
              <div>
                <h2 className="font-semibold">Địa chỉ giao hàng</h2>
              </div>
            </div>

            {addressesLoading ? (
              <p className="mt-5 text-sm text-muted-foreground">Đang tải sổ địa chỉ...</p>
            ) : addressError ? (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-destructive/30 bg-white p-4 text-sm text-destructive"
              >
                {addressError}
              </p>
            ) : addresses.length === 0 ? (
              <p className="mt-5 text-sm text-muted-foreground">
                {token && role === 'customer'
                  ? 'Bạn chưa có địa chỉ giao hàng nào.'
                  : 'Đăng nhập để sử dụng sổ địa chỉ giao hàng.'}
              </p>
            ) : (
              <div className="mt-5 divide-y rounded-xl border">
                {(showAllAddresses ? addresses : addresses.slice(0, 3)).map((address) => (
                  <AddressRadioCard
                    key={address.id}
                    address={address}
                    selected={String(selectedAddressId) === String(address.id)}
                    onSelect={(selectedAddress) => setSelectedAddressId(selectedAddress.id)}
                    onEdit={editAddress}
                  />
                ))}
              </div>
            )}

            {addresses.length > 3 && !addressError && !addressesLoading && (
              <button
                type="button"
                onClick={() => setShowAllAddresses((current) => !current)}
                className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary/80"
              >
                {showAllAddresses ? 'Thu gọn' : 'Xem thêm'}
                <ChevronDown
                  className={`size-4 transition-transform ${showAllAddresses ? 'rotate-180' : ''}`}
                />
              </button>
            )}

            <button
              type="button"
              onClick={addAddress}
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary/80"
            >
              <Plus className="size-4" />
              {token && role === 'customer' ? 'Thêm địa chỉ mới' : 'Đăng nhập để thêm địa chỉ'}
            </button>
          </section>

          <section className="rounded-2xl border bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-secondary text-primary">
                <PackageCheck className="size-5" />
              </span>
              <div>
                <h2 className="font-semibold">Sản phẩm</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {items.length} sản phẩm trong giỏ
                </p>
              </div>
            </div>

            <div className="mt-5 divide-y">
              {items.map((item) => (
                <article key={item.key} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  <img
                    src={item.product.image}
                    alt={item.product.name}
                    className="size-20 shrink-0 rounded-xl border bg-muted object-cover sm:size-24"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {item.product.brand}
                    </p>
                    <h3 className="mt-1 line-clamp-2 font-semibold">{item.product.name}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Size {item.variant.size || '—'} · {item.variant.color || 'Màu mặc định'} · SL{' '}
                      {item.quantity}
                    </p>
                  </div>
                  <span className="shrink-0 text-right text-sm font-semibold">
                    {money(item.product.price * item.quantity)}
                  </span>
                </article>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-secondary text-primary">
                <CreditCard className="size-5" />
              </span>
              <div>
                <h2 className="font-semibold">Phương thức thanh toán</h2>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label
                className={`flex min-h-24 cursor-pointer items-start gap-3 rounded-xl border p-4 transition focus-within:ring-2 focus-within:ring-primary/20 ${paymentMethod === 'cod' ? 'border-primary bg-secondary/40' : 'border-border hover:border-primary/50'}`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value="cod"
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <span>
                  <span className="block text-sm font-semibold">Thanh toán khi nhận hàng</span>
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                    Trả tiền khi nhận xe (COD)
                  </span>
                </span>
              </label>
              <label
                className={`flex min-h-24 cursor-pointer items-start gap-3 rounded-xl border p-4 transition focus-within:ring-2 focus-within:ring-primary/20 ${paymentMethod === 'stripe' ? 'border-primary bg-secondary/40' : 'border-border hover:border-primary/50'}`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value="stripe"
                  checked={paymentMethod === 'stripe'}
                  onChange={() => setPaymentMethod('stripe')}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <span>
                  <span className="block text-sm font-semibold">Thanh toán qua Stripe</span>
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                    Thanh toán an toàn bằng thẻ thông qua Stripe
                  </span>
                </span>
              </label>
            </div>
          </section>
        </div>

        <aside className="h-fit space-y-5 rounded-2xl border bg-white p-5 sm:p-6 lg:sticky lg:top-24">
          <div>
            <h2 className="text-lg font-semibold">Mã giảm giá</h2>
            <div className="mt-3 flex gap-2">
              <input
                value={discountCode}
                onChange={(event) => setDiscountCode(event.target.value)}
                placeholder="Nhập mã giảm giá"
                disabled={discountLoading || couponAttached}
                aria-label="Mã giảm giá"
                className="h-11 min-w-0 flex-1 rounded-xl border px-3 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
              {couponAttached ? (
                <button
                  type="button"
                  onClick={() => void removeDiscount()}
                  disabled={discountLoading}
                  className="rounded-xl border px-4 text-sm font-semibold text-primary transition hover:bg-secondary disabled:opacity-60"
                >
                  Gỡ
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void applyDiscount()}
                  disabled={discountLoading || !discountCode.trim()}
                  className="rounded-xl bg-secondary px-4 text-sm font-semibold text-primary transition hover:bg-secondary/80 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {discountLoading ? 'Đang áp dụng...' : 'Áp dụng'}
                </button>
              )}
            </div>
            {appliedDiscount && (
              <p className="mt-2 text-xs text-primary">Đã áp dụng mã {appliedDiscount.code}.</p>
            )}
            {discountError && (
              <p role="alert" className="mt-2 text-xs text-destructive">
                {discountError}
              </p>
            )}
          </div>

          <div className="space-y-3 border-t pt-5 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Tiền hàng</span>
              <span>{money(subtotal)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <Truck className="size-4" />
                Phí vận chuyển
              </span>
              <span className="font-medium text-primary">
                {shippingFee ? money(shippingFee) : 'Miễn phí'}
              </span>
            </div>
            {appliedDiscount && (
              <div className="flex justify-between gap-4 text-primary">
                <span>Giảm giá</span>
                <span>-{money(discountTotal)}</span>
              </div>
            )}
          </div>

          <div className="flex justify-between gap-4 border-t pt-5 text-lg font-bold">
            <span>Tổng cộng</span>
            <span className="text-primary">{money(total)}</span>
          </div>

          {notice && (
            <p
              role="status"
              className="rounded-xl border border-primary/20 bg-secondary/60 p-3 text-sm text-primary"
            >
              {notice}
            </p>
          )}
          {submitError && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 bg-white p-3 text-sm text-destructive"
            >
              {submitError}
            </p>
          )}

          <button
            type="submit"
            disabled={
              submitting || addressesLoading || addresses.length === 0 || !selectedAddressId
            }
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="size-4" />
            {submitting ? 'Đang đặt hàng...' : 'Đặt hàng'}
          </button>
        </aside>
      </form>

      <CheckoutAddressDialog
        open={Boolean(addressDialog)}
        address={addressDialog?.address}
        isFirstAddress={addressDialog?.mode === 'add' && addresses.length === 0}
        saving={addressSaving}
        error={addressSaveError}
        onOpenChange={(open) => {
          if (!open && !addressSaving) setAddressDialog(null)
        }}
        onSave={saveAddress}
      />
    </main>
  )
}
