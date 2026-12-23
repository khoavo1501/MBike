import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDownWideNarrow, Bike, Search, SlidersHorizontal } from 'lucide-react'
import ProductCard from '../components/storefront/ProductCard.jsx'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState.jsx'
import { categories } from '../data/products.js'
import { catalogService } from '../services/repositories.js'

const allTypes = '\u0054\u1ea5t c\u1ea3'

export default function ProductsPage() {
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [q, setQ] = useState(params.get('q') || '')
  const [type, setType] = useState(params.get('type') || allTypes)
  const [brand, setBrand] = useState(allTypes)
  const [sort, setSort] = useState('featured')

  const retry = useCallback(() => setReloadKey((key) => key + 1), [])
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    catalogService
      .listProducts({ q, type, brand, sort })
      .then((data) => {
        if (!active) return
        let filtered = brand === allTypes ? data : data.filter((product) => product.brand === brand)
        if (sort === 'price') filtered = [...filtered].sort((a, b) => a.price - b.price)
        if (sort === 'price-desc') filtered = [...filtered].sort((a, b) => b.price - a.price)
        setItems(filtered)
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || err.message || 'Khong the tai danh sach xe.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [q, type, brand, sort, reloadKey])

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 lg:px-8">
      <div className="rounded-3xl bg-[#eaf1eb] px-6 py-10 sm:px-10">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">Bo suu tap MBike</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">Tim chiec xe danh cho ban</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">Kham pha cac mau xe cho duong pho, duong mon va moi hanh trinh.</p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside className="space-y-7 rounded-2xl border bg-white p-5 lg:sticky lg:top-24 lg:self-start">
          <div className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="size-4" />Bo loc</div>
          <div>
            <h2 className="mb-3 text-sm font-semibold">Danh muc xe</h2>
            <div className="grid gap-1">
              {categories.map((item) => (
                <button key={item} onClick={() => setType(item)} className={'rounded-lg px-3 py-2 text-left text-sm ' + (type === item ? 'bg-secondary font-semibold text-primary' : 'text-muted-foreground hover:bg-muted')}>
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold">Thuong hieu</h2>
            <select value={brand} onChange={(event) => setBrand(event.target.value)} className="h-10 w-full rounded-lg border bg-white px-3 text-sm">
              <option value={allTypes}>Tat ca</option>
              {['Trek', 'Giant', 'Specialized', 'Cannondale', 'Merida', 'Polygon', 'Trinx', 'Twitter'].map((value) => <option key={value}>{value}</option>)}
            </select>
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold">Tim kiem</h2>
            <label className="flex items-center gap-2 rounded-lg border px-3">
              <Search className="size-4 text-muted-foreground" />
              <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Ten xe, thuong hieu" className="h-10 min-w-0 w-full text-sm outline-none" />
            </label>
          </div>
          <button onClick={() => { setType(allTypes); setBrand(allTypes); setQ(''); setParams({}) }} className="text-sm font-medium text-primary">Xoa bo loc</button>
        </aside>

        <section>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Hien thi <span className="font-semibold text-foreground">{items.length}</span> san pham</p>
            <label className="flex items-center gap-2 rounded-lg border bg-white px-3">
              <ArrowDownWideNarrow className="size-4 text-muted-foreground" />
              <select value={sort} onChange={(event) => setSort(event.target.value)} className="h-10 bg-transparent text-sm outline-none">
                <option value="featured">Noi bat</option><option value="price">Gia thap den cao</option><option value="price-desc">Gia cao den thap</option>
              </select>
            </label>
          </div>
          {loading ? <LoadingState message="Dang tai danh sach xe..." /> : error ? (
            <ErrorState message={error} onRetry={retry} />
          ) : items.length ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{items.map((product) => <ProductCard key={product.id} product={product} />)}</div>
          ) : (
            <EmptyState icon={Bike} title="Chua tim thay mau xe phu hop" description="Hay thu thay doi tu khoa hoac bo loc." className="bg-white" />
          )}
        </section>
      </div>
    </main>
  )
}
