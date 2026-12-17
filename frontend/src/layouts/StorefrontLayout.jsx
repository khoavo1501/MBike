import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuthStore } from '../store/authStore.js'

export default function StorefrontLayout() {
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="brand">
          MBike
        </Link>
        <nav className="nav">
          <NavLink to="/" end>
            Trang chủ
          </NavLink>
          <NavLink to="/products">Sản phẩm</NavLink>
        </nav>
        <div className="nav-actions">
          {token ? (
            <>
              <span className="muted">{user?.full_name || user?.email || 'Tài khoản'}</span>
              <button type="button" className="btn" onClick={logout}>
                Đăng xuất
              </button>
            </>
          ) : (
            <Link className="btn" to="/login">
              Đăng nhập
            </Link>
          )}
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  )
}
