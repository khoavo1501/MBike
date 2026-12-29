import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  Bell,
  Bike,
  Boxes,
  Check,
  CircleDollarSign,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Package,
  Plus,
  Search,
  ShieldAlert,
  ShoppingCart,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { useAuthStore } from '../store/authStore.js'
import { mockRepository } from '../services/mock/repository.js'
import { products } from '../data/products.js'
import { authService } from '../features/auth/authService.js'
import OperationsWorkspacePage from '../features/operations/pages/OperationsWorkspacePage.jsx'
const paths = {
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
    ['Banner', '/manager/banners', FileText],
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
const labels = {
  dashboard: 'Tổng quan',
  accounts: 'Tài khoản nhân viên',
  customers: 'Khách hàng',
  reports: 'Báo cáo vi phạm',
  products: 'Quản lý sản phẩm',
  categories: 'Danh mục xe',
  brands: 'Thương hiệu',
  orders: 'Quản lý đơn hàng',
  'special-approvals': 'Yêu cầu chờ duyệt',
  refunds: 'Yêu cầu hoàn tiền',
  inventory: 'Quản lý kho',
  adjustments: 'Điều chỉnh tồn kho',
  coupons: 'Khuyến mãi',
  banners: 'Banner',
  content: 'Nội dung website',
  staff: 'Tài khoản nhân viên',
  reviews: 'Đánh giá sản phẩm',
  complaints: 'Khiếu nại khách hàng',
  knowledge: 'Kho tri thức chatbot',
  unanswered: 'Câu hỏi chưa trả lời',
  logs: 'Lịch sử hội thoại',
  statistics: 'Thống kê kinh doanh',
  exports: 'Xuất dữ liệu',
  notifications: 'Thông báo',
  profile: 'Hồ sơ cá nhân',
  receipt: 'Phiếu nhập kho',
  issues: 'Phiếu xuất kho',
  chat: 'Hỗ trợ khách hàng',
  pos: 'Bán hàng tại quầy',
}
const money = (n) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(n)
export default function PortalPage() {
  const role = useAuthStore((s) => s.role),
    user = useAuthStore((s) => s.user),
    navigate = useNavigate(),
    [notice, setNotice] = useState(''),
    [query, setQuery] = useState('')
  const menu = paths[role] || [],
    segments = location.pathname.split('/').filter(Boolean),
    resource = segments.at(-1),
    isDashboard = resource === 'dashboard' || segments.length === 1,
    title = labels[resource] || resource?.replaceAll('-', ' '),
    orders = mockRepository.getOrders(),
    list =
      resource === 'products'
        ? products
        : resource === 'orders'
          ? orders
          : resource === 'inventory'
            ? products.slice(0, 9)
            : resource === 'accounts' || resource === 'staff'
              ? [
                  { id: 'ad001', name: 'Nguyễn Minh Anh', role: 'Admin', status: 'Hoạt động' },
                  { id: 'mg001', name: 'Trần Quốc Huy', role: 'Manager', status: 'Hoạt động' },
                  { id: 'st001', name: 'Lê Thu Hà', role: 'Staff', status: 'Hoạt động' },
                ]
              : resource === 'customers'
                ? [
                    {
                      id: 'customer@example.com',
                      name: 'Khách hàng MBike',
                      role: 'Customer',
                      status: 'Hoạt động',
                    },
                  ]
                : []
  const notify = (text) => {
    setNotice(text)
    setTimeout(() => setNotice(''), 2800)
  }
  const visible = list.filter((x) => JSON.stringify(x).toLowerCase().includes(query.toLowerCase()))
  const metrics =
    role === 'admin'
      ? [
          ['Tài khoản nhân viên', '12', Users],
          ['Khách hàng', '1,284', Users],
          ['Báo cáo cần xử lý', '3', ShieldAlert],
          ['Audit hôm nay', '48', Activity],
        ]
      : role === 'manager'
        ? [
            ['Doanh thu tháng', money(428500000), CircleDollarSign],
            ['Đơn hàng mới', orders.length + 18, ClipboardList],
            ['Sản phẩm đang bán', products.length, Bike],
            ['Sắp hết hàng', '4', Boxes],
          ]
        : [
            ['Đơn chờ xử lý', orders.length + 8, ClipboardList],
            ['Đơn đang giao', '16', TruckIcon],
            ['Sản phẩm trong kho', products.length, Boxes],
            ['Thông báo mới', '3', Bell],
          ]
  return resource === 'orders' || resource === 'inventory' ? (
    <OperationsWorkspacePage resource={resource} role={role} />
  ) : (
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
        <div className="hidden px-5 pb-3 text-[10px] font-bold uppercase tracking-[.2em] text-white/35 lg:block">
          {role} workspace
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {menu.map(([label, to, Icon]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                'flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ' +
                (isActive
                  ? 'bg-white/12 font-semibold text-lime-200'
                  : 'text-white/65 hover:bg-white/8 hover:text-white')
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
        <header className="flex items-center justify-between border-b bg-white px-5 py-4 sm:px-8">
          <div>
            <p className="text-xs text-muted-foreground">MBike / {role}</p>
            <h1 className="mt-1 text-xl font-semibold capitalize">{title}</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-right sm:block">
              <span className="block text-sm font-medium">{user?.full_name || user?.username}</span>
              <span className="text-xs capitalize text-muted-foreground">{role}</span>
            </span>
            <div className="grid size-10 place-items-center rounded-full bg-secondary font-semibold text-primary">
              {(user?.full_name || 'M').slice(0, 1)}
            </div>
          </div>
        </header>
        <div className="mx-auto max-w-7xl p-5 sm:p-8">
          {notice && (
            <div
              role="status"
              className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              <Check className="size-4" />
              {notice}
            </div>
          )}
          {isDashboard ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Dữ liệu demo hôm nay</p>
                  <h2 className="mt-1 text-2xl font-semibold">
                    Xin chào, {user?.full_name?.split(' ').at(-1) || 'bạn'}{' '}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Đây là tình hình vận hành MBike hôm nay.
                  </p>
                </div>
                <button
                  onClick={() => notify('Đã cập nhật dữ liệu demo.')}
                  className="rounded-xl border bg-white px-4 py-2 text-sm font-medium"
                >
                  Làm mới dữ liệu
                </button>
              </div>
              <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {metrics.map(([label, value, Icon], i) => (
                  <article key={label} className="rounded-2xl border bg-white p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">{label}</span>
                      <span className="grid size-9 place-items-center rounded-xl bg-secondary text-primary">
                        <Icon className="size-4" />
                      </span>
                    </div>
                    <p className="mt-4 text-2xl font-semibold">{value}</p>
                    <p className="mt-2 text-xs text-emerald-700">
                      {i === 0 ? '↑ 12.8% so với tháng trước' : 'Cập nhật vừa xong'}
                    </p>
                  </article>
                ))}
              </div>
              <div className="mt-6 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
                <section className="rounded-2xl border bg-white p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold">Hoạt động gần đây</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Các cập nhật mới trong hệ thống
                      </p>
                    </div>
                    <Activity className="size-4 text-primary" />
                  </div>
                  <div className="mt-5 divide-y">
                    {[
                      ['Đơn hàng mới được tạo', 'Đơn online · đang chờ xác nhận', '8 phút trước'],
                      ['Tồn kho được cập nhật', 'Trek Domane AL 2 · +4 xe', '32 phút trước'],
                      ['Yêu cầu hỗ trợ mới', 'Khách hàng cần tư vấn size', '1 giờ trước'],
                      ['Báo cáo doanh thu', 'Dữ liệu tháng hiện tại', 'Hôm nay'],
                    ].map(([h, d, t]) => (
                      <div key={h} className="flex items-start gap-3 py-4">
                        <span className="mt-1 size-2 rounded-full bg-primary" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{h}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{d}</p>
                        </div>
                        <span className="text-xs text-muted-foreground">{t}</span>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="rounded-2xl border bg-white p-5">
                  <h3 className="font-semibold">Truy cập nhanh</h3>
                  <div className="mt-4 grid gap-2">
                    {menu.slice(1, 5).map(([label, to, Icon]) => (
                      <Link
                        key={to}
                        to={to}
                        className="flex items-center justify-between rounded-xl border p-3 text-sm hover:border-primary hover:bg-secondary/40"
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="size-4 text-primary" />
                          {label}
                        </span>
                        <ArrowRight className="size-4 text-muted-foreground" />
                      </Link>
                    ))}
                  </div>
                </section>
              </div>
            </>
          ) : (
            <section className="overflow-hidden rounded-2xl border bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
                <div>
                  <h2 className="font-semibold">{title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Dữ liệu demo · lưu cục bộ cho phiên làm việc
                  </p>
                </div>
                <div className="flex gap-2">
                  {[
                    'products',
                    'categories',
                    'brands',
                    'staff',
                    'accounts',
                    'coupons',
                    'banners',
                  ].includes(resource) &&
                    role !== 'staff' && (
                      <button
                        onClick={() => notify('Biểu mẫu tạo mới sẽ được lưu trong mock service.')}
                        className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
                      >
                        <Plus className="size-4" />
                        Tạo mới
                      </button>
                    )}
                  <button
                    onClick={() => notify('Đã tạo bản xuất CSV demo.')}
                    className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium"
                  >
                    <ArrowDownToLine className="size-4" />
                    Xuất
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-b p-4">
                <label className="flex min-w-56 flex-1 items-center gap-2 rounded-lg border px-3">
                  <Search className="size-4 text-muted-foreground" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm kiếm..."
                    className="h-9 w-full text-sm outline-none"
                  />
                </label>
                <select className="h-10 rounded-lg border bg-white px-3 text-sm">
                  <option>Tất cả trạng thái</option>
                  <option>Hoạt động</option>
                  <option>Chờ xử lý</option>
                </select>
              </div>
              {visible.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-sm">
                    <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-5 py-3">Mã / Sản phẩm</th>
                        <th className="px-5 py-3">Thông tin</th>
                        <th className="px-5 py-3">Trạng thái</th>
                        <th className="px-5 py-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {visible.map((item, i) => (
                        <tr key={item.id || item.slug || i} className="hover:bg-muted/30">
                          <td className="px-5 py-4 font-medium">
                            {item.id || item.name || item.title}
                          </td>
                          <td className="px-5 py-4 text-muted-foreground">
                            {item.price
                              ? money(item.price)
                              : item.role || item.brand || item.total
                                ? money(item.total)
                                : item.name || item.status || '—'}
                          </td>
                          <td className="px-5 py-4">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                              {item.status || 'Đang hoạt động'}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="inline-flex gap-2">
                              {resource === 'orders' && role !== 'admin' && (
                                <>
                                  <button
                                    onClick={() => notify('Đã cập nhật trạng thái đơn demo.')}
                                    className="rounded-lg border px-3 py-1.5 text-xs"
                                  >
                                    Xác nhận
                                  </button>
                                  {role === 'manager' && (
                                    <button
                                      onClick={() => notify('Đã ghi nhận quyết định duyệt demo.')}
                                      className="rounded-lg bg-primary px-3 py-1.5 text-xs text-white"
                                    >
                                      Duyệt
                                    </button>
                                  )}
                                </>
                              )}
                              {resource === 'inventory' && (
                                <button
                                  onClick={() => notify('Phiếu kho demo đã được ghi nhận.')}
                                  className="rounded-lg border px-3 py-1.5 text-xs"
                                >
                                  Nhập kho
                                </button>
                              )}
                              <button
                                onClick={() => notify('Đã mở chi tiết bản ghi demo.')}
                                className="rounded-lg border px-3 py-1.5 text-xs"
                              >
                                Chi tiết
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-12 text-center">
                  <FileText className="mx-auto size-9 text-muted-foreground" />
                  <p className="mt-3 font-semibold">Chưa có dữ liệu</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Các thao tác trong khu vực này đang dùng mock data.
                  </p>
                </div>
              )}
              <div className="flex items-center justify-between border-t px-5 py-4 text-xs text-muted-foreground">
                <span>{visible.length} bản ghi</span>
                <span>Trang 1 / 1</span>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
function TruckIcon(props) {
  return <Package {...props} />
}
