import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bike, Search, SlidersHorizontal } from 'lucide-react'
import ProductCard from '../components/storefront/ProductCard.jsx'
import ProductPagination from '../components/storefront/ProductPagination.jsx'
import { readCatalogFilters, updateCatalogParams } from '../services/api/catalogFilters.js'
import { catalogService } from '../services/repositories.js'

const bikeTypes = [
  ['road', 'Xe đua'], ['mtb', 'Xe địa hình'], ['touring', 'Touring'],
  ['folding', 'Xe gấp'], ['kids', 'Xe trẻ em'], ['hybrid', 'Hybrid'], ['gravel', 'Gravel'],
]
const sorts = [
  ['newest', 'Mới nhất'], ['price_asc', 'Giá thấp đến cao'],
  ['price_desc', 'Giá cao đến thấp'], ['name_asc', 'Tên A–Z'],
]

function flattenCategories(categories, depth = 0) {
  return categories.flatMap((category) => [
    { ...category, depth }, ...flattenCategories(category.children || [], depth + 1),
  ])
}

function FilterOptions({ filters, change, categories, brands }) {
  return <>
    <label className="block text-sm font-semibold">Danh mục
      <select value={filters.category || ''} onChange={(e) => change({ category: e.target.value })}
        className="mt-2 h-10 w-full rounded-lg border bg-white px-3 font-normal">
        <option value="">Tất cả danh mục</option>
        {flattenCategories(categories).map((item) => <option key={item.id} value={item.id}>{'— '.repeat(item.depth)}{item.name}</option>)}
      </select>
    </label>
    <label className="block text-sm font-semibold">Thương hiệu
      <select value={filters.brand || ''} onChange={(e) => change({ brand: e.target.value })}
        className="mt-2 h-10 w-full rounded-lg border bg-white px-3 font-normal">
        <option value="">Tất cả thương hiệu</option>
        {brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    <label className="block text-sm font-semibold">Loại xe
      <select value={filters.type || ''} onChange={(e) => change({ type: e.target.value })}
        className="mt-2 h-10 w-full rounded-lg border bg-white px-3 font-normal">
        <option value="">Tất cả loại xe</option>
        {bikeTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  </>
}

function RangeFilters({ filters, change }) {
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const min = data.get('price_min'), max = data.get('price_max')
    if (min && max && Number(min) > Number(max)) {
      setError('Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.')
      return
    }
    setError('')
    change({ price_min: min, price_max: max, frame_size: data.get('frame_size'), color: data.get('color') })
  }
  return <form onSubmit={submit} className="space-y-3">
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Khoảng giá (VND)</legend>
      <div className="grid grid-cols-2 gap-2">
        {['price_min', 'price_max'].map((key, i) => <input key={key} type="number" min="0" step="1" name={key}
          aria-label={i ? 'Giá tối đa' : 'Giá tối thiểu'} placeholder={i ? 'Tối đa' : 'Tối thiểu'}
          defaultValue={filters[key] || ''} className="min-w-0 rounded-lg border px-2 py-2 text-sm" />)}
      </div>
    </fieldset>
    <label className="block text-sm font-semibold">Kích thước khung
      <input name="frame_size" defaultValue={filters.frame_size || ''} placeholder="Ví dụ M"
        className="mt-2 w-full rounded-lg border px-3 py-2 font-normal" />
    </label>
    <label className="block text-sm font-semibold">Màu sắc
      <input name="color" defaultValue={filters.color || ''} placeholder="Ví dụ đen"
        className="mt-2 w-full rounded-lg border px-3 py-2 font-normal" />
    </label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button type="submit" className="w-full rounded-lg bg-secondary px-3 py-2 text-sm font-semibold text-primary">Áp dụng</button>
  </form>
}

export default function ProductsPage() {
  const [params, setParams] = useSearchParams()
  const query = params.toString()
  const filters = readCatalogFilters(params)
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [options, setOptions] = useState({ categories: [], brands: [], error: false })
  const [optionsAttempt, setOptionsAttempt] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const requestKey = query + ':' + attempt
  const current = result?.key === requestKey ? result : null

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      const values = readCatalogFilters(new URLSearchParams(query))
      catalogService.getProductPage({ ...values, per_page: 12 }).then(
        (page) => { if (active) setResult({ key: requestKey, page }) },
        () => { if (active) setResult({ key: requestKey, error: true }) },
      )
    }, 300)
    return () => { active = false; clearTimeout(timer) }
  }, [query, requestKey])

  useEffect(() => {
    let active = true
    Promise.allSettled([catalogService.getCategories(), catalogService.getBrands()]).then(([categories, brands]) => {
      if (active) setOptions({
        categories: categories.status === 'fulfilled' ? categories.value : [],
        brands: brands.status === 'fulfilled' ? brands.value : [],
        error: categories.status === 'rejected' || brands.status === 'rejected',
      })
    })
    return () => { active = false }
  }, [optionsAttempt])

  function change(values, replace = false) {
    setParams(updateCatalogParams(params, values), { replace })
  }
  function goPage(page) {
    setParams(updateCatalogParams(params, { page }, false))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const rangeKey = [filters.price_min, filters.price_max, filters.frame_size, filters.color].join('|')
  const items = current?.page?.items || []
  return <main className="mx-auto max-w-7xl px-4 py-6 sm:py-10 lg:px-8">
    <header className="rounded-2xl bg-[#eaf1eb] px-5 py-6 sm:rounded-3xl sm:px-10 sm:py-10">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">The MBike collection</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-4xl">Tìm chiếc xe dành cho bạn</h1>
      <p className="mt-3 text-muted-foreground">Khám phá và chọn xe theo nhu cầu của bạn.</p>
    </header>
    <div className="mt-6 grid min-w-0 items-start gap-5 lg:mt-8 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
      <button type="button" aria-expanded={filtersOpen} aria-controls="catalog-filters" onClick={() => setFiltersOpen((open) => !open)}
        className="inline-flex items-center justify-center gap-2 rounded-xl border bg-white px-4 py-3 text-sm font-semibold text-primary lg:hidden">
        <SlidersHorizontal className="size-4" /> {filtersOpen ? 'Đóng bộ lọc' : 'Mở bộ lọc'}
      </button>
      <aside id="catalog-filters" className={`${filtersOpen ? 'block' : 'hidden'} space-y-5 rounded-2xl border bg-white p-4 sm:p-5 lg:block`}>
        <h2 className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="size-4" /> Bộ lọc</h2>
        <label className="flex items-center gap-2 rounded-lg border px-3">
          <Search className="size-4 text-muted-foreground" />
          <input aria-label="Tìm sản phẩm" value={params.get('q') || ''} onChange={(e) => change({ q: e.target.value }, true)}
            placeholder="Tìm sản phẩm" className="h-10 min-w-0 w-full outline-none" />
        </label>
        <FilterOptions filters={filters} change={change} categories={options.categories} brands={options.brands} />
        {options.error && <p className="text-sm text-red-700">Không tải được một số bộ lọc.{' '}
          <button className="underline" onClick={() => setOptionsAttempt((n) => n + 1)}>Thử lại</button></p>}
        <RangeFilters key={rangeKey} filters={filters} change={change} />
        <div className="flex flex-wrap gap-4">
          <button type="button" onClick={() => setParams({})} className="text-sm font-semibold text-primary">Xóa bộ lọc</button>
          <button type="button" onClick={() => setFiltersOpen(false)} className="text-sm font-semibold text-primary lg:hidden">Đóng</button>
        </div>
      </aside>
      <section className="min-w-0">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{current?.page ? current.page.meta.total + ' sản phẩm' : 'Danh sách sản phẩm'}</p>
          <label className="text-sm">Sắp xếp{' '}
            <select value={filters.sort || 'newest'} onChange={(e) => change({ sort: e.target.value })}
              className="rounded-lg border bg-white px-3 py-2">
              {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        {!current ? <div role="status" className="grid gap-4 min-[560px]:grid-cols-2 xl:grid-cols-3 xl:gap-5">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-2xl bg-muted" />)}
        </div> : current.error ? <div role="alert" className="rounded-2xl border bg-white p-6">
          <p>Không thể tải sản phẩm.</p><button onClick={() => setAttempt((n) => n + 1)} className="mt-2 font-semibold text-primary">Thử lại</button>
        </div> : items.length ? <>
          <div className="grid gap-4 min-[560px]:grid-cols-2 xl:grid-cols-3 xl:gap-5">
            {items.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
          <ProductPagination page={current.page.meta.currentPage} lastPage={current.page.meta.lastPage} onPage={goPage} />
        </> : <div className="grid min-h-72 place-items-center rounded-2xl border border-dashed bg-white text-center">
          <div><Bike className="mx-auto size-10 text-muted-foreground" /><h2 className="mt-3 font-semibold">Chưa tìm thấy sản phẩm</h2>
            <p className="mt-1 text-sm text-muted-foreground">Hãy thử thay đổi bộ lọc.</p>
            <button onClick={() => setParams({})} className="mt-3 text-primary">Xóa bộ lọc</button></div>
        </div>}
      </section>
    </div>
  </main>
}
