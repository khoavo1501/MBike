import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import AddressBookPanel from '../components/AddressBookPanel.jsx'
import CustomerAccountNavigation from '../components/CustomerAccountNavigation.jsx'
import '../styles/account.css'

export default function ProfilePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const token = useAuthStore((s) => s.token)
  const storedUser = useAuthStore((s) => s.user)
  const setAuth = useAuthStore((s) => s.setAuth)

  const activeTab = location.pathname.endsWith('/addresses')
    ? 'addresses'
    : location.pathname.endsWith('/security')
      ? 'password'
      : 'profile'

  const [user, setUser] = useState(storedUser)
  const [fullName, setFullName] = useState(storedUser?.full_name || '')
  const [phone, setPhone] = useState(storedUser?.phone || '')

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [notice, setNotice] = useState(location.state?.notice || '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const selectTab = (tab) => {
    const target =
      tab === 'addresses'
        ? '/account/addresses'
        : tab === 'password'
          ? '/account/security'
          : '/account/profile'

    setError('')
    setNotice('')

    if (location.pathname !== target) {
      navigate(target)
    }
  }

  useEffect(() => {
    let cancelled = false

    const fetchProfile = async () => {
      try {
        const response = await accountApi.getMe()
        const freshUser = response?.data ?? response
        if (cancelled) return

        setUser(freshUser)
        setFullName(freshUser?.full_name || '')
        setPhone(freshUser?.phone || '')
        setAuth({
          token,
          user: freshUser,
          role: freshUser?.role || 'customer',
        })
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Không thể tải thông tin hồ sơ.'))
        }
      }
    }

    fetchProfile()

    return () => {
      cancelled = true
    }
  }, [setAuth, token])

  const handleUpdateProfile = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)

    try {
      const response = await accountApi.updateMe({
        full_name: fullName,
        phone: phone || null,
      })
      const updatedUser = response?.data ?? response
      setUser(updatedUser)
      setAuth({
        token,
        user: updatedUser,
        role: updatedUser?.role || 'customer',
      })
      setNotice('Cập nhật thông tin cá nhân thành công.')
    } catch (err) {
      setError(extractApiError(err, 'Không thể cập nhật thông tin cá nhân.'))
    } finally {
      setSaving(false)
    }
  }

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    setError('')
    setNotice('')
    setUploading(true)

    try {
      const response = await accountApi.uploadAvatar(file)
      const updatedUser = response?.data ?? response
      setUser(updatedUser)
      setAuth({
        token,
        user: updatedUser,
        role: updatedUser?.role || 'customer',
      })
      setNotice('Cập nhật ảnh đại diện thành công.')
    } catch (err) {
      setError(extractApiError(err, 'Không thể tải ảnh đại diện lên.'))
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  const handleChangePassword = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')

    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới không khớp.')
      return
    }

    setSaving(true)
    try {
      await accountApi.changePassword({
        current_password: currentPassword || undefined,
        password: newPassword,
        password_confirmation: confirmPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setNotice('Đổi mật khẩu thành công.')
    } catch (err) {
      setError(extractApiError(err, 'Không thể đổi mật khẩu.'))
    } finally {
      setSaving(false)
    }
  }

  const initials = (user?.full_name || user?.email || 'U').slice(0, 1).toUpperCase()

  return (
    <main className="mx-auto grid max-w-7xl min-w-0 gap-4 px-4 py-6 sm:py-10 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-6 lg:px-8">
    <CustomerAccountNavigation />
    <section className="card stack account-card account-card--wide min-w-0">
      <div className="account-links">
        <div>
          <Link to="/account" className="account-link">
            ← Về tổng quan tài khoản
          </Link>
          <h1>Tài khoản của tôi</h1>
          <p className="muted">Quản lý thông tin cá nhân, bảo mật và sổ địa chỉ giao hàng.</p>
        </div>
        {user?.email && !user?.email_verified_at && (
          <Link to="/verify-email" state={{ email: user.email }} className="btn">
            Xác thực email ngay
          </Link>
        )}
      </div>

      <div className="account-tabs">
        <button
          type="button"
          className={`account-tab ${activeTab === 'profile' ? 'account-tab--active' : ''}`}
          onClick={() => selectTab('profile')}
        >
          Hồ sơ cá nhân
        </button>
        <button
          type="button"
          className={`account-tab ${activeTab === 'password' ? 'account-tab--active' : ''}`}
          onClick={() => selectTab('password')}
        >
          Đổi mật khẩu
        </button>
        <button
          type="button"
          className={`account-tab ${activeTab === 'addresses' ? 'account-tab--active' : ''}`}
          onClick={() => selectTab('addresses')}
        >
          Sổ địa chỉ
        </button>
      </div>

      {activeTab !== 'addresses' && notice && (
        <div className="account-alert account-alert--success">{notice}</div>
      )}
      {activeTab !== 'addresses' && error && (
        <div className="account-alert account-alert--error">{error}</div>
      )}

      {activeTab === 'profile' && (
        <div className="stack">
          <div className="avatar-row">
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt={user.full_name} className="avatar-preview" />
            ) : (
              <div className="avatar-preview">{initials}</div>
            )}
            <div className="stack">
              <label className="btn">
                {uploading ? 'Đang tải ảnh...' : 'Đổi ảnh đại diện'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarChange}
                  disabled={uploading}
                  hidden
                />
              </label>
              <span className="muted">JPG, PNG hoặc WEBP, tối đa 2MB.</span>
            </div>
          </div>

          <form className="stack" onSubmit={handleUpdateProfile}>
            <div className="form-grid">
              <label className="field">
                <span>Họ và tên</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={2}
                />
              </label>

              <label className="field">
                <span>Số điện thoại</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0912345678"
                />
              </label>

              <label className="field">
                <span>Email</span>
                <input type="email" value={user?.email || ''} disabled />
              </label>

              <div className="field">
                <span>Trạng thái xác thực</span>
                <div>
                  <span className="badge">
                    {user?.email_verified_at ? 'Đã xác thực email' : 'Chưa xác thực'}
                  </span>
                </div>
              </div>
            </div>

            {Array.isArray(user?.social_providers) && user.social_providers.length > 0 && (
              <p className="muted">
                Liên kết mạng xã hội: {user.social_providers.join(', ')}
              </p>
            )}

            <button type="submit" className="btn primary" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu thông tin'}
            </button>
          </form>
        </div>
      )}

      {activeTab === 'password' && (
        <form className="stack" onSubmit={handleChangePassword}>
          <label className="field">
            <span>Mật khẩu hiện tại (để trống nếu tài khoản đăng nhập bằng Google/Facebook)</span>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>

          <label className="field">
            <span>Mật khẩu mới (tối thiểu 8 ký tự)</span>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>

          <label className="field">
            <span>Xác nhận mật khẩu mới</span>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>

          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? 'Đang đổi mật khẩu...' : 'Đổi mật khẩu'}
          </button>
        </form>
      )}

      {activeTab === 'addresses' && <AddressBookPanel />}
    </section>
    </main>
  )
}
