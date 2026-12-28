import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import '../styles/account.css'

function getPortalHomeByRole(role) {
  if (role === 'admin') return '/admin/dashboard'
  if (role === 'manager') return '/manager/dashboard'
  if (role === 'staff') return '/staff/dashboard'
  return '/'
}

export default function InternalLoginPage() {
  const setAuth = useAuthStore((s) => s.setAuth)
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await accountApi.internalLogin({ username, password })
      const payload = response?.data ?? response
      const role = payload.user?.role || null

      setAuth({
        token: payload.token,
        user: payload.user,
        role,
      })

      if (payload.user?.must_change_password) {
        navigate('/internal/change-password', { replace: true })
        return
      }

      navigate(getPortalHomeByRole(role), { replace: true })
    } catch (err) {
      setError(extractApiError(err, 'Đăng nhập nội bộ thất bại. Vui lòng kiểm tra lại.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="card stack account-card">
      <div>
        <span className="badge">Cổng nội bộ</span>
        <h1>Đăng nhập nhân viên</h1>
        <p className="muted">Dành cho Admin, Manager và Staff (ví dụ: ad001, mg001, st001).</p>
      </div>

      {error && <div className="account-alert account-alert--error">{error}</div>}

      <form className="stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>Tên đăng nhập</span>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="ad001"
            required
            autoComplete="username"
          />
        </label>

        <label className="field">
          <span>Mật khẩu</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nhập mật khẩu"
            required
            autoComplete="current-password"
          />
        </label>

        <button className="btn primary btn--full" type="submit" disabled={loading}>
          {loading ? 'Đang đăng nhập...' : 'Đăng nhập cổng nội bộ'}
        </button>
      </form>

      <div className="account-links">
        <Link to="/login" className="account-link">
          Đăng nhập khách hàng
        </Link>
        <span className="muted">Quên mật khẩu? Liên hệ cấp trên đặt lại.</span>
      </div>
    </section>
  )
}
