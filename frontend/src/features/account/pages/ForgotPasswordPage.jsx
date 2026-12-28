import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { accountApi, extractApiError } from '../api/accountApi.js'
import '../styles/account.css'

export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSendOtp = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)

    try {
      const response = await accountApi.forgotPassword({ email })
      setNotice(response?.message || 'Mã OTP đã được gửi. Vui lòng kiểm tra email.')
      setStep(2)
    } catch (err) {
      setError(extractApiError(err, 'Không thể gửi mã OTP.'))
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtp = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)

    try {
      const response = await accountApi.verifyOtp({ email, otp })
      setResetToken(response?.data?.reset_token || '')
      setNotice('Xác thực OTP thành công. Hãy đặt mật khẩu mới.')
      setStep(3)
    } catch (err) {
      setError(extractApiError(err, 'Mã OTP không chính xác hoặc đã hết hạn.'))
    } finally {
      setLoading(false)
    }
  }

  const handleResetPassword = async (event) => {
    event.preventDefault()
    setError('')

    if (password !== passwordConfirmation) {
      setError('Xác nhận mật khẩu không khớp.')
      return
    }

    setLoading(true)
    try {
      await accountApi.resetPassword({
        email,
        reset_token: resetToken,
        password,
        password_confirmation: passwordConfirmation,
      })

      navigate('/login', {
        replace: true,
        state: { notice: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập ngay.' },
      })
    } catch (err) {
      setError(extractApiError(err, 'Không thể đặt lại mật khẩu.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="card stack account-card">
      <div>
        <h1>Quên mật khẩu</h1>
        <p className="muted">Khôi phục mật khẩu tài khoản khách hàng bằng mã OTP qua email.</p>
      </div>

      <div className="account-steps">
        <span className={`account-step ${step === 1 ? 'account-step--active' : ''}`}>1. Nhập email</span>
        <span className={`account-step ${step === 2 ? 'account-step--active' : ''}`}>2. Xác thực OTP</span>
        <span className={`account-step ${step === 3 ? 'account-step--active' : ''}`}>3. Mật khẩu mới</span>
      </div>

      {notice && <div className="account-alert account-alert--success">{notice}</div>}
      {error && <div className="account-alert account-alert--error">{error}</div>}

      {step === 1 && (
        <form className="stack" onSubmit={handleSendOtp}>
          <label className="field">
            <span>Email đã đăng ký</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              required
              autoComplete="email"
            />
          </label>
          <button className="btn primary btn--full" type="submit" disabled={loading}>
            {loading ? 'Đang gửi mã OTP...' : 'Gửi mã OTP'}
          </button>
        </form>
      )}

      {step === 2 && (
        <form className="stack" onSubmit={handleVerifyOtp}>
          <label className="field">
            <span>Mã OTP (6 chữ số)</span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              required
            />
          </label>
          <button className="btn primary btn--full" type="submit" disabled={loading}>
            {loading ? 'Đang kiểm tra...' : 'Xác thực OTP'}
          </button>
          <button type="button" className="btn" onClick={() => setStep(1)}>
            Đổi email / gửi lại mã
          </button>
        </form>
      )}

      {step === 3 && (
        <form className="stack" onSubmit={handleResetPassword}>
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
            {loading ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
          </button>
        </form>
      )}

      <Link to="/login" className="account-link">
        Quay lại trang đăng nhập
      </Link>
    </section>
  )
}
