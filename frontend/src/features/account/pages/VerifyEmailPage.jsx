import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import '../styles/account.css'

export default function VerifyEmailPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const currentUser = useAuthStore((s) => s.user)
  const token = useAuthStore((s) => s.token)
  const setAuth = useAuthStore((s) => s.setAuth)

  const [email, setEmail] = useState(location.state?.email || currentUser?.email || '')
  const [code, setCode] = useState('')
  const [notice, setNotice] = useState(location.state?.notice || '')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)

  const handleVerify = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)

    try {
      const response = await accountApi.verifyEmail({ email, code })
      const updatedUser = response?.data

      if (token && updatedUser) {
        setAuth({
          token,
          user: updatedUser,
          role: updatedUser.role || 'customer',
        })
      }

      navigate(token ? '/account/profile' : '/login', {
        replace: true,
        state: { notice: 'Xác thực email thành công!' },
      })
    } catch (err) {
      setError(extractApiError(err, 'Mã xác thực không hợp lệ hoặc đã hết hạn.'))
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (!email) {
      setError('Vui lòng nhập email để gửi lại mã xác thực.')
      return
    }

    setError('')
    setNotice('')
    setResending(true)

    try {
      const response = await accountApi.resendVerification({ email })
      setNotice(response?.message || 'Đã gửi lại mã xác thực. Vui lòng kiểm tra hộp thư.')
    } catch (err) {
      setError(extractApiError(err, 'Không thể gửi lại mã xác thực.'))
    } finally {
      setResending(false)
    }
  }

  return (
    <section className="card stack account-card">
      <div>
        <h1>Xác thực email</h1>
        <p className="muted">Nhập mã OTP 6 chữ số đã được gửi tới hộp thư của bạn.</p>
      </div>

      {notice && <div className="account-alert account-alert--success">{notice}</div>}
      {error && <div className="account-alert account-alert--error">{error}</div>}

      <form className="stack" onSubmit={handleVerify}>
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>

        <label className="field">
          <span>Mã xác thực (6 chữ số)</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="123456"
            required
          />
        </label>

        <button className="btn primary btn--full" type="submit" disabled={loading}>
          {loading ? 'Đang xác thực...' : 'Xác thực email'}
        </button>
      </form>

      <div className="account-links">
        <button type="button" className="btn" onClick={handleResend} disabled={resending}>
          {resending ? 'Đang gửi...' : 'Gửi lại mã'}
        </button>
        <Link to={token ? '/account/profile' : '/login'} className="account-link">
          {token ? 'Về trang hồ sơ' : 'Quay lại đăng nhập'}
        </Link>
      </div>
    </section>
  )
}
