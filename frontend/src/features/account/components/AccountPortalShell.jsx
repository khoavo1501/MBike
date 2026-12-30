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
  Package,
  ShieldAlert,
  ShoppingCart,
  Users,
} from 'lucide-react'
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
    ['Hồ sơ & bảo mật', '/admin/profile', Users],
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
    ['Hồ sơ & bảo mật', '/manager/profile', Users],
  ],
  staff: [
    ['Tổng quan', '/staff/dashboard', LayoutDashboard],
    ['Đơn hàng', '/staff/orders', ClipboardList],
    ['Kho hàng', '/staff/inventory', Package],
    ['Khiếu nại', '/staff/complaints', Activity],
    ['Chat khách hàng', '/staff/chat', Bell],
    ['Thông báo', '/staff/notifications', Bell],
    ['Bán tại quầy (POS)', '/pos', ShoppingCart],
    ['Hồ sơ & bảo mật', '/staff/profile', Users],
  ],
}

export default function AccountPortalShell({ title, subtitle, actions, children }) {
  const user = useAuthStore((s) => s.user)
  const role = useAuthStore((s) => s.role)
  const navigate = useNavigate()

  const menu = MENUS[role] || []

  return (
    <div className="min-h-screen bg-muted/50 lg:flex">
      <aside className="flex w-full flex-col border-b bg-[#102d24] text-white lg:fixed lg:inset-y-0 lg:w-64 lg:border-b-0 lg:border-r lg:border-white/10">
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

        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {menu.map(([label, to, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin/accounts'}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                  isActive
                    ? 'bg-white/12 font-semibold text-lime-200'
                    : 'text-white/65 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <Icon className="size-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden border-t border-white/10 p-4 lg:block">
          <p className="truncate text-sm font-medium">{user?.full_name || user?.username}</p>
          <p className="mt-1 text-xs capitalize text-white/45">{role}</p>
          <button
            type="button"
            onClick={async () => {
              await authService.logoutAndClear()
              navigate('/internal/login')
            }}
            className="mt-3 flex items-center gap-2 text-xs text-white/60 hover:text-white"
          >
            <LogOut className="size-3.5" />
            Đăng xuất
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 lg:ml-64">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b bg-white px-5 py-4 sm:px-8">
          <div>
            <p className="text-xs text-muted-foreground">MBike / {role}</p>
            <h1 className="mt-1 text-xl font-semibold">{title}</h1>
            {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-3">
            {actions}
            <div className="grid size-10 place-items-center rounded-full bg-secondary font-semibold text-primary">
              {(user?.full_name || user?.username || 'A').slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-7xl p-5 sm:p-8">{children}</div>
      </main>
    </div>
  )
}
