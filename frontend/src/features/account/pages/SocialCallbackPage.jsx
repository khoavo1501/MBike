import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore.js'
import { cartService } from '../../../services/cartService.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import '../styles/account.css'

export default function SocialCallbackPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)
  const logout = useAuthStore((s) => s.logout)

  const token = searchParams.get('token')
  const callbackError = searchParams.get('error')
  const [error, setError] = useState(
    callbackError || (!token ? 'Không nhận được token xác thực từ nhà cung cấp.' : ''),
  )

  useEffect(() => {
    if (!token || callbackError) {
      return
    }

    let cancelled = false

    const hydrateUser = async () => {
      try {
        setAuth({ token, user: null, role: 'customer' })
        const response = await accountApi.getMe()
        const user = response?.data ?? response

        if (cancelled) {
          return
        }

        setAuth({
          token,
          user,
          role: user?.role || 'customer',
        })
        try {
          await cartService.mergeGuestCart()
        } catch (mergeError) {
          console.error('Guest cart merge failed; the local cart was kept.', mergeError)
        }
        navigate('/', { replace: true })
      } catch (err) {
        if (!cancelled) {
          logout()
          setError(extractApiError(err, 'Không thể hoàn tất đăng nhập mạng xã hội.'))
        }
      }
    }

    hydrateUser()

    return () => {
      cancelled = true
    }
  }, [callbackError, logout, navigate, setAuth, token])

  return (
    <section className="card stack account-card">
      <h1>Đăng nhập mạng xã hội</h1>
      {error ? (
        <>
          <div className="account-alert account-alert--error">{error}</div>
          <Link to="/login" className="btn primary">
            Quay lại đăng nhập
          </Link>
        </>
      ) : (
        <p className="muted">Đang hoàn tất đăng nhập, vui lòng chờ trong giây lát...</p>
      )}
    </section>
  )
}
