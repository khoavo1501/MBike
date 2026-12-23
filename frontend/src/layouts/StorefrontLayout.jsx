import { Link, NavLink, Outlet } from 'react-router-dom'
import { Bike, ChevronDown, Heart, Menu, Search, ShoppingBag, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuthStore } from '../store/authStore.js'
import { mockRepository } from '../services/mock/repository.js'
import { cartService } from '../services/cartService.js'
import ChatbotWidget from '../features/chatbot/components/ChatbotWidget.jsx'
import { authService } from '../features/auth/authService.js'

export default function StorefrontLayout() {
  const token = useAuthStore((s) => s.token),
    user = useAuthStore((s) => s.user),
    role = useAuthStore((s) => s.role)
  const [search, setSearch] = useState('')
  const [cartCount, setCartCount] = useState(() =>
    mockRepository.getCart().reduce((sum, item) => sum + item.quantity, 0),
  )
  useEffect(() => {
    const updateCartCount = () => {
      cartService
        .getItems()
        .then((items) => {
          setCartCount(items.reduce((sum, item) => sum + item.quantity, 0))
        })
        .catch(() => setCartCount(0))
    }

    updateCartCount()
    window.addEventListener('mbike:cart-updated', updateCartCount)

    return () => window.removeEventListener('mbike:cart-updated', updateCartCount)
  }, [])
  const accountDestination =
    {
      admin: '/admin/dashboard',
      manager: '/manager/dashboard',
      staff: '/staff/dashboard',
      customer: '/account',
    }[role] || '/account'
  const accountLabel =
    {
      admin: 'Dashboard Admin',
      manager: 'Dashboard Manager',
      staff: 'Dashboard Staff',
      customer: 'Tài khoản của tôi',
    }[role] || 'Tài khoản của tôi'
  return (
    <div className="min-h-screen">
      <div className="bg-[#143b2d] px-4 py-2 text-center text-xs font-medium tracking-wide text-white">
        Giao hàng miễn phí cho đơn hàng từ 5.000.000₫ · Bảo dưỡng miễn phí 12 tháng
      </div>
      <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-4 lg:px-8">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 text-xl font-black tracking-tight text-primary"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-white">
              <Bike className="size-5" />
            </span>
            MBIKE
            <span className="hidden text-[10px] font-semibold tracking-[.2em] text-muted-foreground sm:inline">
              CYCLE STUDIO
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium lg:flex">
            <NavLink to="/products" className="hover:text-primary">
              Xe đạp
            </NavLink>
            <a href="/#categories" className="hover:text-primary">
              Danh mục
            </a>
            <a href="/#services" className="hover:text-primary">
              Dịch vụ
            </a>
            <a href="/#story" className="hover:text-primary">
              Về MBike
            </a>
          </nav>
          <form
            className="ml-auto hidden max-w-sm flex-1 items-center rounded-full border bg-muted/60 px-4 md:flex"
            onSubmit={(e) => {
              e.preventDefault()
              location.href = `/products?q=${encodeURIComponent(search)}`
            }}
          >
            <Search className="size-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm xe, thương hiệu..."
              className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none"
            />
            <button aria-label="Tìm kiếm">
              <Search className="size-4 text-muted-foreground" />
            </button>
          </form>
          <div className="flex items-center gap-2 sm:gap-4">
            {(!token || role === 'customer') && (
              <Link aria-label="Yêu thích" to="/account/wishlist" className="hidden sm:block">
                <Heart className="size-5" />
              </Link>
            )}
            <Link aria-label="Giỏ hàng" to="/cart" className="relative">
              <ShoppingBag className="size-5" />
              {cartCount > 0 && (
                <span className="absolute -right-2 -top-2 grid size-4 place-items-center rounded-full bg-primary text-[10px] text-white">
                  {cartCount}
                </span>
              )}
            </Link>
            {token ? (
              <div className="group relative hidden sm:block">
                <Link to={accountDestination} className="flex items-center gap-2 text-sm">
                  <UserRound className="size-5" />
                  <span className="max-w-24 truncate">{user?.full_name || 'Tài khoản'}</span>
                  <ChevronDown className="size-3" />
                </Link>
                <div className="invisible absolute right-0 top-full w-48 rounded-xl border bg-white p-2 opacity-0 shadow-lg group-hover:visible group-hover:opacity-100">
                  <Link
                    className="block rounded-lg p-2 text-left text-sm leading-5 hover:bg-muted"
                    to={accountDestination}
                  >
                    {accountLabel}
                  </Link>
                  <button
                    className="w-full rounded-lg p-2 text-left text-sm leading-5 hover:bg-muted"
                    onClick={() => void authService.logoutAndClear()}
                  >
                    Đăng xuất
                  </button>
                </div>
              </div>
            ) : (
              <Link
                to="/login"
                className="hidden items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold sm:flex"
              >
                <UserRound className="size-4" />
                Đăng nhập
              </Link>
            )}
            <button aria-label="Mở menu" className="lg:hidden">
              <Menu className="size-5" />
            </button>
          </div>
        </div>
      </header>
      <Outlet />
      <ChatbotWidget />
      <footer className="mt-20 bg-[#102d24] text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
          <div>
            <Link to="/" className="flex items-center gap-2 text-xl font-black">
              <Bike />
              MBIKE
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-6 text-white/65">
              Đi xa hơn mỗi ngày. Chọn người bạn đồng hành phù hợp cho từng cung đường.
            </p>
          </div>
          <div>
            <h3 className="font-semibold">Khám phá</h3>
            <div className="mt-4 grid gap-3 text-sm text-white/65">
              <Link to="/products">Tất cả xe đạp</Link>
              <Link to="/products?type=Road">Xe đạp đường trường</Link>
              <Link to="/products?type=Mountain">Xe địa hình</Link>
            </div>
          </div>
          <div>
            <h3 className="font-semibold">Hỗ trợ khách hàng</h3>
            <div className="mt-4 grid gap-3 text-sm text-white/65">
              <Link to="/faq">Câu hỏi thường gặp</Link>
              <Link to="/policies/warranty">Chính sách bảo hành</Link>
              <Link to="/policies/return-policy">Chính sách đổi trả</Link>
              <Link to="/contact">Liên hệ</Link>
            </div>
          </div>
          <div>
            <h3 className="font-semibold">Tư vấn chọn xe</h3>
            <p className="mt-4 text-sm text-white/65">
              Đội ngũ chuyên viên sẵn sàng giúp bạn tìm chiếc xe phù hợp.
            </p>
            <p className="mt-3 font-semibold">1900 6868</p>
          </div>
        </div>
        <div className="border-t border-white/10 py-5 text-center text-xs text-white/50">
          © 2026 MBike Cycle Studio. Demo storefront sử dụng dữ liệu mẫu.
        </div>
      </footer>
    </div>
  )
}
