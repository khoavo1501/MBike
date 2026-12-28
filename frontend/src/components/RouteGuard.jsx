import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '../store/authStore.js'

/**
 * Bảo vệ route theo đăng nhập và vai trò.
 * roles: mảng vai trò được phép, ví dụ ['admin', 'manager'].
 */
export default function RouteGuard({ roles }) {
  const token = useAuthStore((s) => s.token)
  const role = useAuthStore((s) => s.role)
  const location = useLocation()

  if (!token) {
    const internal = /^\/(admin|manager|staff|pos)/.test(location.pathname)
    return (
      <Navigate
        to={internal ? '/internal/login' : '/login'}
        replace
        state={{
          from: internal
            ? location.pathname
            : `${location.pathname}${location.search}${location.hash}`,
        }}
      />
    )
  }

  if (roles && !roles.includes(role)) {
    return <Navigate to="/403" replace />
  }

  return <Outlet />
}
