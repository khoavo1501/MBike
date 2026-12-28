import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authFlowService } from '../authFlowService.js'
import AuthShell from '../components/AuthShell.jsx'
import { useAuthStore } from '../../../store/authStore.js'
import { validateRegistration } from '../../../lib/form-validation.js'

export default function RegisterPage() {
  const [loading, setLoading] = useState(false),
    [error, setError] = useState('')
  const navigate = useNavigate(),
    setAuth = useAuthStore((state) => state.setAuth)
  async function submit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    const form = new FormData(event.currentTarget),
      password = form.get('password'),
      confirmation = form.get('password_confirmation')
    const validationErrors = validateRegistration({
      full_name: form.get('full_name'),
      email: form.get('email'),
      phone: form.get('phone'),
      password,
      password_confirmation: confirmation,
    })
    if (Object.keys(validationErrors).length) {
      setError(Object.values(validationErrors)[0])
      setLoading(false)
      return
    }
    try {
      const session = await authFlowService.register({
        full_name: form.get('full_name'),
        email: form.get('email'),
        phone: form.get('phone') || undefined,
        password,
        password_confirmation: confirmation,
      })
      if (!session.token || !session.user || !session.role)
        throw new Error('Backend chưa trả về session hợp lệ.')
      setAuth(session)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Không thể tạo tài khoản lúc này.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <AuthShell
      title="Tạo tài khoản MBike"
      description="Đăng ký để lưu xe yêu thích, theo dõi đơn hàng và nhận tư vấn."
    >
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="grid gap-2 text-sm font-medium">
          Họ và tên
          <input
            name="full_name"
            required
            minLength={2}
            autoComplete="name"
            className="h-11 rounded-xl border px-3 font-normal"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className="h-11 rounded-xl border px-3 font-normal"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Số điện thoại (không bắt buộc)
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            className="h-11 rounded-xl border px-3 font-normal"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Mật khẩu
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
          disabled={loading}
          className="h-11 w-full rounded-xl bg-primary font-semibold text-white disabled:opacity-60"
        >
          {loading ? 'Đang tạo tài khoản…' : 'Đăng ký'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        Đã có tài khoản?{' '}
        <Link to="/login" className="font-semibold text-primary">
          Đăng nhập
        </Link>
      </p>
    </AuthShell>
  )
}
