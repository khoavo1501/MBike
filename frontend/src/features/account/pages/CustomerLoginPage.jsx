import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore.js'
import { cartService } from '../../../services/cartService.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import SocialLoginButtons from '../components/SocialLoginButtons.jsx'
import '../styles/account.css'

export default function CustomerLoginPage() {
  const setAuth = useAuthStore((s) => s.setAuth)
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from || '/'
  const notice = location.state?.notice || ''

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await accountApi.login({ email, password })
      const payload = response?.data ?? response

      setAuth({
        token: payload.token,
        user: payload.user,
        role: payload.user?.role || 'customer',
      })

      try {
        await cartService.mergeGuestCart()
      } catch (mergeError) {
        console.error('Guest cart merge failed; the local cart was kept.', mergeError)
      }

      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(extractApiError(err, 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="card stack account-card">
      <div>
        <h1>Đăng nhập</h1>
        <p className="muted">Chào mừng bạn quay lại MBike.</p>
      </div>

      {notice && <div className="account-alert account-alert--success">{notice}</div>}
      {error && <div className="account-alert account-alert--error">{error}</div>}

      <form className="stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ban@example.com"
            required
            autoComplete="email"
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

        <div className="account-links">
          <Link to="/forgot-password" className="account-link">
            Quên mật khẩu?
          </Link>
          <Link to="/verify-email" className="account-link">
            Xác thực email
          </Link>
        </div>

        <button className="btn primary btn--full" type="submit" disabled={loading}>
          {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>

      <SocialLoginButtons />

      <div className="account-links">
        <span className="muted">
          Chưa có tài khoản?{' '}
          <Link to="/register" className="account-link">
            Đăng ký ngay
          </Link>
        </span>
        <Link to="/internal/login" className="account-link">
          Cổng nội bộ
        </Link>
      </div>
    </section>
  )
}
