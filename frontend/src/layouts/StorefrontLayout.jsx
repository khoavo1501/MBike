import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bike, ChevronDown, Heart, Menu, ShoppingBag, UserRound, X } from 'lucide-react'
import SearchSuggestions from '../components/storefront/SearchSuggestions.jsx'
import { useAuthStore } from '../store/authStore.js'
import { mockRepository } from '../services/mock/repository.js'
import { cartService } from '../services/cartService.js'
import ChatbotWidget from '../features/chatbot/components/ChatbotWidget.jsx'
import { authService } from '../features/auth/authService.js'
import CompareBar from '../features/catalog/compare/CompareBar.jsx'
import CompareNavLink from '../features/catalog/compare/CompareNavLink.jsx'

const navigation = [
  ['Xe đạp', '/products'],
  ['Danh mục', '/#categories'],
  ['Dịch vụ', '/#services'],
  ['Về MBike', '/#story'],
]

const accountDestinations = { admin: '/admin/dashboard', manager: '/manager/dashboard', staff: '/staff/dashboard', customer: '/account' }
const accountLabels = { admin: 'Dashboard Admin', manager: 'Dashboard Manager', staff: 'Dashboard Staff', customer: 'Tài khoản của tôi' }

function StoreNavigation({ onNavigate }) {
  return navigation.map(([label, to]) => to.startsWith('/#')
    ? <a key={to} href={to} onClick={onNavigate} className="rounded-lg px-3 py-2 hover:bg-secondary hover:text-primary">{label}</a>
    : <NavLink key={to} to={to} onClick={onNavigate} className="rounded-lg px-3 py-2 hover:bg-secondary hover:text-primary">{label}</NavLink>)
}

export default function StorefrontLayout() {
  const token = useAuthStore((state) => state.token)
  const user = useAuthStore((state) => state.user)
  const role = useAuthStore((state) => state.role)
  const location = useLocation()
  const navigate = useNavigate()
  const menuButton = useRef(null)
  const accountMenu = useRef(null)
  const [menuLocation, setMenuLocation] = useState(null)
  const menuOpen = menuLocation === location.key
  const [cartCount, setCartCount] = useState(() => mockRepository.getCart().reduce((sum, item) => sum + item.quantity, 0))
  const accountDestination = accountDestinations[role] || '/account'
  const accountLabel = accountLabels[role] || 'Tài khoản của tôi'
  const canWishlist = !token || role === 'customer'

  useEffect(() => {
    let active = true
    const refreshCartCount = async () => {
      try {
        const items = await cartService.getItems()
        if (active) setCartCount(items.reduce((sum, item) => sum + Number(item.quantity || 0), 0))
      } catch {
        if (active) setCartCount(mockRepository.getCart().reduce((sum, item) => sum + item.quantity, 0))
      }
    }
    const handleCartUpdated = () => void refreshCartCount()
    void refreshCartCount()
    window.addEventListener('mbike:cart-updated', handleCartUpdated)
    return () => {
      active = false
      window.removeEventListener('mbike:cart-updated', handleCartUpdated)
    }
  }, [role, token])

  useEffect(() => {
    if (!menuOpen) return
    function handleKey(event) {
      if (event.key === 'Escape') {
        setMenuLocation(null)
        menuButton.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [menuOpen])

  function closeMenu() { setMenuLocation(null) }
  async function logout() {
    closeMenu()
    if (accountMenu.current) accountMenu.current.open = false
    await authService.logoutAndClear()
    navigate('/')
  }

  return <div className="min-h-screen">
    <div className="bg-[#143b2d] px-3 py-2 text-center text-xs font-medium tracking-wide text-white">
      Giao hàng miễn phí cho đơn hàng từ 5.000.000₫ · Bảo dưỡng miễn phí 12 tháng
    </div>
    <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur">
      <div className="mx-auto grid max-w-7xl grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3 px-4 py-3 lg:flex lg:flex-wrap lg:gap-4 lg:py-4 xl:flex-nowrap xl:gap-5 2xl:gap-6 lg:px-8">
        <Link to="/" onClick={closeMenu} className="inline-flex shrink-0 items-center gap-2 text-xl font-black tracking-tight text-primary">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-white"><Bike className="size-5" /></span>
          MBIKE <span className="hidden text-[10px] font-semibold tracking-[.2em] text-muted-foreground sm:inline">CYCLE STUDIO</span>
        </Link>
        <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 text-sm font-medium xl:flex">
          <StoreNavigation onNavigate={closeMenu} />
        </nav>
        <div className="col-span-2 row-start-2 w-full min-w-0 lg:order-none lg:ml-auto lg:max-w-sm lg:flex-1">
          <SearchSuggestions />
        </div>
        <div className="col-start-2 row-start-1 flex items-center justify-end gap-3 sm:gap-4 lg:ml-auto lg:gap-4">
          <CompareNavLink compact />
          {canWishlist && <Link aria-label="Yêu thích" to="/account/wishlist" className="hidden p-1 sm:block"><Heart className="size-5" /></Link>}
          <Link aria-label="Giỏ hàng" to="/cart" className="relative p-1">
            <ShoppingBag className="size-5" />
            {cartCount > 0 && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-primary text-[10px] text-white">{cartCount}</span>}
          </Link>
          {token ? <details ref={accountMenu} className="relative hidden sm:block">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm [&::-webkit-details-marker]:hidden">
              <UserRound className="size-5" /><span className="max-w-24 truncate">{user?.full_name || 'Tài khoản'}</span><ChevronDown className="size-3" />
            </summary>
            <div className="absolute right-0 top-full mt-2 w-48 rounded-xl border bg-white p-2 shadow-lg">
              <Link to={accountDestination} onClick={() => { if (accountMenu.current) accountMenu.current.open = false }} className="block rounded-lg p-2 text-sm hover:bg-muted">{accountLabel}</Link>
              <button type="button" onClick={() => void logout()} className="w-full rounded-lg p-2 text-left text-sm hover:bg-muted">Đăng xuất</button>
            </div>
          </details> : <Link to="/login" className="hidden items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold sm:flex"><UserRound className="size-4" />Đăng nhập</Link>}
          <button ref={menuButton} type="button" aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'} aria-expanded={menuOpen} aria-controls="store-mobile-menu"
            onClick={() => setMenuLocation(menuOpen ? null : location.key)} className="grid size-9 place-items-center rounded-lg border xl:hidden">
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {menuOpen && <nav id="store-mobile-menu" aria-label="Menu thu gọn" className="max-h-[60dvh] overflow-y-auto border-t bg-white px-4 py-3 xl:hidden">
        <div className="mx-auto grid max-w-7xl text-sm font-medium">
          <StoreNavigation onNavigate={closeMenu} />
          {canWishlist && <Link to="/account/wishlist" onClick={closeMenu} className="rounded-lg px-3 py-2 hover:bg-secondary">Yêu thích</Link>}
          {token ? <>
            <Link to={accountDestination} onClick={closeMenu} className="rounded-lg px-3 py-2 hover:bg-secondary">{accountLabel}</Link>
            <button type="button" onClick={() => void logout()} className="rounded-lg px-3 py-2 text-left hover:bg-secondary">Đăng xuất</button>
          </> : <Link to="/login" onClick={closeMenu} className="rounded-lg px-3 py-2 hover:bg-secondary">Đăng nhập</Link>}
        </div>
      </nav>}
    </header>
    <Outlet />
    <CompareBar />
    <ChatbotWidget />
    <footer className="mt-12 bg-[#102d24] text-white sm:mt-20">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:py-14 lg:grid-cols-4 lg:px-8">
        <div><Link to="/" className="flex items-center gap-2 text-xl font-black"><Bike />MBIKE</Link>
          <p className="mt-4 max-w-xs text-sm leading-6 text-white/65">Đi xa hơn mỗi ngày. Chọn người bạn đồng hành phù hợp cho từng cung đường.</p></div>
        <div><h3 className="font-semibold">Khám phá</h3><div className="mt-4 grid gap-3 text-sm text-white/65">
          <Link to="/products">Tất cả xe đạp</Link><Link to="/products?type=Road">Xe đạp đường trường</Link><Link to="/products?type=Mountain">Xe địa hình</Link>
        </div></div>
        <div><h3 className="font-semibold">Hỗ trợ khách hàng</h3><div className="mt-4 grid gap-3 text-sm text-white/65">
          <Link to="/faq">Câu hỏi thường gặp</Link><Link to="/policies/warranty">Chính sách bảo hành</Link><Link to="/policies/return-policy">Chính sách đổi trả</Link><Link to="/contact">Liên hệ</Link>
        </div></div>
        <div><h3 className="font-semibold">Tư vấn chọn xe</h3><p className="mt-4 text-sm leading-6 text-white/65">Đội ngũ tư vấn sẵn sàng hỗ trợ bạn tìm chiếc xe phù hợp.</p><p className="mt-3 font-semibold">1900 6868</p></div>
      </div>
      <div className="border-t border-white/10 px-4 py-5 text-center text-xs text-white/50">© 2026 MBike Cycle Studio. Demo storefront sử dụng dữ liệu mẫu.</div>
    </footer>
  </div>
}
