import { useEffect, useState } from 'react'
import { Check, Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react'
import PortalShell from '../components/PortalShell.jsx'
import { promoService } from '../promoService.js'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value || 0)

function toInputDateTime(isoString) {
  if (!isoString) return ''
  return String(isoString).slice(0, 16)
}

function defaultRange() {
  const now = new Date()
  const nextMonth = new Date(now.getTime() + 30 * 86400000)
  return {
    starts_at: now.toISOString().slice(0, 16),
    ends_at: nextMonth.toISOString().slice(0, 16),
  }
}

const EMPTY_FORM = {
  code: '',
  type: 'percent',
  value: 10,
  min_order_value: 500000,
  max_discount: 500000,
  usage_limit: 100,
  per_user_limit: 1,
  ...defaultRange(),
  is_active: true,
}

export default function ManagerCouponsPage() {
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const [editingCoupon, setEditingCoupon] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    let cancelled = false
    promoService
      .listInternalCoupons({ q: query, is_active: activeFilter })
      .then((res) => {
        if (!cancelled) {
          setCoupons(res.items)
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Không thể tải danh sách mã giảm giá.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [query, activeFilter, refreshKey])

  const reload = () => setRefreshKey((k) => k + 1)

  const showNotice = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3000)
  }

  const openCreate = () => {
    setEditingCoupon(null)
    setForm({ ...EMPTY_FORM, ...defaultRange() })
    setFormError('')
    setFormOpen(true)
  }

  const openEdit = (coupon) => {
    setEditingCoupon(coupon)
    setForm({
      code: coupon.code || '',
      type: coupon.type || 'percent',
      value: coupon.value ?? 10,
      min_order_value: coupon.min_order_value ?? 0,
      max_discount: coupon.max_discount ?? '',
      usage_limit: coupon.usage_limit ?? '',
      per_user_limit: coupon.per_user_limit ?? 1,
      starts_at: toInputDateTime(coupon.starts_at),
      ends_at: toInputDateTime(coupon.ends_at),
      is_active: Boolean(coupon.is_active),
    })
    setFormError('')
    setFormOpen(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')

    const payload = {
      code: form.code.trim().toUpperCase(),
      type: form.type,
      value: Number(form.value),
      min_order_value: Number(form.min_order_value) || 0,
      max_discount:
        form.type === 'percent' && form.max_discount !== '' ? Number(form.max_discount) : null,
      usage_limit: form.usage_limit !== '' ? Number(form.usage_limit) : null,
      per_user_limit: Number(form.per_user_limit) || 1,
      starts_at: form.starts_at,
      ends_at: form.ends_at,
      is_active: Boolean(form.is_active),
    }

    try {
      if (editingCoupon) {
        await promoService.updateCoupon(editingCoupon.id, payload)
        showNotice('Đã cập nhật mã giảm giá.')
      } else {
        await promoService.createCoupon(payload)
        showNotice('Đã tạo mã giảm giá mới.')
      }
      setFormOpen(false)
      reload()
    } catch (err) {
      setFormError(
        err.response?.data?.message || 'Không thể lưu mã giảm giá. Vui lòng kiểm tra lại dữ liệu.',
      )
    } finally {
      setSaving(false)
    }
  }

  const handleDisable = async (coupon) => {
    if (!window.confirm(`Vô hiệu hóa mã giảm giá "${coupon.code}"?`)) return
    try {
      await promoService.deleteCoupon(coupon.id)
      showNotice(`Đã vô hiệu hóa mã ${coupon.code}.`)
      reload()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể vô hiệu hóa mã giảm giá.')
    }
  }

  return (
    <PortalShell
      title="Quản lý Mã giảm giá (Coupon)"
      subtitle="Thiết lập mã giảm theo phần trăm/số tiền, hạn mức đơn tối thiểu và giới hạn lượt"
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#102d24] px-4 py-2 text-sm font-semibold text-white hover:bg-[#184436]"
        >
          <Plus className="size-4" />
          Tạo mã giảm giá
        </button>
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

      {formOpen && (
        <section className="mb-6 rounded-2xl border bg-white p-6">
          <div className="flex items-center justify-between border-b pb-4">
            <h2 className="font-semibold">
              {editingCoupon ? `Chỉnh sửa mã: ${editingCoupon.code}` : 'Tạo mã giảm giá mới'}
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

          <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-sm font-medium">Mã coupon *</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                placeholder="MBIKE10"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 font-mono text-sm uppercase outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Loại giảm giá *</label>
              <select
                value={form.type}
                onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border bg-white px-3 text-sm outline-none focus:border-primary"
              >
                <option value="percent">Phần trăm (%)</option>
                <option value="fixed">Số tiền cố định (VNĐ)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium">
                Giá trị * {form.type === 'percent' ? '(%)' : '(VNĐ)'}
              </label>
              <input
                type="number"
                required
                min={1}
                max={form.type === 'percent' ? 100 : undefined}
                value={form.value}
                onChange={(e) => setForm((p) => ({ ...p, value: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Đơn tối thiểu (VNĐ)</label>
              <input
                type="number"
                min={0}
                value={form.min_order_value}
                onChange={(e) => setForm((p) => ({ ...p, min_order_value: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Giảm tối đa (VNĐ)</label>
              <input
                type="number"
                min={0}
                disabled={form.type !== 'percent'}
                value={form.type === 'percent' ? form.max_discount : ''}
                onChange={(e) => setForm((p) => ({ ...p, max_discount: e.target.value }))}
                placeholder={form.type === 'percent' ? 'Không giới hạn' : 'Chỉ dùng cho %'}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary disabled:bg-muted"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Tổng lượt dùng tối đa</label>
              <input
                type="number"
                min={1}
                value={form.usage_limit}
                onChange={(e) => setForm((p) => ({ ...p, usage_limit: e.target.value }))}
                placeholder="Không giới hạn"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Giới hạn / khách hàng *</label>
              <input
                type="number"
                required
                min={1}
                value={form.per_user_limit}
                onChange={(e) => setForm((p) => ({ ...p, per_user_limit: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Bắt đầu *</label>
              <input
                type="datetime-local"
                required
                value={form.starts_at}
                onChange={(e) => setForm((p) => ({ ...p, starts_at: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Kết thúc *</label>
              <input
                type="datetime-local"
                required
                value={form.ends_at}
                onChange={(e) => setForm((p) => ({ ...p, ends_at: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-center sm:col-span-2 lg:col-span-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                  className="size-4 rounded border"
                />
                Kích hoạt mã giảm giá
              </label>
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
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
                {saving ? 'Đang lưu...' : editingCoupon ? 'Lưu thay đổi' : 'Tạo mã'}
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
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo mã coupon..."
              className="h-9 w-full text-sm outline-none"
            />
          </label>
          <select
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value)}
            className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="true">Đang kích hoạt</option>
            <option value="false">Đã vô hiệu</option>
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Đang tải danh sách mã giảm giá...
          </div>
        ) : coupons.length === 0 ? (
          <div className="p-12 text-center">
            <Tag className="mx-auto size-9 text-muted-foreground" />
            <p className="mt-3 font-semibold">Chưa có mã giảm giá nào</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Bấm &quot;Tạo mã giảm giá&quot; để thêm chương trình khuyến mãi mới.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Mã</th>
                  <th className="px-5 py-3">Mức giảm</th>
                  <th className="px-5 py-3">Đơn tối thiểu</th>
                  <th className="px-5 py-3">Lượt dùng</th>
                  <th className="px-5 py-3">Hiệu lực</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {coupons.map((coupon) => (
                  <tr key={coupon.id} className="hover:bg-muted/30">
                    <td className="px-5 py-4 font-mono text-xs font-bold text-primary">
                      {coupon.code}
                    </td>
                    <td className="px-5 py-4 font-medium">
                      {coupon.type === 'percent'
                        ? `${coupon.value}%${
                            coupon.max_discount ? ` (tối đa ${money(coupon.max_discount)})` : ''
                          }`
                        : money(coupon.value)}
                    </td>
                    <td className="px-5 py-4 text-muted-foreground">
                      {money(coupon.min_order_value)}
                    </td>
                    <td className="px-5 py-4">
                      {coupon.used_count ?? 0} / {coupon.usage_limit ?? '∞'}
                    </td>
                    <td className="px-5 py-4 text-xs text-muted-foreground">
                      {coupon.ends_at
                        ? `Đến ${new Date(coupon.ends_at).toLocaleDateString('vi-VN')}`
                        : '—'}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          coupon.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {coupon.is_active ? 'Hoạt động' : 'Vô hiệu'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(coupon)}
                          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs hover:bg-muted"
                        >
                          <Pencil className="size-3.5" />
                          Sửa
                        </button>
                        {coupon.is_active && (
                          <button
                            type="button"
                            onClick={() => void handleDisable(coupon)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="size-3.5" />
                            Vô hiệu
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PortalShell>
  )
}

