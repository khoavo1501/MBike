import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import AccountPortalShell from '../components/AccountPortalShell.jsx'

const EMPTY_FORM = {
  full_name: '',
  phone: '',
  role: 'staff',
  manager_id: '',
}

export default function StaffAccountsPage() {
  const currentUser = useAuthStore((s) => s.user)
  const currentRole = useAuthStore((s) => s.role)
  const isAdmin = currentRole === 'admin'

  const [accounts, setAccounts] = useState([])
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [issuedCredential, setIssuedCredential] = useState(null)
  const [copied, setCopied] = useState(false)

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  const [managers, setManagers] = useState([])

  const [formOpen, setFormOpen] = useState(false)
  const [editingAccount, setEditingAccount] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const requestIdRef = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (!isAdmin) return undefined
    let cancelled = false
    accountApi
      .listStaffAccounts({ role: 'manager', per_page: 100 })
      .then((res) => {
        if (!cancelled) setManagers(res?.data ?? [])
      })
      .catch(() => {
        if (!cancelled) setManagers([])
      })
    return () => {
      cancelled = true
    }
  }, [isAdmin])

  const fetchAccounts = useCallback(async () => {
    const requestId = ++requestIdRef.current
    setLoading(true)
    setError('')
    try {
      const res = await accountApi.listStaffAccounts({
        q: debouncedQuery || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        page,
        per_page: 15,
      })
      if (requestId !== requestIdRef.current) return
      setAccounts(res?.data ?? [])
      setMeta(res?.meta ?? { current_page: 1, last_page: 1, total: 0 })
    } catch (err) {
      if (requestId !== requestIdRef.current) return
      setError(extractApiError(err, 'Không thể tải danh sách tài khoản nội bộ.'))
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [page, debouncedQuery, roleFilter, statusFilter])

  useEffect(() => {
    // Đẩy lệnh gọi sang macrotask để không setState đồng bộ ngay trong effect.
    const timer = setTimeout(() => fetchAccounts(), 0)
    return () => clearTimeout(timer)
  }, [fetchAccounts])

  const openCreate = () => {
    setEditingAccount(null)
    setForm(EMPTY_FORM)
    setFormError('')
    setFormOpen(true)
  }

  const openEdit = (account) => {
    setEditingAccount(account)
    setForm({
      full_name: account.full_name || '',
      phone: account.phone || '',
      role: account.role || 'staff',
      manager_id: account.staff_profile?.manager_id
        ? String(account.staff_profile.manager_id)
        : '',
    })
    setFormError('')
    setFormOpen(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    setNotice('')

    try {
      const managerId =
        isAdmin && form.role === 'staff' && form.manager_id ? Number(form.manager_id) : null

      if (editingAccount) {
        await accountApi.updateStaffAccount(editingAccount.id, {
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          ...(isAdmin ? { role: form.role, manager_id: managerId } : {}),
        })
        setNotice(`Đã cập nhật tài khoản ${editingAccount.username}.`)
      } else {
        const res = await accountApi.createStaffAccount({
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          role: isAdmin ? form.role : 'staff',
          ...(isAdmin ? { manager_id: managerId } : {}),
        })
        const created = res?.data
        setIssuedCredential({
          action: 'Tạo tài khoản thành công',
          username: created?.user?.username,
          temporary_password: created?.temporary_password,
        })
        setCopied(false)
      }

      setFormOpen(false)
      await fetchAccounts()
    } catch (err) {
      setFormError(extractApiError(err, 'Không thể lưu tài khoản nội bộ.'))
    } finally {
      setSaving(false)
    }
  }

  const handleResetPassword = async (account) => {
    if (!window.confirm(`Đặt lại mật khẩu tạm cho tài khoản ${account.username}?`)) return
    setError('')
    setNotice('')
    try {
      const res = await accountApi.resetStaffPassword(account.id)
      const data = res?.data
      setIssuedCredential({
        action: 'Đặt lại mật khẩu tạm thành công',
        username: data?.user?.username || account.username,
        temporary_password: data?.temporary_password,
      })
      setCopied(false)
      await fetchAccounts()
    } catch (err) {
      setError(extractApiError(err, 'Không thể đặt lại mật khẩu.'))
    }
  }

  const handleToggleStatus = async (account) => {
    const nextStatus = account.status === 'locked' ? 'active' : 'locked'
    const label = nextStatus === 'locked' ? 'khóa' : 'mở khóa'
    if (!window.confirm(`Bạn có chắc muốn ${label} tài khoản ${account.username}?`)) return

    setError('')
    setNotice('')
    try {
      await accountApi.updateStaffStatus(account.id, nextStatus)
      setNotice(`Đã ${label} tài khoản ${account.username}.`)
      await fetchAccounts()
    } catch (err) {
      setError(extractApiError(err, 'Không thể cập nhật trạng thái tài khoản.'))
    }
  }

  const handleDelete = async (account) => {
    if (
      !window.confirm(
        `Xóa mềm tài khoản ${account.username}? Username này sẽ không được tái sử dụng.`,
      )
    ) {
      return
    }
    setError('')
    setNotice('')
    try {
      await accountApi.deleteStaffAccount(account.id)
      setNotice(`Đã xóa tài khoản ${account.username}.`)
      await fetchAccounts()
    } catch (err) {
      setError(extractApiError(err, 'Không thể xóa tài khoản.'))
    }
  }

  const handleCopyCredential = async () => {
    if (!issuedCredential) return
    const text = `Username: ${issuedCredential.username}\nMật khẩu tạm: ${issuedCredential.temporary_password}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const canManage = (account) => {
    if (account.id === currentUser?.id) return false
    if (isAdmin) return account.role !== 'admin'
    return currentRole === 'manager' && account.role === 'staff'
  }

  return (
    <AccountPortalShell
      title="Quản lý tài khoản nội bộ"
      subtitle={
        isAdmin
          ? 'Tạo Manager/Staff, đặt lại mật khẩu tạm, khóa/mở khóa và xóa mềm'
          : 'Quản lý tài khoản Staff thuộc quyền quản lý trực tiếp của bạn'
      }
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#102d24] px-4 py-2 text-sm font-semibold text-white hover:bg-[#184436]"
        >
          <Plus className="size-4" />
          Tạo tài khoản
        </button>
      }
    >
      {issuedCredential && (
        <div className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-semibold">{issuedCredential.action} — chỉ hiển thị một lần</p>
              <p className="mt-1 text-xs text-amber-800">
                Bàn giao trực tiếp thông tin dưới đây cho nhân viên. Lần đăng nhập đầu tiên sẽ bắt
                buộc đổi mật khẩu.
              </p>
              <div className="mt-3 flex flex-wrap gap-4 font-mono text-sm">
                <span className="rounded-lg bg-white px-3 py-1.5 border border-amber-200">
                  Username: <strong>{issuedCredential.username}</strong>
                </span>
                <span className="rounded-lg bg-white px-3 py-1.5 border border-amber-200">
                  Mật khẩu tạm: <strong>{issuedCredential.temporary_password}</strong>
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCredential}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-amber-100"
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? 'Đã sao chép' : 'Sao chép'}
              </button>
              <button
                type="button"
                onClick={() => setIssuedCredential(null)}
                className="rounded-lg p-1.5 hover:bg-amber-100"
                aria-label="Đóng thông báo mật khẩu tạm"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <Check className="size-4" />
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {formOpen && (
        <section className="mb-6 rounded-2xl border bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
            <h2 className="font-semibold">
              {editingAccount
                ? `Chỉnh sửa tài khoản ${editingAccount.username}`
                : 'Tạo tài khoản nội bộ mới'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
              aria-label="Đóng biểu mẫu"
            >
              <X className="size-4" />
            </button>
          </div>

          {formError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium">Họ và tên *</label>
              <input
                type="text"
                required
                minLength={2}
                value={form.full_name}
                onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
                placeholder="Nguyễn Văn B"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Số điện thoại</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="0912345678"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Vai trò *</label>
              <select
                value={isAdmin ? form.role : 'staff'}
                disabled={!isAdmin}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border bg-white px-3 text-sm outline-none focus:border-primary disabled:bg-muted"
              >
                {isAdmin && <option value="manager">Manager (mg...)</option>}
                <option value="staff">Staff (st...)</option>
              </select>
            </div>

            {isAdmin && form.role === 'staff' && (
              <div>
                <label className="block text-sm font-medium">Người quản lý trực tiếp</label>
                <select
                  value={form.manager_id}
                  onChange={(e) => setForm((p) => ({ ...p, manager_id: e.target.value }))}
                  className="mt-1.5 h-10 w-full rounded-xl border bg-white px-3 text-sm outline-none focus:border-primary"
                >
                  <option value="">Chưa gán (chỉ Admin quản lý)</option>
                  {managers.map((manager) => (
                    <option key={manager.id} value={manager.id}>
                      {manager.full_name} ({manager.username})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-muted-foreground">
                  Manager được chọn sẽ quản lý tài khoản Staff này.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 sm:col-span-3">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border px-4 py-2 text-sm font-medium hover:bg-muted"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#102d24] px-5 py-2 text-sm font-semibold text-white hover:bg-[#184436] disabled:opacity-60"
              >
                {saving
                  ? 'Đang lưu...'
                  : editingAccount
                    ? 'Lưu thay đổi'
                    : 'Tạo & sinh mật khẩu tạm'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <label className="flex w-full min-w-0 items-center gap-2 rounded-xl border px-3 sm:w-auto sm:flex-1">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm theo username, họ tên hoặc SĐT..."
              className="h-9 w-full text-sm outline-none"
            />
          </label>
          {isAdmin && (
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value)
                setPage(1)
              }}
              className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
            >
              <option value="">Tất cả vai trò</option>
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
              <option value="staff">Staff</option>
            </select>
          )}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Đã khóa</option>
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Đang tải danh sách tài khoản...
          </div>
        ) : accounts.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="mx-auto size-9 text-muted-foreground" />
            <p className="mt-3 font-semibold">Chưa có tài khoản nội bộ phù hợp</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Bấm &quot;Tạo tài khoản&quot; để cấp tài khoản mới cho nhân viên.
            </p>
          </div>
        ) : (
          <div role="region" aria-label="Bảng dữ liệu" tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Username</th>
                  <th className="px-5 py-3">Họ tên & SĐT</th>
                  <th className="px-5 py-3">Vai trò</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {accounts.map((account) => {
                  const editable = canManage(account)
                  return (
                    <tr key={account.id} className="hover:bg-muted/30">
                      <td className="px-5 py-4 font-mono font-semibold">{account.username}</td>
                      <td className="px-5 py-4">
                        <p className="font-medium">{account.full_name}</p>
                        <p className="text-xs text-muted-foreground">{account.phone || '—'}</p>
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold capitalize text-primary">
                          {account.role}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                              account.status === 'locked'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {account.status === 'locked' ? 'Đã khóa' : 'Hoạt động'}
                          </span>
                          {account.must_change_password && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              Chờ đổi MK
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right">
                        {editable ? (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(account)}
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-muted"
                            >
                              <Pencil className="size-3.5" />
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleResetPassword(account)}
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-muted"
                            >
                              <KeyRound className="size-3.5" />
                              Đặt lại MK
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleStatus(account)}
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-muted"
                            >
                              {account.status === 'locked' ? (
                                <>
                                  <Unlock className="size-3.5" />
                                  Mở khóa
                                </>
                              ) : (
                                <>
                                  <Lock className="size-3.5" />
                                  Khóa
                                </>
                              )}
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleDelete(account)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="size-3.5" />
                                Xóa
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {meta.last_page > 1 && (
          <div className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground">
            <span>
              Trang {meta.current_page} / {meta.last_page} (tổng {meta.total} tài khoản)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={page >= meta.last_page}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </section>
    </AccountPortalShell>
  )
}
