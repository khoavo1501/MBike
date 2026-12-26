import { useCallback, useEffect, useState } from 'react'
import { Check, Lock, Pencil, Search, Trash2, Unlock, Users, X } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import { accountApi, extractApiError } from '../api/accountApi.js'
import AccountPortalShell from '../components/AccountPortalShell.jsx'

export default function CustomersPage() {
  const isAdmin = useAuthStore((s) => s.role) === 'admin'

  const [customers, setCustomers] = useState([])
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  const [editingCustomer, setEditingCustomer] = useState(null)
  const [form, setForm] = useState({ full_name: '', phone: '' })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const fetchCustomers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await accountApi.listCustomers({
        q: query.trim() || undefined,
        status: statusFilter || undefined,
        page,
        per_page: 15,
      })
      setCustomers(res?.data ?? [])
      setMeta(res?.meta ?? { current_page: 1, last_page: 1, total: 0 })
    } catch (err) {
      setError(extractApiError(err, 'Không thể tải danh sách khách hàng.'))
    } finally {
      setLoading(false)
    }
  }, [page, query, statusFilter])

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const res = await accountApi.listCustomers({
          q: query.trim() || undefined,
          status: statusFilter || undefined,
          page,
          per_page: 15,
        })
        if (!cancelled) {
          setCustomers(res?.data ?? [])
          setMeta(res?.meta ?? { current_page: 1, last_page: 1, total: 0 })
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Không thể tải danh sách khách hàng.'))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [page, query, statusFilter])

  const openEdit = (customer) => {
    setEditingCustomer(customer)
    setForm({
      full_name: customer.full_name || '',
      phone: customer.phone || '',
    })
    setFormError('')
  }

  const handleSave = async (event) => {
    event.preventDefault()
    if (!editingCustomer) return
    setSaving(true)
    setFormError('')
    setNotice('')

    try {
      await accountApi.updateCustomer(editingCustomer.id, {
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || null,
      })
      setEditingCustomer(null)
      setNotice('Đã cập nhật thông tin khách hàng.')
      await fetchCustomers()
    } catch (err) {
      setFormError(extractApiError(err, 'Không thể cập nhật khách hàng.'))
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (customer) => {
    const nextStatus = customer.status === 'locked' ? 'active' : 'locked'
    const label = nextStatus === 'locked' ? 'khóa' : 'mở khóa'
    if (!window.confirm(`Bạn có chắc muốn ${label} khách hàng "${customer.full_name}"?`)) return

    setError('')
    setNotice('')
    try {
      await accountApi.updateCustomerStatus(customer.id, nextStatus)
      setNotice(`Đã ${label} tài khoản khách hàng.`)
      await fetchCustomers()
    } catch (err) {
      setError(extractApiError(err, 'Không thể cập nhật trạng thái khách hàng.'))
    }
  }

  const handleDelete = async (customer) => {
    if (!window.confirm(`Xóa mềm tài khoản khách hàng "${customer.full_name}"?`)) return
    setError('')
    setNotice('')
    try {
      await accountApi.deleteCustomer(customer.id)
      setNotice('Đã xóa mềm tài khoản khách hàng.')
      await fetchCustomers()
    } catch (err) {
      setError(extractApiError(err, 'Không thể xóa tài khoản khách hàng.'))
    }
  }

  return (
    <AccountPortalShell
      title="Quản lý khách hàng"
      subtitle={
        isAdmin
          ? 'Tìm kiếm, sửa thông tin, khóa/mở khóa và xóa mềm tài khoản khách hàng'
          : 'Xem danh sách khách hàng'
      }
    >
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

      {editingCustomer && isAdmin && (
        <section className="mb-6 rounded-2xl border bg-white p-6">
          <div className="flex items-center justify-between border-b pb-4">
            <h2 className="font-semibold">
              Chỉnh sửa khách hàng #{editingCustomer.id} ({editingCustomer.email || 'MXH'})
            </h2>
            <button
              type="button"
              onClick={() => setEditingCustomer(null)}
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

          <form onSubmit={handleSave} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium">Họ và tên *</label>
              <input
                type="text"
                required
                minLength={2}
                value={form.full_name}
                onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Số điện thoại</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2">
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="rounded-xl border px-4 py-2 text-sm font-medium hover:bg-muted"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#102d24] px-5 py-2 text-sm font-semibold text-white hover:bg-[#184436] disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <label className="flex min-w-56 flex-1 items-center gap-2 rounded-xl border px-3">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm theo tên, email hoặc SĐT..."
              className="h-9 w-full text-sm outline-none"
            />
          </label>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Hoạt động</option>
            <option value="locked">Đã khóa</option>
            <option value="pending_verification">Chờ xác thực</option>
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Đang tải danh sách khách hàng...
          </div>
        ) : customers.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="mx-auto size-9 text-muted-foreground" />
            <p className="mt-3 font-semibold">Chưa có khách hàng nào phù hợp</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Khách hàng</th>
                  <th className="px-5 py-3">Email / Liên kết</th>
                  <th className="px-5 py-3">SĐT</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  {isAdmin && <th className="px-5 py-3 text-right">Thao tác</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {customers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-muted/30">
                    <td className="px-5 py-4">
                      <p className="font-medium">{customer.full_name}</p>
                      <p className="text-xs text-muted-foreground">ID #{customer.id}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p>{customer.email || '—'}</p>
                      {Array.isArray(customer.social_providers) &&
                        customer.social_providers.length > 0 && (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            MXH: {customer.social_providers.join(', ')}
                          </p>
                        )}
                    </td>
                    <td className="px-5 py-4 text-muted-foreground">{customer.phone || '—'}</td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          customer.status === 'locked'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {customer.status === 'locked' ? 'Đã khóa' : 'Hoạt động'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(customer)}
                            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-muted"
                          >
                            <Pencil className="size-3.5" />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(customer)}
                            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-muted"
                          >
                            {customer.status === 'locked' ? (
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
                          <button
                            type="button"
                            onClick={() => void handleDelete(customer)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="size-3.5" />
                            Xóa
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {meta.last_page > 1 && (
          <div className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground">
            <span>
              Trang {meta.current_page} / {meta.last_page} (tổng {meta.total} khách hàng)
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
