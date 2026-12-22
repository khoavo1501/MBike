import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authFlowService } from '../authFlowService.js'
import AuthShell from '../components/AuthShell.jsx'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  async function submit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      await authFlowService.requestPasswordReset(email)
      navigate(`/verify-otp?email=${encodeURIComponent(email)}`)
    } catch (err) {
      setError(
        err.response?.data?.message || err.message || 'Không gửi được yêu cầu. Vui lòng thử lại.',
      )
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell
      title="Quên mật khẩu?"
      description="Nhập email tài khoản để nhận mã xác minh đặt lại mật khẩu."
    >
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="grid gap-2 text-sm font-medium">
          Email
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-11 rounded-xl border px-3 font-normal"
            placeholder="you@example.com"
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
          {loading ? 'Đang gửi…' : 'Gửi yêu cầu đặt lại mật khẩu'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm">
        <Link to="/login" className="font-semibold text-primary">
          Quay lại đăng nhập
        </Link>
      </p>
    </AuthShell>
  )
}
