import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Minus, Plus, ShieldCheck, ShoppingBag, Star, Truck } from 'lucide-react'
import { catalogService } from '../services/repositories.js'
import { mockRepository } from '../services/mock/repository.js'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'

const money = (n) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(n)
export default function ProductDetailPage() {
  const { slug } = useParams()
  const [product, setProduct] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [reloadKey, setReloadKey] = useState(0),
    [variant, setVariant] = useState(0),
    [qty, setQty] = useState(1),
    [added, setAdded] = useState(false)
  const retry = useCallback(() => setReloadKey((key) => key + 1), [])
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    catalogService
      .getProduct(slug)
      .then((value) => {
        if (active) {
          setProduct(value)
          setVariant(0)
        }
      })
      .catch(() => {
        if (active) {
          setProduct(null)
          setError('Khong the tai thong tin san pham. Vui long thu lai.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [slug, reloadKey])
  if (loading) return <main className="mx-auto max-w-7xl px-4 py-12"><LoadingState message="Dang tai san pham..." /></main>
  if (!product)
    return (
      <main className="mx-auto max-w-7xl px-4 py-12">
        {error ? <ErrorState message={error} onRetry={retry} /> : (
          <EmptyState title="Khong tim thay san pham" description="San pham co the khong con kinh doanh hoac duong dan khong hop le." action={<Link className="text-primary underline" to="/products">Quay lai danh sach xe</Link>} />
        )}
      </main>
    )
  const selected = product.variants[variant]
  const add = () => {
    const cart = mockRepository.getCart(),
      key = `${product.id}-${selected?.id ?? 'default'}`,
      existing = cart.find((item) => item.key === key)
    mockRepository.setCart(
      existing
        ? cart.map((item) => (item.key === key ? { ...item, quantity: item.quantity + qty } : item))
        : [
            ...cart,
            {
              key,
              productId: product.id,
              variantId: selected?.id,
              product,
              variant: selected,
              quantity: qty,
            },
          ],
    )
    setAdded(true)
    setTimeout(() => setAdded(false), 2200)
  }
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
      <Link
        to="/products"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        Quay lại bộ sưu tập
      </Link>
      <div className="mt-7 grid gap-10 lg:grid-cols-2">
        <div className="overflow-hidden rounded-3xl bg-white">
          <img
            src={product.image}
            alt={product.name}
            className="aspect-[4/3] w-full object-cover"
          />
          <div className="grid grid-cols-3 gap-3 p-3">
            {[0, 1, 2].map((i) => (
              <img
                key={i}
                src={product.image}
                alt={`${product.name} góc ${i + 1}`}
                className="aspect-[4/3] w-full rounded-xl object-cover"
              />
            ))}
          </div>
        </div>
        <section className="py-3">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">
            {product.brand} · {product.type}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{product.name}</h1>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span className="flex items-center text-amber-500">
              <Star className="size-4 fill-current" />
              {product.rating}
            </span>
            <span className="text-muted-foreground">({product.reviews} đánh giá)</span>
          </div>
          <p className="mt-6 text-3xl font-bold text-primary">
            {money(selected?.price ?? product.price)}
          </p>
          <p className="mt-5 leading-7 text-muted-foreground">{product.description}</p>
          {product.variants.length > 0 && (
            <div className="mt-7">
              <h2 className="text-sm font-semibold">Kích thước khung</h2>
              <div className="mt-3 flex gap-2">
                {product.variants.map((item, i) => (
                  <button
                    key={item.id}
                    onClick={() => setVariant(i)}
                    className={
                      'min-w-16 rounded-xl border px-4 py-2.5 text-sm font-medium ' +
                      (variant === i
                        ? 'border-primary bg-secondary text-primary'
                        : 'hover:border-primary')
                    }
                  >
                    {item.size}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">Màu sắc: {selected?.color}</p>
            </div>
          )}
          <div className="mt-7 flex items-center gap-4">
            <div className="flex h-12 items-center rounded-xl border">
              <button
                aria-label="Giảm số lượng"
                onClick={() => setQty(Math.max(1, qty - 1))}
                className="px-3"
              >
                <Minus className="size-4" />
              </button>
              <span className="w-8 text-center">{qty}</span>
              <button
                aria-label="Tăng số lượng"
                onClick={() => setQty(Math.min(product.stock || 99, qty + 1))}
                className="px-3"
              >
                <Plus className="size-4" />
              </button>
            </div>
            <button
              onClick={add}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 font-semibold text-white hover:bg-primary/90"
            >
              <ShoppingBag className="size-4" />
              {added ? 'Đã thêm vào giỏ' : 'Thêm vào giỏ hàng'}
            </button>
          </div>
          <div className="mt-7 grid gap-3 border-t pt-6 text-sm text-muted-foreground sm:grid-cols-2">
            <span className="flex items-center gap-2">
              <Truck className="size-4 text-primary" />
              Giao hàng toàn quốc
            </span>
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" />
              Bảo hành chính hãng
            </span>
            <span className="flex items-center gap-2">
              <Check className="size-4 text-primary" />
              Kiểm tra xe trước khi giao
            </span>
          </div>
        </section>
      </div>
      <section className="mt-16 rounded-2xl border bg-white p-6 sm:p-9">
        <h2 className="text-xl font-semibold">Thông số nổi bật</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {Object.entries(product.specs).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b py-3 text-sm">
              <span className="text-muted-foreground">{k.replace('_', ' ')}</span>
              <span className="font-medium">{v}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
