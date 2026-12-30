import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, KeyRound } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import AccountPortalShell from '../components/AccountPortalShell.jsx'
import ActiveSessionsPanel from '../components/ActiveSessionsPanel.jsx'
import '../styles/account.css'

export default function InternalProfilePage() {
  const token = useAuthStore((s) => s.token)
  const storedUser = useAuthStore((s) => s.user)
  const role = useAuthStore((s) => s.role)
  const setAuth = useAuthStore((s) => s.setAuth)

  const [user, setUser] = useState(storedUser)
  const [fullName, setFullName] = useState(storedUser?.full_name || '')
  const [phone, setPhone] = useState(storedUser?.phone || '')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const res = await accountApi.internalMe()
        const fresh = res?.data ?? res
        if (cancelled) return

        setUser(fresh)
        setFullName(fresh?.full_name || '')
        setPhone(fresh?.phone || '')
        setAuth({ token, user: fresh, role: fresh?.role || role })
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Không thể tải thông tin tài khoản nội bộ.'))
        }
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [role, setAuth, token])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')

    try {
      const res = await accountApi.internalUpdateMe({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
      })
      const updated = res?.data ?? res
      setUser(updated)
      setAuth({ token, user: updated, role: updated?.role || role })
      setNotice('Cập nhật thông tin cá nhân thành công.')
    } catch (err) {
      setError(extractApiError(err, 'Không thể cập nhật thông tin cá nhân.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AccountPortalShell
      title="Hồ sơ & bảo mật nội bộ"
      subtitle="Cập nhật thông tin cá nhân và quản lý các phiên đăng nhập nội bộ"
      actions={
        <Link
          to="/internal/change-password"
          className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-medium hover:bg-muted"
        >
          <KeyRound className="size-4" />
          Đổi mật khẩu
        </Link>
      }
    >
      <div className="grid gap-6">
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="font-semibold">Thông tin tài khoản nội bộ</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Username: <span className="font-mono font-semibold">{user?.username || '—'}</span> · Vai
            trò: <span className="capitalize">{user?.role || role}</span>
          </p>

          {notice && (
            <div
              role="status"
              className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              <Check className="size-4" />
              {notice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium">Họ và tên *</label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Số điện thoại</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0912345678"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#102d24] px-5 py-2 text-sm font-semibold text-white hover:bg-[#184436] disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : 'Lưu thông tin'}
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border bg-white p-6">
          <ActiveSessionsPanel internal />
        </section>
      </div>
    </AccountPortalShell>
  )
}
