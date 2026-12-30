import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowDownToLine,
  Bell,
  Bike,
  Boxes,
  Check,
  CircleDollarSign,
  ClipboardList,
  FileText,
  Image,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShieldAlert,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useAuthStore } from '../../../store/authStore.js'
import { authService } from '../../auth/authService.js'

const MENUS = {
  admin: [
    ['Tổng quan', '/admin/dashboard', LayoutDashboard],
    ['Tài khoản nội bộ', '/admin/accounts', Users],
    ['Khách hàng', '/admin/accounts/customers', Users],
    ['Báo cáo vi phạm', '/admin/reports', ShieldAlert],
    ['Audit log', '/admin/audit-logs', Activity],
    ['Thống kê', '/admin/statistics', CircleDollarSign],
    ['Xuất dữ liệu', '/admin/exports', ArrowDownToLine],
  ],
  manager: [
    ['Tổng quan', '/manager/dashboard', LayoutDashboard],
    ['Sản phẩm', '/manager/products', Bike],
    ['Danh mục', '/manager/categories', Boxes],
    ['Thương hiệu', '/manager/brands', Bike],
    ['Đơn hàng', '/manager/orders', ClipboardList],
    ['Duyệt nghiệp vụ', '/manager/special-approvals', Check],
    ['Hoàn tiền', '/manager/refunds', CircleDollarSign],
    ['Kho hàng', '/manager/inventory', Package],
    ['Bán tại quầy (POS)', '/pos', ShoppingCart],
    ['Coupon', '/manager/coupons', FileText],
    ['Banner', '/manager/banners', Image],
    ['Nội dung website', '/manager/content', FileText],
    ['Nhân viên', '/manager/staff', Users],
    ['Đánh giá & Khiếu nại', '/manager/reviews', Activity],
    ['Chatbot & tri thức', '/manager/chat/knowledge', Bell],
    ['Thống kê', '/manager/statistics', CircleDollarSign],
  ],
  staff: [
    ['Tổng quan', '/staff/dashboard', LayoutDashboard],
    ['Đơn hàng', '/staff/orders', ClipboardList],
    ['Kho hàng', '/staff/inventory', Package],
    ['Khiếu nại', '/staff/complaints', Activity],
    ['Chat khách hàng', '/staff/chat', Bell],
    ['Thông báo', '/staff/notifications', Bell],
    ['Bán tại quầy (POS)', '/pos', ShoppingCart],
  ],
}

export default function AccountPortalShell({ title, subtitle, actions, children }) {
  const user = useAuthStore((s) => s.user)
  const role = useAuthStore((s) => s.role)
  const navigate = useNavigate()
  const mobileMenu = useRef(null)
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)')
    const closeOnDesktop = () => { if (desktop.matches) mobileMenu.current?.close() }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  const menu = MENUS[role] || []

  async function logout() {
    mobileMenu.current?.close()
    await authService.logoutAndClear()
    navigate('/internal/login')
  }

  function navigation(inDialog = false) {
    return <nav aria-label="Điều hướng quản trị" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
      {menu.map(([label, to, Icon]) => <NavLink key={to} to={to} end={to === '/admin/accounts'}
        onClick={() => { if (inDialog) mobileMenu.current?.close() }}
        className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive ? 'bg-white/12 font-semibold text-lime-200' : 'text-white/65 hover:bg-white/8 hover:text-white'}`}>
        <Icon className="size-4 shrink-0" />{label}
      </NavLink>)}
    </nav>
  }

  function accountFooter() {
    return <div className="border-t border-white/10 p-4">
      <p className="truncate text-sm font-medium">{user?.full_name || user?.username}</p>
      <p className="mt-1 text-xs capitalize text-white/45">{role}</p>
      <button type="button" onClick={() => void logout()} className="mt-3 flex items-center gap-2 text-sm text-white/70 hover:text-white">
        <LogOut className="size-4" /> Đăng xuất
      </button>
    </div>
  }

  return (
    <div className="min-h-screen bg-muted/50 lg:flex">
      <aside className="hidden w-64 flex-col border-r border-white/10 bg-[#102d24] text-white lg:fixed lg:inset-y-0 lg:flex">
        <div className="flex items-center justify-between px-5 py-5">
          <Link to="/" className="flex items-center gap-2 font-black tracking-wide">
            <span className="grid size-9 place-items-center rounded-xl bg-lime-300 text-[#102d24]">
              <Bike className="size-5" />
            </span>
            MBIKE <span className="text-[10px] font-medium text-white/50">PORTAL</span>
          </Link>
          <Link to="/" className="text-xs text-white/50 hover:text-white">
            Store ↗
          </Link>
        </div>

        <div className="hidden px-5 pb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-white/35 lg:block">
          {role} workspace
        </div>

        {navigation()}
        {accountFooter()}
      </aside>

      <dialog ref={mobileMenu} aria-label="Menu quản trị" onClick={(event) => {
        if (event.target === event.currentTarget) mobileMenu.current?.close()
      }} className="fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-[min(20rem,85vw)] max-w-none overflow-hidden bg-[#102d24] p-0 text-white backdrop:bg-black/50 lg:hidden">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-4 py-4">
            <span className="font-bold">MBIKE PORTAL</span>
            <button type="button" aria-label="Đóng menu" onClick={() => mobileMenu.current?.close()} className="grid size-10 place-items-center rounded-lg hover:bg-white/10"><X className="size-5" /></button>
          </div>
          {navigation(true)}
          <Link to="/" onClick={() => mobileMenu.current?.close()} className="px-6 py-3 text-sm text-white/70">Về cửa hàng ↗</Link>
          {accountFooter()}
        </div>
      </dialog>
      <main className="min-w-0 flex-1 lg:ml-64">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b bg-white px-5 py-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" aria-label="Mở menu quản trị" onClick={() => mobileMenu.current?.showModal()} className="grid size-10 shrink-0 place-items-center rounded-lg border lg:hidden"><Menu className="size-5" /></button>
            <div className="min-w-0">
            <p className="text-xs text-muted-foreground">MBike / {role}</p>
            <h1 className="mt-1 text-xl font-semibold">{title}</h1>
            {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {actions}
            <div className="grid size-10 place-items-center rounded-full bg-secondary font-semibold text-primary">
              {(user?.full_name || user?.username || 'A').slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="mx-auto min-w-0 max-w-7xl p-4 sm:p-6 xl:p-8">{children}</div>
      </main>
    </div>
  )
}
