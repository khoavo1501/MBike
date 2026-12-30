import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, BadgeCheck, Bike, ChevronRight, ShieldCheck, Truck } from 'lucide-react'
import ProductCard from '../components/storefront/ProductCard.jsx'
import { promoService } from '../features/promo/promoService.js'
import { catalogService } from '../services/repositories.js'

const heroFallback = 'https://images.unsplash.com/photo-1511994298241-608e28f14fde?auto=format&fit=crop&w=2200&q=90'
const categoryFallback = 'https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=800&q=80'

async function loadFeatured() {
  const featured = await catalogService.getProductPage({ is_featured: 1, per_page: 4 })
  if (featured.items.length) return { items: featured.items, fallback: false }
  const latest = await catalogService.getProductPage({ sort: 'newest', per_page: 4 })
  return { items: latest.items, fallback: true }
}

function useHomeResource(load) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ status: 'loading', data: null })
  useEffect(() => {
    let active = true
    load().then(
      (data) => { if (active) setState({ status: 'success', data }) },
      () => { if (active) setState({ status: 'error', data: null }) },
    )
    return () => { active = false }
  }, [load, attempt])
  const retry = () => {
    setState({ status: 'loading', data: null })
    setAttempt((value) => value + 1)
  }
  return { ...state, retry }
}

const loadCategories = () => catalogService.getCategories()
const loadBanner = () => promoService.getBanners('home_hero')

function ResourceMessage({ resource, empty }) {
  if (resource.status === 'loading') {
    return <div role="status" className="h-32 animate-pulse rounded-2xl bg-muted" aria-label="Đang tải dữ liệu" />
  }
  if (resource.status === 'error') {
    return <div className="rounded-2xl border bg-white p-5">
      <p>Không thể tải dữ liệu. Vui lòng thử lại.</p>
      <button onClick={resource.retry} className="mt-2 font-semibold text-primary">Thử lại</button>
    </div>
  }
  return <p className="text-muted-foreground">{empty}</p>
}

export default function HomePage() {
  const banners = useHomeResource(loadBanner)
  const categories = useHomeResource(loadCategories)
  const products = useHomeResource(loadFeatured)
  const banner = banners.data?.[0]
  const featured = products.data?.items || []
  const heroProduct = featured[0]
  const categoryItems = categories.data || []

  return <main>
    <section className="relative isolate overflow-hidden bg-[#102d24] text-white">
      <img src={banner?.image_url || heroFallback} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-40" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#102d24] via-[#102d24]/85 to-transparent" />
      <div className="mx-auto grid min-h-[360px] max-w-7xl items-center px-4 py-10 sm:min-h-[440px] sm:py-16 lg:min-h-[560px] lg:grid-cols-2 lg:px-8">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[.18em]">
            <span className="size-2 rounded-full bg-lime-300" />{banner?.title || 'Ride further. Live better.'}
          </span>
          <h1 className="mt-5 text-3xl font-semibold leading-[1.08] tracking-tight sm:mt-7 sm:text-5xl lg:text-6xl">
            Mỗi hành trình,<br /><span className="text-lime-300">một phiên bản</span><br />tốt hơn của bạn.
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-white/70">Khám phá những chiếc xe đạp được tuyển chọn kỹ lưỡng, sẵn sàng đưa bạn đến những nơi chưa từng tới.</p>
          <div className="mt-6 flex flex-wrap gap-3 sm:mt-9">
            <Link to={banner?.link_url || '/products'} className="inline-flex items-center gap-3 rounded-full bg-lime-300 px-6 py-3.5 font-semibold text-[#102d24] hover:bg-lime-200">
              Khám phá bộ sưu tập <ArrowRight className="size-4" />
            </Link>
            <a href="#categories" className="rounded-full border border-white/30 px-6 py-3.5 font-semibold hover:bg-white/10">Chọn theo nhu cầu</a>
          </div>
          <p className="mt-12 border-t border-white/15 pt-6 text-sm text-white/70">
            {products.status === 'success' && featured.length > 0 ? featured.length + ' mẫu xe trong bộ sưu tập' : 'Khám phá xe đạp MBike'}
          </p>
        </div>
        {heroProduct && <Link to={'/products/' + heroProduct.slug} className="ml-auto hidden w-full max-w-sm rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-md lg:block">
          {heroProduct.image && <img className="aspect-[4/3] w-full rounded-2xl bg-white object-contain" src={heroProduct.image} alt={heroProduct.name} />}
          <div className="flex items-end justify-between pt-4">
            <div><p className="text-xs uppercase tracking-widest text-lime-300">Xe giới thiệu</p><p className="mt-2 text-lg font-semibold">{heroProduct.name}</p></div>
            <ArrowUpRight className="size-5 text-lime-300" />
          </div>
        </Link>}
      </div>
    </section>

    <section id="categories" className="mx-auto max-w-7xl scroll-mt-32 px-4 py-10 sm:py-16 lg:px-8">
      <div className="mb-9 flex items-end justify-between">
        <div><p className="text-xs font-bold uppercase tracking-[.2em] text-primary">Find your ride</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Chọn cung đường của bạn</h2></div>
        <Link to="/products" className="hidden items-center gap-2 text-sm font-semibold text-primary sm:flex">Tất cả sản phẩm <ChevronRight className="size-4" /></Link>
      </div>
      {categories.status === 'success' && categoryItems.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {categoryItems.map((category) => <Link key={category.id} to={'/products?category=' + category.id} className="group relative isolate flex min-h-64 flex-col justify-end overflow-hidden rounded-2xl p-6 text-white">
          <img src={category.image_url || categoryFallback} onError={(event) => { if (event.currentTarget.src !== categoryFallback) event.currentTarget.src = categoryFallback }} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
          <h3 className="text-xl font-semibold">{category.name}</h3>
          {category.description && <p className="mt-1 line-clamp-2 text-sm text-white/75">{category.description}</p>}
          <ArrowUpRight className="absolute right-6 top-6 size-5" />
        </Link>)}
      </div> : <ResourceMessage resource={categories} empty="Hiện chưa có danh mục sản phẩm." />}
    </section>

    <section className="bg-white py-10 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 lg:px-8">
        <div className="mb-9 flex items-end justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[.2em] text-primary">Curated for you</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{products.data?.fallback ? 'Sản phẩm mới nhất' : 'Sản phẩm nổi bật'}</h2>
          </div>
          <Link to="/products" className="hidden items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold sm:flex">Xem toàn bộ <ArrowRight className="size-4" /></Link>
        </div>
        {products.status === 'success' && featured.length ? <div className="grid gap-4 min-[560px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-5">
          {featured.map((product) => <ProductCard key={product.id} product={product} />)}
        </div> : <ResourceMessage resource={products} empty="Hiện chưa có sản phẩm để hiển thị." />}
      </div>
    </section>

    <section id="services" className="mx-auto grid max-w-7xl scroll-mt-32 gap-4 px-4 py-10 sm:py-16 md:grid-cols-3 lg:px-8">
      {[[Truck, 'Giao hàng toàn quốc', 'Đóng gói an toàn, giao xe tận nơi.'], [ShieldCheck, 'Bảo hành chính hãng', 'An tâm đồng hành cùng hệ thống bảo dưỡng.'], [BadgeCheck, 'Tư vấn chuyên sâu', 'Chọn đúng size và cấu hình cho bạn.']].map(([Icon, title, desc]) => <div key={title} className="flex gap-4 rounded-2xl border bg-white p-6">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" /></span>
        <div><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{desc}</p></div>
      </div>)}
    </section>
    <section id="story" className="mx-auto max-w-7xl scroll-mt-32 px-4 pb-10 sm:pb-16 lg:px-8">
      <div className="grid overflow-hidden rounded-3xl bg-[#eaf1eb] md:grid-cols-2">
        <div className="p-5 sm:p-12 lg:p-16">
          <Bike className="size-6 text-primary" />
          <h2 className="mt-4 text-3xl font-semibold leading-tight sm:text-4xl">Không chỉ bán xe.<br />Chúng tôi mở lối hành trình.</h2>
          <p className="mt-5 max-w-lg leading-7 text-muted-foreground">MBike giúp bạn chọn đúng chiếc xe, từ chuyến đi đầu tiên đến hành trình dài nhất.</p>
          <Link to="/about" className="mt-7 inline-flex items-center gap-2 font-semibold text-primary">Câu chuyện MBike <ArrowRight className="size-4" /></Link>
        </div>
        <img src="https://images.unsplash.com/photo-1471506480208-91b3a4cc78be?auto=format&fit=crop&w=1100&q=85" alt="Cộng đồng đạp xe ngoài trời" className="h-72 w-full object-cover md:h-full" />
      </div>
    </section>
  </main>
}
