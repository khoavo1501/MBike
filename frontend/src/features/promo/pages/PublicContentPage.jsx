import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, FileText, HelpCircle, RotateCcw, ShieldCheck } from 'lucide-react'
import { promoService } from '../promoService.js'

const NAV_ITEMS = [
  { slug: 'about', to: '/about', label: 'Về MBike', icon: FileText },
  { slug: 'faq', to: '/faq', label: 'Câu hỏi thường gặp', icon: HelpCircle },
  { slug: 'warranty', to: '/policies/warranty', label: 'Chính sách bảo hành', icon: ShieldCheck },
  { slug: 'return-policy', to: '/policies/return-policy', label: 'Chính sách đổi trả', icon: RotateCcw },
]

export default function PublicContentPage({ fixedSlug }) {
  const { slug: paramSlug } = useParams()
  const activeSlug = fixedSlug || paramSlug || 'about'
  const [page, setPage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadPage() {
      setLoading(true)
      setError('')
      try {
        const result = await promoService.getPage(activeSlug)
        if (!cancelled) {
          setPage(result)
        }
      } catch (err) {
        if (!cancelled) {
          setPage(null)
          setError(
            err.response?.status === 404
              ? 'Trang nội dung bạn tìm không tồn tại hoặc chưa được xuất bản.'
              : 'Không thể tải nội dung trang. Vui lòng thử lại sau.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadPage()
    return () => {
      cancelled = true
    }
  }, [activeSlug])

  return (
    <main className="mx-auto max-w-6xl px-4 py-12 lg:px-8">
      <div className="rounded-3xl bg-[#102d24] px-6 py-10 text-white sm:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-300">
          MBike Information
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          {loading ? 'Đang tải nội dung...' : page?.title || 'Thông tin cửa hàng'}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-white/70">
          Thông tin chính thức về sản phẩm, chính sách bảo hành, đổi trả và giải đáp thắc mắc.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="h-fit rounded-2xl border bg-white p-3">
          <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Danh mục thông tin
          </p>
          <nav className="mt-1 grid gap-1">
            {NAV_ITEMS.map(({ slug, to, label, icon: Icon }) => {
              const isActive = activeSlug === slug
              return (
                <Link
                  key={slug}
                  to={to}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                    isActive
                      ? 'bg-[#102d24] font-semibold text-lime-200'
                      : 'text-foreground hover:bg-muted'
                  }`}
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="mt-4 rounded-xl bg-[#eaf1eb] p-4">
            <p className="text-sm font-semibold text-[#102d24]">Cần hỗ trợ thêm?</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Gửi câu hỏi trực tiếp cho đội ngũ tư vấn MBike.
            </p>
            <Link
              to="/contact"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              Liên hệ ngay
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </aside>

        <article className="rounded-2xl border bg-white p-6 sm:p-10">
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-7 w-1/2 rounded bg-muted" />
              <div className="h-4 w-full rounded bg-muted" />
              <div className="h-4 w-5/6 rounded bg-muted" />
              <div className="h-4 w-2/3 rounded bg-muted" />
            </div>
          ) : error ? (
            <div className="py-8 text-center">
              <p className="text-base font-semibold text-foreground">{error}</p>
              <Link
                to="/"
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white"
              >
                Về trang chủ
              </Link>
            </div>
          ) : (
            <div className="space-y-4 text-sm leading-7 text-foreground/90 sm:text-base">
              {String(page?.content || '')
                .split(/\n{2,}/)
                .map((paragraph, index) => (
                  <p key={index} className="whitespace-pre-line">
                    {paragraph}
                  </p>
                ))}
            </div>
          )}
        </article>
      </div>
    </main>
  )
}

