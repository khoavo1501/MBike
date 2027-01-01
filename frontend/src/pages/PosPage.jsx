import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Bike, Check, Minus, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { posCatalogService } from '../features/pos/posCatalogService.js'
import { posService } from '../features/pos/posService.js'
import { useAuthStore } from '../store/authStore.js'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value || 0)

export default function PosPage() {
  const [query, setQuery] = useState('')
  const [products, setProducts] = useState([])
  const [selectedVariants, setSelectedVariants] = useState({})
  const [cart, setCart] = useState([])
  const [notice, setNotice] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('payment') === 'cancelled' ? 'Thanh toán Stripe chưa hoàn tất. Đơn đang chờ xử lý.' : ''
  })
  const [checkoutError, setCheckoutError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [payment, setPayment] = useState('cash')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const role = useAuthStore((state) => state.role)
  const isMock = import.meta.env.VITE_DATA_SOURCE === 'mock'

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const paymentReturn = params.get('payment')
    const orderId = params.get('order_id')
    if (!paymentReturn || !orderId) return

    if (paymentReturn === 'cancelled') {
      window.history.replaceState({}, '', window.location.pathname)
      return
    }

    posService.getOrder(orderId).then(
      (order) => setNotice(order.payment_status === 'paid'
        ? `Stripe đã xác nhận bill ${order.order_code || order.id}`
        : `Đang chờ Stripe xác nhận bill ${order.order_code || order.id}`),
      () => setNotice(`Đã quay lại từ Stripe cho đơn ${orderId}; hãy kiểm tra lịch sử bill.`),
    )
    window.history.replaceState({}, '', window.location.pathname)
  }, [])

  useEffect(() => {
    const term = query.trim()
    if (term.length < 2) return undefined

    let active = true
    const timer = window.setTimeout(() => {
      posCatalogService.search(term).then(
        (items) => {
          if (!active) return
          setProducts(items)
          setError('')
        },
        (requestError) => {
          if (!active) return
          setProducts([])
          setError(requestError.response?.data?.message || requestError.message || 'Không thể tải sản phẩm và tồn kho.')
        },
      ).finally(() => {
        if (active) setLoading(false)
      })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, reloadKey])

  const total = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart],
  )

  const add = (product, variant) => {
    const cartProduct = {
      id: variant.id,
      variantId: variant.id,
      name: product.name,
      brand: product.brand,
      image: product.image,
      price: variant.price,
      stock: variant.available,
    }
    setCart((current) => current.some((item) => item.product.id === variant.id)
      ? current.map((item) => item.product.id === variant.id
        ? { ...item, quantity: Math.min(item.quantity + 1, variant.available) }
        : item)
      : [...current, { product: cartProduct, quantity: 1 }])
  }

  const change = (variantId, delta) => {
    setCart((current) => current.map((item) => item.product.id === variantId
      ? { ...item, quantity: Math.max(1, Math.min(item.quantity + delta, item.product.stock)) }
      : item))
  }

  const search = (value) => {
    setQuery(value)
    setProducts([])
    setError('')
    setLoading(value.trim().length >= 2)
  }

  const checkout = async () => {
    if (!cart.length || submitting) return
    setSubmitting(true)
    setCheckoutError('')
    const payload = {
      items: cart.map(({ product, quantity }) => ({ variant_id: product.variantId, quantity })),
    }

    try {
      if (payment === 'cash') {
        const order = await posService.createCashSale(payload)
        setCart([])
        setNotice(`Đã thanh toán bill ${order.order_code || order.id}`)
      } else {
        const result = await posService.createStripeSale(payload)
        if (result.checkoutUrl) {
          window.location.assign(result.checkoutUrl)
          return
        }
        setCart([])
        setNotice(`Stripe mock đã hoàn tất bill ${result.order?.order_code || result.order?.id || ''}`)
      }
      window.setTimeout(() => setNotice(''), 5000)
    } catch (requestError) {
      setCheckoutError(requestError.response?.data?.message || requestError.message || 'Không thể hoàn tất giao dịch POS.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-muted/50">
      <header className="flex items-center justify-between border-b bg-white px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary text-white"><Bike /></span>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-primary">MBike Retail</p>
            <h1 className="font-semibold">Điểm bán hàng POS</h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link to={role === 'manager' ? '/manager/dashboard' : '/staff/dashboard'} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition hover:border-primary hover:text-primary">
            <ArrowLeft className="size-4" /><span className="hidden sm:inline">Về dashboard</span>
          </Link>
          <Link to="/pos/history" className="rounded-xl border px-3 py-2 text-sm font-medium transition hover:border-primary hover:text-primary">Lịch sử bill</Link>
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">Ca bán đang mở</span>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1500px] gap-5 p-4 lg:grid-cols-[1fr_390px] lg:p-7">
        <section className="rounded-2xl border bg-white p-4">
          <label className="flex items-center gap-3 rounded-xl border px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(event) => search(event.target.value)}
              placeholder="Tìm tên xe, thương hiệu hoặc SKU..."
              className="h-12 w-full outline-none"
            />
          </label>

          {loading ? <LoadingState message="Đang tìm sản phẩm và tồn kho..." /> : error ? (
            <ErrorState message={error} onRetry={() => { setLoading(true); setReloadKey((key) => key + 1) }} className="mt-5" />
          ) : query.trim().length < 2 ? (
            <EmptyState title="Tìm sản phẩm tại quầy" description="Nhập ít nhất 2 ký tự để tìm trong danh mục và tồn kho hiện tại." className="mt-5" />
          ) : products.length === 0 ? (
            <EmptyState title="Không tìm thấy sản phẩm" description="Thử tên xe, thương hiệu hoặc mã SKU khác." className="mt-5" />
          ) : (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => {
                const selectedId = selectedVariants[product.id]
                const variant = product.variants.find((item) => String(item.id) === String(selectedId))
                  || product.variants[0]
                const hasAvailableStock = product.variants.some((item) => item.available > 0)

                return (
                  <article key={product.id} className="rounded-xl border p-3">
                    <div className="flex gap-3">
                      <img src={product.image} alt={product.name} className="size-20 rounded-lg bg-muted object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs text-muted-foreground">{product.brand || 'MBike'}</p>
                        <h2 className="mt-1 line-clamp-2 text-sm font-semibold">{product.name}</h2>
                        <p className="mt-2 text-sm font-bold text-primary">{money(variant?.price ?? product.price)}</p>
                      </div>
                    </div>
                    <label className="mt-3 grid gap-1 text-xs font-medium text-muted-foreground">
                      Biến thể · tồn khả dụng
                      <select
                        value={variant?.id ?? ''}
                        onChange={(event) => setSelectedVariants((current) => ({ ...current, [product.id]: event.target.value }))}
                        className="h-9 rounded-lg border bg-white px-2 text-foreground"
                        disabled={!product.variants.length}
                      >
                        {product.variants.map((item) => (
                          <option key={item.id} value={item.id}>
                            {[item.size, item.color].filter(Boolean).join(' / ') || item.sku || `Biến thể ${item.id}`} · còn {item.available}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => variant && add(product, variant)}
                      disabled={!variant || !hasAvailableStock || variant.available < 1}
                      className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="size-4" />
                      {variant?.available ? 'Chọn biến thể' : 'Hết hàng'}
                    </button>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        <aside className="h-fit rounded-2xl border bg-white">
          <div className="flex items-center justify-between border-b p-5">
            <h2 className="flex items-center gap-2 font-semibold"><ShoppingCart className="size-4" />Giỏ hàng</h2>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs">{cart.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm</span>
          </div>
          <div className="max-h-[45vh] min-h-40 space-y-4 overflow-y-auto p-5">
            {cart.map(({ product, quantity }) => (
              <div key={product.id} className="flex gap-3">
                <img src={product.image} alt={product.name} className="size-14 rounded-lg bg-muted object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 text-sm font-medium">{product.name}</p>
                  <p className="mt-1 text-sm font-semibold text-primary">{money(product.price * quantity)}</p>
                  <div className="mt-2 flex h-7 w-fit items-center rounded-md border">
                    <button type="button" aria-label="Giảm số lượng" onClick={() => change(product.id, -1)} className="px-2"><Minus className="size-3" /></button>
                    <span className="w-6 text-center text-xs">{quantity}</span>
                    <button type="button" aria-label="Tăng số lượng" onClick={() => change(product.id, 1)} disabled={quantity >= product.stock} className="px-2 disabled:opacity-40"><Plus className="size-3" /></button>
                  </div>
                </div>
                <button type="button" aria-label="Xóa sản phẩm" onClick={() => setCart((current) => current.filter((item) => item.product.id !== product.id))}>
                  <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                </button>
              </div>
            ))}
          </div>
          <div className="space-y-4 border-t p-5">
            <label className="grid gap-2 text-sm font-medium">Phương thức thanh toán
              <select value={payment} onChange={(event) => setPayment(event.target.value)} className="h-10 rounded-lg border bg-white px-3 font-normal">
                <option value="cash">Tiền mặt</option>
                <option value="stripe">{isMock ? 'Stripe (mock)' : 'Stripe'}</option>
              </select>
            </label>
            <div className="flex justify-between border-t pt-4 font-semibold"><span>Tổng thanh toán</span><span className="text-lg text-primary">{money(total)}</span></div>
            {notice && <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><Check className="mr-2 inline size-4" />{notice}</div>}
            {checkoutError && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{checkoutError}</p>}
            <button type="button" disabled={!cart.length || submitting} onClick={checkout} className="h-12 w-full rounded-xl bg-primary font-semibold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40">
              {submitting ? 'Đang xử lý...' : payment === 'stripe' ? 'Tiếp tục thanh toán Stripe' : 'Thanh toán & hoàn tất'}
            </button>
            <p className="text-center text-xs text-muted-foreground">Giá và tồn kho được kiểm tra lại ở máy chủ khi tạo đơn.</p>
          </div>
        </aside>
      </main>
    </div>
  )
}
