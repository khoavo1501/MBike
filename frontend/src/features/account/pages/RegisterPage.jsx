import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import SocialLoginButtons from '../components/SocialLoginButtons.jsx'
import '../styles/account.css'

export default function RegisterPage() {
  const setAuth = useAuthStore((s) => s.setAuth)
  const navigate = useNavigate()

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    password_confirmation: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (form.password !== form.password_confirmation) {
      setError('Xác nhận mật khẩu không khớp.')
      return
    }

    setLoading(true)
    try {
      const response = await accountApi.register({
        full_name: form.full_name,
        email: form.email,
        phone: form.phone || undefined,
        password: form.password,
        password_confirmation: form.password_confirmation,
      })
      const payload = response?.data ?? response

      setAuth({
        token: payload.token,
        user: payload.user,
        role: payload.user?.role || 'customer',
      })

      navigate('/verify-email', {
        replace: true,
        state: {
          email: payload.user?.email || form.email,
          notice: 'Đăng ký thành công! Vui lòng nhập mã OTP 6 chữ số đã gửi tới email của bạn.',
        },
      })
    } catch (err) {
      setError(extractApiError(err, 'Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="card stack account-card">
      <div>
        <h1>Đăng ký tài khoản</h1>
        <p className="muted">Tạo tài khoản khách hàng để mua sắm và theo dõi đơn hàng.</p>
      </div>

      {error && <div className="account-alert account-alert--error">{error}</div>}

      <form className="stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>Họ và tên</span>
          <input
            type="text"
            value={form.full_name}
            onChange={handleChange('full_name')}
            placeholder="Nguyễn Văn A"
            required
            minLength={2}
            autoComplete="name"
          />
        </label>

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            value={form.email}
            onChange={handleChange('email')}
            placeholder="ban@example.com"
            required
            autoComplete="email"
          />
        </label>

        <label className="field">
          <span>Số điện thoại (không bắt buộc)</span>
          <input
            type="tel"
            value={form.phone}
            onChange={handleChange('phone')}
            placeholder="0912345678"
            autoComplete="tel"
          />
        </label>

        <label className="field">
          <span>Mật khẩu (tối thiểu 8 ký tự)</span>
          <input
            type="password"
            value={form.password}
            onChange={handleChange('password')}
            placeholder="Nhập mật khẩu"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>

        <label className="field">
          <span>Xác nhận mật khẩu</span>
          <input
            type="password"
            value={form.password_confirmation}
            onChange={handleChange('password_confirmation')}
            placeholder="Nhập lại mật khẩu"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>

        <button className="btn primary btn--full" type="submit" disabled={loading}>
          {loading ? 'Đang tạo tài khoản...' : 'Đăng ký'}
        </button>
      </form>

      <SocialLoginButtons />

      <p className="muted">
        Đã có tài khoản?{' '}
        <Link to="/login" className="account-link">
          Đăng nhập
        </Link>
      </p>
    </section>
  )
}
