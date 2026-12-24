import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  CreditCard,
  MapPin,
  PackageCheck,
  Pencil,
  Plus,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react'
import { cartService } from '../services/cartService.js'
import { useAuthStore } from '../store/authStore.js'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)

export default function CheckoutPage() {
  const user = useAuthStore((state) => state.user)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [addresses, setAddresses] = useState([
    {
      id: 'home',
      label: 'Nhà riêng',
      receiver: user?.full_name || '',
      phone: user?.phone || '',
      address: '12 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    },
    {
      id: 'office',
      label: 'Cơ quan',
      receiver: user?.full_name || '',
      phone: user?.phone || '',
      address: '85 Lê Lợi, Phường Bến Thành, Quận 1, TP. Hồ Chí Minh',
    },
  ])
  const [selectedAddressId, setSelectedAddressId] = useState('home')
  const [receiverName, setReceiverName] = useState(user?.full_name || '')
  const [receiverPhone, setReceiverPhone] = useState(user?.phone || '')
  const [paymentMethod, setPaymentMethod] = useState('cod')
  const [discountCode, setDiscountCode] = useState('')
  const [appliedDiscount, setAppliedDiscount] = useState(null)
  const [discountError, setDiscountError] = useState('')
  const [discountLoading, setDiscountLoading] = useState(false)
  const [quote, setQuote] = useState(null)
  const [notice, setNotice] = useState('')
  const [addressDialog, setAddressDialog] = useState(null)

  const addAddress = () => {
    setAddressDialog({
      mode: 'add',
      label: 'Địa chỉ mới',
      receiver: receiverName,
      phone: receiverPhone,
      address: '',
    })
    setNotice('')
  }

  const editAddress = (address) => {
    setAddressDialog({ mode: 'edit', ...address })
    setNotice('')
  }

  const saveAddress = (event) => {
    event.preventDefault()

    const address = {
      id: addressDialog.mode === 'add' ? `address-${Date.now()}` : addressDialog.id,
      label: addressDialog.label.trim(),
      receiver: addressDialog.receiver.trim(),
      phone: addressDialog.phone.trim(),
      address: addressDialog.address.trim(),
    }

    if (addressDialog.mode === 'add') {
      setAddresses((current) => [...current, address])
    } else {
      setAddresses((current) => current.map((item) => (item.id === address.id ? address : item)))
    }

    setSelectedAddressId(address.id)
    setReceiverName(address.receiver)
    setReceiverPhone(address.phone)
    setAddressDialog(null)
  }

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
            if (active && nextQuote) setQuote(nextQuote)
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
      setDiscountCode('')
    } catch (error) {
      setDiscountError(error.response?.data?.message || error.message)
    } finally {
      setDiscountLoading(false)
    }
  }

  const submitOrder = (event) => {
    event.preventDefault()
    setNotice('Đã ghi nhận thông tin đặt hàng thử.')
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

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {addresses.map((address) => {
                const selected = selectedAddressId === address.id

                return (
                  <div
                    key={address.id}
                    className={`relative rounded-xl border transition ${selected ? 'border-primary bg-secondary/40' : 'hover:border-primary/50'}`}
                  >
                    <button
                      type="button"
                      aria-label={`Sửa địa chỉ ${address.label}`}
                      onClick={() => editAddress(address)}
                      className="absolute right-3 top-3 grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-white hover:text-primary"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <label className="flex min-h-32 cursor-pointer items-start gap-3 p-4 pr-14">
                      <input
                        type="radio"
                        name="saved-address"
                        value={address.id}
                        checked={selected}
                        onChange={() => {
                          setSelectedAddressId(address.id)
                          setReceiverName(address.receiver)
                          setReceiverPhone(address.phone)
                        }}
                        className="mt-1 accent-primary"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{address.label}</span>
                        <span className="mt-2 block text-xs leading-5 text-muted-foreground">
                          {address.receiver}
                          {address.phone ? ` · ${address.phone}` : ''}
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                          {address.address}
                        </span>
                      </span>
                    </label>
                  </div>
                )
              })}
            </div>
            <button
              type="button"
              onClick={addAddress}
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary/80"
            >
              <Plus className="size-4" />
              Thêm địa chỉ mới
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
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${paymentMethod === 'cod' ? 'border-primary bg-secondary/40' : 'hover:border-primary/50'}`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value="cod"
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                  className="mt-1 accent-primary"
                />
                <span className="text-sm font-semibold">Thanh toán khi nhận hàng (COD)</span>
              </label>
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${paymentMethod === 'stripe' ? 'border-primary bg-secondary/40' : 'hover:border-primary/50'}`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value="stripe"
                  checked={paymentMethod === 'stripe'}
                  onChange={() => setPaymentMethod('stripe')}
                  className="mt-1 accent-primary"
                />
                <span className="text-sm font-semibold">Thẻ quốc tế (Stripe)</span>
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
                disabled={discountLoading || Boolean(appliedDiscount)}
                aria-label="Mã giảm giá"
                className="h-11 min-w-0 flex-1 rounded-xl border px-3 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
              {appliedDiscount ? (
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

          <button
            type="submit"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            <Check className="size-4" />
            Đặt hàng
          </button>
        </aside>
      </form>

      {addressDialog && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAddressDialog(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="address-dialog-title"
            className="w-full max-w-lg rounded-2xl border bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="address-dialog-title" className="text-xl font-semibold">
                  {addressDialog.mode === 'add' ? 'Thêm địa chỉ mới' : 'Cập nhật địa chỉ'}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">Nhập thông tin nhận hàng</p>
              </div>
              <button
                type="button"
                aria-label="Đóng form địa chỉ"
                onClick={() => setAddressDialog(null)}
                className="grid size-9 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={saveAddress} className="mt-5 space-y-4">
              <label className="grid gap-2 text-sm font-medium">
                Tên địa chỉ
                <input
                  value={addressDialog.label}
                  onChange={(event) =>
                    setAddressDialog((current) => ({ ...current, label: event.target.value }))
                  }
                  required
                  autoFocus
                  className="h-11 rounded-xl border px-3 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                  placeholder="Ví dụ: Nhà riêng, Cơ quan"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium">
                Người nhận
                <input
                  value={addressDialog.receiver}
                  onChange={(event) =>
                    setAddressDialog((current) => ({ ...current, receiver: event.target.value }))
                  }
                  autoComplete="name"
                  required
                  className="h-11 rounded-xl border px-3 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                  placeholder="Họ và tên người nhận"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium">
                Số điện thoại
                <input
                  type="tel"
                  value={addressDialog.phone}
                  onChange={(event) =>
                    setAddressDialog((current) => ({ ...current, phone: event.target.value }))
                  }
                  autoComplete="tel"
                  pattern="[0-9+() .-]{8,20}"
                  required
                  className="h-11 rounded-xl border px-3 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                  placeholder="Nhập số điện thoại"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium">
                Địa chỉ nhận hàng
                <textarea
                  value={addressDialog.address}
                  onChange={(event) =>
                    setAddressDialog((current) => ({ ...current, address: event.target.value }))
                  }
                  autoComplete="street-address"
                  required
                  rows={3}
                  className="resize-y rounded-xl border px-3 py-2.5 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                  placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành"
                />
              </label>
              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setAddressDialog(null)}
                  className="h-11 rounded-xl border px-4 text-sm font-semibold transition hover:bg-muted"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
                >
                  Lưu địa chỉ
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}
