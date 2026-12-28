import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import '../styles/account.css'

function getPortalHomeByRole(role) {
  if (role === 'admin') return '/admin/dashboard'
  if (role === 'manager') return '/manager/dashboard'
  if (role === 'staff') return '/staff/dashboard'
  return '/'
}

export default function InternalChangePasswordPage() {
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const role = useAuthStore((s) => s.role)
  const setAuth = useAuthStore((s) => s.setAuth)
  const logout = useAuthStore((s) => s.logout)
  const navigate = useNavigate()

  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (password !== passwordConfirmation) {
      setError('Xác nhận mật khẩu mới không khớp.')
      return
    }

    setLoading(true)
    try {
      await accountApi.internalChangePassword({
        current_password: currentPassword,
        password,
        password_confirmation: passwordConfirmation,
      })

      setAuth({
        token,
        role,
        user: user ? { ...user, must_change_password: false } : user,
      })

      navigate(getPortalHomeByRole(role), { replace: true })
    } catch (err) {
      setError(extractApiError(err, 'Không thể đổi mật khẩu. Vui lòng thử lại.'))
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    try {
      await accountApi.internalLogout()
    } catch {
      // ignore logout error
    } finally {
      logout()
      navigate('/internal/login', { replace: true })
    }
  }

  return (
    <section className="card stack account-card">
      <div>
        <span className="badge">{role || 'internal'}</span>
        <h1>Đổi mật khẩu tài khoản nội bộ</h1>
        {user?.must_change_password ? (
          <div className="account-alert account-alert--warning">
            Đây là lần đăng nhập đầu tiên (hoặc mật khẩu vừa được đặt lại). Bạn bắt buộc phải đổi
            mật khẩu mới trước khi sử dụng hệ thống.
          </div>
        ) : (
          <p className="muted">Cập nhật mật khẩu mới cho tài khoản {user?.username}.</p>
        )}
      </div>

      {error && <div className="account-alert account-alert--error">{error}</div>}

      <form className="stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>Mật khẩu hiện tại / mật khẩu tạm</span>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </label>

        <label className="field">
          <span>Mật khẩu mới (tối thiểu 8 ký tự)</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>

        <label className="field">
          <span>Xác nhận mật khẩu mới</span>
          <input
            type="password"
            value={passwordConfirmation}
            onChange={(e) => setPasswordConfirmation(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>

        <button className="btn primary btn--full" type="submit" disabled={loading}>
          {loading ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
        </button>
      </form>

      <button type="button" className="btn" onClick={handleLogout}>
        Đăng xuất
      </button>
    </section>
  )
}
