import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Bike, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import { authService } from '../authService.js'
import { authFlowService } from '../authFlowService.js'

const demoAccounts = [
  { label: 'Admin', id: 'ad001', password: 'Admin123!', internal: true },
  { label: 'Manager', id: 'mg001', password: 'Demo@123', internal: true },
  { label: 'Staff', id: 'st001', password: 'Demo@123', internal: true },
  { label: 'Khách hàng', id: 'customer@mbike.local', password: 'Password123!', internal: false },
]

const defaultRouteByRole = {
  admin: '/admin/dashboard',
  manager: '/manager/dashboard',
  staff: '/staff/dashboard',
  customer: '/',
}

function canReturnTo(role, path) {
  if (!path || path === '/403') return false
  if (role === 'admin') return path.startsWith('/admin/')
  if (role === 'manager') return path.startsWith('/manager/')
  if (role === 'staff')
    return path.startsWith('/staff/') || path === '/pos' || path.startsWith('/pos/')
  return (
    role === 'customer' &&
    (path === '/' || path === '/cart' || path === '/checkout' || path.startsWith('/account/'))
  )
}

export default function LoginPage({ internal = false }) {
  const location = useLocation(),
    navigate = useNavigate()
  const isMock = import.meta.env.VITE_DATA_SOURCE === 'mock'
  const [identity, setIdentity] = useState(location.state?.demoIdentity || '')
  const [password, setPassword] = useState(location.state?.demoPassword || '')
  const [error, setError] = useState(''),
    [loading, setLoading] = useState(false),
    [showPassword, setShowPassword] = useState(false),
    [socialLoading, setSocialLoading] = useState(''),
    [socialMessage, setSocialMessage] = useState('')
  const setAuth = useAuthStore((s) => s.setAuth)
  const submit = (event) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setTimeout(async () => {
      const internalLogin =
        internal ||
        demoAccounts.some((account) => account.internal && account.id === identity.trim())
      let valid = false
      try {
        const session = internalLogin
          ? await authService.loginInternal(identity.trim(), password)
          : await authService.loginCustomer(identity.trim(), password)
        setAuth(session)
        valid = true
      } catch (err) {
        if (!valid) setError(err.message || 'Thông tin đăng nhập chưa đúng.')
      }
      if (!valid) {
        setLoading(false)
        return
      }
      const role = useAuthStore.getState().role
      const requestedPath = location.state?.from
      const target = canReturnTo(role, requestedPath) ? requestedPath : defaultRouteByRole[role]
      navigate(target, { replace: true })
      setLoading(false)
    }, 200)
  }
  const selectAccount = (account) => {
    setIdentity(account.id)
    setPassword(account.password)
    setError('')
  }
  const startSocialLogin = async (provider) => {
    setSocialLoading(provider)
    setSocialMessage('')
    try {
      const result = await authFlowService.startOAuth(provider)
      setSocialMessage(result.message)
    } catch {
      setSocialMessage('Không thể bắt đầu đăng nhập lúc này. Vui lòng thử lại.')
    } finally {
      setSocialLoading('')
    }
  }
  return (
    <main className="mx-auto grid min-h-[70vh] max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2 lg:px-8">
      <section className="hidden rounded-3xl bg-[#102d24] p-10 text-white md:block">
        <Link to="/" className="inline-flex items-center gap-2 font-bold">
          <Bike />
          MBIKE
        </Link>
        <p className="mt-16 text-xs font-bold uppercase tracking-[.2em] text-lime-300">
          {internal ? 'Internal portal' : 'Welcome back'}
        </p>
        <h1 className="mt-4 text-4xl font-semibold leading-tight">
          {internal ? 'Vận hành tốt hơn, bắt đầu từ đây.' : 'Sẵn sàng cho hành trình tiếp theo?'}
        </h1>
        <p className="mt-5 leading-7 text-white/65">
          {internal
            ? 'Đăng nhập khu vực nội bộ dành riêng cho Admin, Manager và Staff.'
            : 'Đăng nhập để theo dõi đơn hàng, lưu xe yêu thích và tiếp tục mua sắm.'}
        </p>
        <div className="mt-14 rounded-2xl border border-white/15 bg-white/5 p-5 text-sm text-white/75">
          MBike Cycle Studio
          <br />
          <span className="mt-2 inline-block text-xs text-white/45">
            Chăm sóc bạn trên mọi cung đường.
          </span>
        </div>
      </section>
      <section className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          Về trang chủ
        </Link>
        <div className="mt-6 flex items-center gap-2 font-bold text-primary md:hidden">
          <Bike />
          MBIKE
        </div>
        <h2 className="mt-5 text-3xl font-semibold">
          {internal ? 'Đăng nhập nội bộ' : 'Chào mừng trở lại'}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {internal
            ? 'Sử dụng username do quản trị viên cấp.'
            : 'Đăng nhập tài khoản MBike của bạn.'}
        </p>
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="grid gap-2 text-sm font-medium">
            {internal ? 'Username' : 'Email hoặc tên đăng nhập'}
            <input
              autoComplete="username"
              type="text"
              value={identity}
              onChange={(event) => setIdentity(event.target.value)}
              required
              className="h-12 rounded-xl border bg-white px-4 font-normal outline-none focus:ring-2 focus:ring-primary/30"
              placeholder={internal ? 'vd: st001' : 'you@example.com hoặc ad001'}
            />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Mật khẩu
            <span className="relative">
              <input
                autoComplete="current-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                className="h-12 w-full rounded-xl border bg-white px-4 pr-12 font-normal outline-none focus:ring-2 focus:ring-primary/30"
                placeholder="••••••••"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                onClick={() => setShowPassword((value) => !value)}
                className="absolute inset-y-0 right-3 grid place-items-center text-muted-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </span>
          </label>
          {!internal && (
            <div className="-mt-2 text-right">
              <Link
                to="/forgot-password"
                className="text-sm font-medium text-primary hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-white hover:bg-primary/90 disabled:opacity-60"
          >
            <LockKeyhole className="size-4" />
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>
        {!internal && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              Hoặc
              <span className="h-px flex-1 bg-border" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={!!socialLoading}
                onClick={() => void startSocialLogin('Google')}
                className="flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-medium hover:bg-muted disabled:opacity-60"
              >
                <svg aria-hidden="true" viewBox="0 0 48 48" className="size-4">
                  <path
                    fill="#FFC107"
                    d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z"
                  />
                  <path
                    fill="#FF3D00"
                    d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.7-5.1c-1.8 1.2-4 1.9-6.8 1.9-5.2 0-9.6-3.5-11.2-8.1H5.9v5.2A20 20 0 0 0 24 44Z"
                  />
                  <path
                    fill="#4CAF50"
                    d="M12.8 27.8a12 12 0 0 1 0-7.6V15H5.9a20 20 0 0 0 0 18l6.9-5.2Z"
                  />
                  <path
                    fill="#1976D2"
                    d="M24 12.1c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6.1 29.5 4 24 4A20 20 0 0 0 5.9 15l6.9 5.2c1.6-4.6 6-8.1 11.2-8.1Z"
                  />
                </svg>
                {socialLoading === 'Google' ? 'Đang kết nối…' : 'Đăng nhập với Google'}
              </button>
              <button
                type="button"
                disabled={!!socialLoading}
                onClick={() => void startSocialLogin('Facebook')}
                className="flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-medium hover:bg-muted disabled:opacity-60"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-blue-600">
                  <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07c0 6.02 4.39 11 10.13 11.93v-8.43H7.08v-3.5h3.05V9.4c0-3.02 1.79-4.7 4.53-4.7 1.31 0 2.69.24 2.69.24v2.98h-1.51c-1.49 0-1.95.93-1.95 1.89v2.27h3.32l-.53 3.5h-2.79V24C19.61 23.07 24 18.09 24 12.07Z" />
                </svg>
                {socialLoading === 'Facebook' ? 'Đang kết nối…' : 'Đăng nhập với Facebook'}
              </button>
            </div>
            {socialMessage && (
              <p
                role="status"
                className="mt-3 rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground"
              >
                {socialMessage}
              </p>
            )}
          </>
        )}
        {isMock && (
          <div className="mt-6 rounded-xl border bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Tài khoản demo
              </p>
              <span className="text-xs text-muted-foreground">Mật khẩu theo từng tài khoản</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {demoAccounts
                .filter((account) => account.internal === internal)
                .map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => selectAccount(account)}
                    className={
                      'rounded-xl border px-3 py-2 text-left transition hover:border-primary hover:bg-secondary/50 ' +
                      (identity === account.id ? 'border-primary bg-secondary/50' : '')
                    }
                  >
                    <span className="block text-xs font-semibold">{account.label}</span>
                    <span className="mt-1 block truncate text-[11px] text-muted-foreground">
                      {account.id}
                    </span>
                  </button>
                ))}
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              Chọn tài khoản để điền nhanh, sau đó bấm Đăng nhập.
            </p>
          </div>
        )}
        <p className="mt-5 text-center text-sm text-muted-foreground">
          {internal ? (
            <Link
              to="/login"
              state={{ from: location.state?.from }}
              className="font-semibold text-primary"
            >
              Đăng nhập khách hàng
            </Link>
          ) : (
            <>
              Chưa có tài khoản?{' '}
              <Link to="/register" className="font-semibold text-primary">
                Đăng ký
              </Link>
            </>
          )}
        </p>
      </section>
    </main>
  )
}
