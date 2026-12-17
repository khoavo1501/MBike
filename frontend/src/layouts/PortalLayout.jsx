import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore.js'

const MENUS = {
  admin: [
    { to: '/admin', label: 'Tổng quan', end: true },
    { to: '/admin/accounts', label: 'Tài khoản' },
    { to: '/admin/reports', label: 'Báo cáo vi phạm' },
    { to: '/admin/audit-logs', label: 'Audit log' },
  ],
  manager: [
    { to: '/manager', label: 'Tổng quan', end: true },
    { to: '/manager/orders', label: 'Đơn đặc biệt' },
    { to: '/manager/products', label: 'Sản phẩm' },
    { to: '/manager/inventory', label: 'Kho' },
    { to: '/manager/coupons', label: 'Coupon & Banner' },
    { to: '/manager/knowledge', label: 'Kho tri thức' },
  ],
  staff: [
    { to: '/staff', label: 'Tổng quan', end: true },
    { to: '/staff/orders', label: 'Xử lý đơn' },
    { to: '/staff/inventory', label: 'Kho' },
    { to: '/staff/complaints', label: 'Khiếu nại' },
    { to: '/staff/chat', label: 'Chat khách' },
    { to: '/pos', label: 'Bán tại quầy (POS)' },
  ],
}

const ROLE_LABEL = {
  admin: 'Admin',
  manager: 'Manager',
  staff: 'Staff',
}

export default function PortalLayout() {
  const role = useAuthStore((s) => s.role)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()
  const menu = MENUS[role] || []

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="portal-shell">
      <aside className="sidebar">
        <Link to="/" className="brand">
          MBike
        </Link>
        <span className="badge">{ROLE_LABEL[role] || role}</span>
        <nav className="nav vertical">
          {menu.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="muted">{user?.full_name || user?.username}</span>
          <button type="button" className="btn" onClick={handleLogout}>
            Đăng xuất
          </button>
        </div>
      </aside>
      <main className="page portal-page">
        <Outlet />
      </main>
    </div>
  )
}
