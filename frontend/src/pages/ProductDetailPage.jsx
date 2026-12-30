import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Minus, Plus, ShoppingBag, Star } from 'lucide-react'
import ProductGallery from '../components/storefront/ProductGallery.jsx'
import RelatedProducts from '../components/storefront/RelatedProducts.jsx'
import VariantSelector from '../components/storefront/VariantSelector.jsx'
import CompareButton from '../features/catalog/compare/CompareButton.jsx'
import { catalogService } from '../services/repositories.js'
import { mockRepository } from '../services/mock/repository.js'

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })

export default function ProductDetailPage() {
  const { slug } = useParams()
  return <ProductDetail key={slug} slug={slug} />
}

function ProductDetail({ slug }) {
  const [state, setState] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    catalogService.getProduct(slug).then(
      (product) => { if (active) setState({ status: 'success', product }) },
      (error) => { if (active) setState({ status: error.response?.status === 404 ? 'missing' : 'error' }) },
    )
    return () => { active = false }
  }, [slug, attempt])
  if (state.status === 'loading') return <main role="status" className="mx-auto max-w-7xl px-4 py-20">Đang tải sản phẩm…</main>
  if (state.status !== 'success') return <main className="mx-auto max-w-7xl px-4 py-20">
    <p>{state.status === 'missing' ? 'Không tìm thấy sản phẩm.' : 'Không thể tải sản phẩm.'}</p>
    {state.status === 'error' && <button onClick={() => {
      setState({ status: 'loading' })
      setAttempt((n) => n + 1)
    }} className="mt-3 text-primary underline">Thử lại</button>}
    <Link className="ml-4 text-primary underline" to="/products">Quay lại danh sách</Link>
  </main>
  return <ProductContent product={state.product} />
}

function ProductContent({ product }) {
  const [variantId, setVariantId] = useState(product.variants[0]?.id)
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  const selected = product.variants.find((item) => item.id === variantId)
  const rawStock = selected?.stock ?? selected?.available_stock ?? (product.variants.length === 1 ? product.stock : null)
  const stock = rawStock == null || !Number.isFinite(Number(rawStock)) ? null : Math.max(0, Number(rawStock))
  const canAdd = Boolean(selected?.id) && stock !== 0

  function addToCart() {
    if (!canAdd || quantity < 1 || (stock != null && quantity > stock)) return
    const cart = mockRepository.getCart()
    const key = product.id + '-' + selected.id
    const existing = cart.find((item) => item.key === key)
    mockRepository.setCart(existing
      ? cart.map((item) => item.key === key ? { ...item, quantity: stock == null ? item.quantity + quantity : Math.min(stock, item.quantity + quantity) } : item)
      : [...cart, { key, productId: product.id, variantId: selected.id, product, variant: selected, quantity }])
    setAdded(true)
  }

  return <main className="mx-auto max-w-7xl px-4 py-6 sm:py-8 lg:px-8">
    <Link to="/products" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
      <ArrowLeft className="size-4" /> Quay lại bộ sưu tập
    </Link>
    <div className="mt-5 grid min-w-0 gap-5 lg:mt-7 lg:grid-cols-2 lg:gap-10">
      <ProductGallery product={product} variant={selected} />
      <section className="min-w-0 py-3">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">
          {[product.brand, product.category?.name || product.type].filter(Boolean).join(' · ')}
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{product.name}</h1>
        <p className="mt-3 flex items-center gap-2 text-sm">
          <Star className="size-4 fill-amber-400 text-amber-400" /> {product.rating} ({product.reviews} đánh giá)
        </p>
        <div className="mt-6">
          <p className="text-3xl font-bold text-primary">{money.format(selected?.price ?? product.price)}</p>
          {selected?.salePrice != null && selected.regularPrice > selected.salePrice &&
            <p className="mt-1 text-muted-foreground line-through">{money.format(selected.regularPrice)}</p>}
        </div>
        {product.description && <p className="mt-5 leading-7 text-muted-foreground">{product.description}</p>}
        <VariantSelector variants={product.variants} selectedId={variantId} onSelect={(id) => {
          setVariantId(id); setQuantity(1); setAdded(false)
        }} />
        {selected?.sku && <p className="mt-3 text-sm text-muted-foreground">SKU: {selected.sku}</p>}
        {stock != null && <p className="mt-2 text-sm text-muted-foreground">{stock ? 'Còn ' + stock + ' sản phẩm' : 'Hết hàng'}</p>}
        <div className="mt-7 flex flex-wrap items-center gap-4">
          <div className="flex h-12 items-center rounded-xl border">
            <button aria-label="Giảm số lượng" disabled={quantity <= 1} onClick={() => { setQuantity((n) => n - 1); setAdded(false) }}
              className="px-3 disabled:opacity-40"><Minus className="size-4" /></button>
            <span className="w-8 text-center">{quantity}</span>
            <button aria-label="Tăng số lượng" disabled={stock != null && quantity >= stock} onClick={() => { setQuantity((n) => n + 1); setAdded(false) }}
              className="px-3 disabled:opacity-40"><Plus className="size-4" /></button>
          </div>
          <button disabled={!canAdd} onClick={addToCart}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 font-semibold text-white disabled:opacity-50">
            <ShoppingBag className="size-4" /> {added ? 'Đã thêm vào giỏ' : 'Thêm vào giỏ hàng'}
          </button>
        </div>
        <div className="mt-4"><CompareButton product={product} showGuidance /></div>
      </section>
    </div>
    <section className="mt-8 rounded-2xl border bg-white p-4 sm:mt-16 sm:p-9">
      <h2 className="text-xl font-semibold">Thông số kỹ thuật</h2>
      {Object.keys(product.specs).length ? <dl className="mt-5 grid gap-3 sm:grid-cols-2">
        {Object.entries(product.specs).map(([key, value]) => <div key={key} className="flex flex-wrap justify-between gap-2 break-words border-b py-3 text-sm">
          <dt className="text-muted-foreground">{key.replaceAll('_', ' ')}</dt>
          <dd className="font-medium">{typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd>
        </div>)}
      </dl> : <p className="mt-3 text-sm text-muted-foreground">Chưa có thông số kỹ thuật.</p>}
    </section>
    <RelatedProducts productId={product.id} />
  </main>
}
