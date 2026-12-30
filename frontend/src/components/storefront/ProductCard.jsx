import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Heart, ShoppingBag, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cartService } from '../../services/cartService.js'
import { wishlistService } from '../../services/wishlistService.js'
import { useAuthStore } from '../../store/authStore.js'
import CompareButton from '../../features/catalog/compare/CompareButton.jsx'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)
export default function ProductCard({ product }) {
  const token = useAuthStore((state) => state.token)
  const role = useAuthStore((state) => state.role)
  const navigate = useNavigate()
  const location = useLocation()
  const [saved, setSaved] = useState(false)
  const [wishlistError, setWishlistError] = useState('')
  const [added, setAdded] = useState(false)
  const [adding, setAdding] = useState(false)
  const [cartError, setCartError] = useState('')
  const isSaved = Boolean(token) && role === 'customer' && saved
  useEffect(() => {
    if (!token || role !== 'customer') {
      return undefined
    }

    let active = true
    wishlistService
      .has(product.id)
      .then((isSaved) => {
        if (active) setSaved(isSaved)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [product.id, role, token])

  const toggle = async () => {
    if (!token || role !== 'customer') {
      navigate('/login', {
        state: {
          from: `${location.pathname}${location.search}${location.hash}`,
        },
      })
      return
    }

    setWishlistError('')
    try {
      setSaved(await wishlistService.toggle(product))
    } catch (error) {
      setWishlistError(
        error.response?.data?.message || error.message || 'Không thể cập nhật yêu thích.',
      )
    }
  }
  const addToCart = async () => {
    const variant = product.variants?.[0]
    setAdding(true)
    setCartError('')

    try {
      await cartService.addItem(product, variant)
      setAdded(true)
      window.setTimeout(() => setAdded(false), 1800)
    } catch (error) {
      setCartError(error.response?.data?.message || error.message || 'Không thể thêm vào giỏ hàng.')
    } finally {
      setAdding(false)
    }
  }
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition hover:-translate-y-1 hover:shadow-xl hover:shadow-emerald-950/5">
      <div className="relative aspect-[4/3] overflow-hidden bg-white">
        <Link to={`/products/${product.slug}`} className="block h-full">
          <img
            src={product.image}
            alt={product.name}
            className="h-full w-full object-contain transition duration-500"
            loading="lazy"
            onError={(e) => {
              const fallback = 'https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=900&q=80'
              if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback
            }}
          />
        </Link>
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-primary">
          {product.type}
        </span>
        <button
          aria-label={isSaved ? 'Bỏ yêu thích' : 'Thêm yêu thích'}
          onClick={toggle}
          className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/90 text-foreground hover:text-rose-600"
        >
          <Heart className={`size-4 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} />
        </button>
        {wishlistError && (
          <p
            role="alert"
            className="absolute left-3 top-14 rounded bg-white px-2 py-1 text-xs text-destructive shadow"
          >
            {wishlistError}
          </p>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-muted-foreground">
          <span>{product.brand}</span>
          <span className="inline-flex items-center gap-1 normal-case tracking-normal">
            <Star className="size-3.5 fill-amber-400 text-amber-400" />
            {product.rating} ({product.reviews})
          </span>
        </div>
        <Link
          to={`/products/${product.slug}`}
          className="mt-3 line-clamp-3 h-[4.5rem] text-base font-semibold leading-6 hover:text-primary"
        >
          {product.name}
        </Link>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
          <span className="font-bold text-primary">{money(product.price)}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={`Thêm ${product.name} vào giỏ hàng`}
              title={added ? 'Đã thêm vào giỏ hàng' : 'Thêm vào giỏ hàng'}
              onClick={addToCart}
              disabled={adding}
              className={`grid size-9 place-items-center rounded-full transition ${added ? 'bg-primary text-white' : 'bg-secondary text-primary hover:bg-primary hover:text-white'}`}
            >
              <ShoppingBag className="size-4" />
            </button>
            <Link
              to={`/products/${product.slug}`}
              aria-label={`Xem ${product.name}`}
              className="grid size-9 place-items-center rounded-full bg-secondary text-primary transition hover:bg-primary hover:text-white"
            >
              <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
        {cartError && (
          <p role="alert" className="text-xs text-destructive">
            {cartError}
          </p>
        )}
        <div className="mt-3"><CompareButton product={product} /></div>
      </div>
    </article>
  )
}
