import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authFlowService } from '../authFlowService.js'
import AuthShell from '../components/AuthShell.jsx'

export default function VerifyOtpPage() {
  const email = new URLSearchParams(useLocation().search).get('email') || ''
  const isMock = import.meta.env.VITE_DATA_SOURCE === 'mock'
  const navigate = useNavigate()
  const [otp, setOtp] = useState(''),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const resetToken = await authFlowService.verifyOtp(email, otp)
      if (!resetToken) throw new Error('Backend không trả về reset token hợp lệ.')
      navigate(
        `/reset-password?email=${encodeURIComponent(email)}&reset_token=${encodeURIComponent(resetToken)}`,
      )
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Xác minh thất bại.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell
      title="Xác minh mã OTP"
      description={`Nhập mã đã gửi đến ${email || 'email của bạn'} để đặt lại mật khẩu.${isMock ? ' Mã demo: 123456.' : ''}`}
    >
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="grid gap-2 text-sm font-medium">
          Mã OTP
          <input
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={otp}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
            className="h-12 rounded-xl border px-4 text-center text-xl tracking-[.4em]"
            placeholder="••••••"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <button
          disabled={loading}
          className="h-11 w-full rounded-xl bg-primary font-semibold text-white disabled:opacity-60"
        >
          {loading ? 'Đang xác minh…' : 'Xác minh'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm">
        <Link to="/login" className="text-primary">
          Quay lại đăng nhập
        </Link>
      </p>
    </AuthShell>
  )
}
