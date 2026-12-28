import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authFlowService } from '../authFlowService.js'
import AuthShell from '../components/AuthShell.jsx'
import { validatePasswordReset } from '../../../lib/form-validation.js'

export default function ResetPasswordPage() {
  const params = new URLSearchParams(useLocation().search)
  const email = params.get('email') || '',
    resetToken = params.get('reset_token') || ''
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(false)
  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget),
      password = form.get('password'),
      confirmation = form.get('password_confirmation')
    setError('')
    const validationErrors = validatePasswordReset({ password, password_confirmation: confirmation })
    if (Object.keys(validationErrors).length) {
      setError(Object.values(validationErrors)[0])
      return
    }
    setLoading(true)
    try {
      await authFlowService.resetPassword(email, resetToken, password, confirmation)
      setSuccess(true)
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Không thể đặt lại mật khẩu.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell
      title="Đặt lại mật khẩu"
      description={`Tạo mật khẩu mới cho ${email || 'tài khoản của bạn'}.`}
    >
      {success ? (
        <div role="status" className="mt-6 rounded-xl bg-emerald-50 p-5 text-center">
          <p className="font-semibold text-emerald-900">Đặt lại mật khẩu thành công.</p>
          <button onClick={() => navigate('/login')} className="mt-4 font-semibold text-primary">
            Đăng nhập
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="grid gap-2 text-sm font-medium">
            Mật khẩu mới
            <input
              name="password"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              className="h-11 rounded-xl border px-3 font-normal"
            />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Xác nhận mật khẩu
            <input
              name="password_confirmation"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              className="h-11 rounded-xl border px-3 font-normal"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            disabled={loading || !email || !resetToken}
            className="h-11 w-full rounded-xl bg-primary font-semibold text-white disabled:opacity-60"
          >
            {loading ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
          </button>
          <p className="text-center text-sm">
            <Link to="/forgot-password" className="text-primary">
              Yêu cầu mã mới
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  )
}
