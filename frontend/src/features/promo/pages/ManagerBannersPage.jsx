import { useEffect, useMemo, useState } from 'react'
import { Check, Image as ImageIcon, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import PortalShell from '../components/PortalShell.jsx'
import { promoService } from '../promoService.js'

const EMPTY_FORM = {
  title: '',
  image_url: '',
  link_url: '',
  position: 'home_hero',
  sort_order: 0,
  starts_at: '',
  ends_at: '',
  is_active: true,
}

const POSITION_LABELS = {
  home_hero: 'Trang chủ (Hero)',
  category_top: 'Đầu trang danh mục',
  promo_strip: 'Dải khuyến mãi',
}

function toInputDateTime(isoString) {
  if (!isoString) return ''
  return String(isoString).slice(0, 16)
}

export default function ManagerBannersPage() {
  const [banners, setBanners] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [positionFilter, setPositionFilter] = useState('all')

  const [editingBanner, setEditingBanner] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const loadBanners = async () => {
    setLoading(true)
    setError('')
    try {
      const items = await promoService.listInternalBanners()
      setBanners(items)
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách banner.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    promoService
      .listInternalBanners()
      .then((items) => {
        if (!cancelled) setBanners(items)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Không thể tải danh sách banner.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const showNotice = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3000)
  }

  const openCreate = () => {
    setEditingBanner(null)
    setForm(EMPTY_FORM)
    setFormError('')
    setFormOpen(true)
  }

  const openEdit = (banner) => {
    setEditingBanner(banner)
    setForm({
      title: banner.title || '',
      image_url: banner.image_url || '',
      link_url: banner.link_url || '',
      position: banner.position || 'home_hero',
      sort_order: banner.sort_order ?? 0,
      starts_at: toInputDateTime(banner.starts_at),
      ends_at: toInputDateTime(banner.ends_at),
      is_active: Boolean(banner.is_active),
    })
    setFormError('')
    setFormOpen(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')

    const payload = {
      title: form.title.trim(),
      image_url: form.image_url.trim(),
      link_url: form.link_url.trim() || null,
      position: form.position,
      sort_order: Number(form.sort_order) || 0,
      starts_at: form.starts_at || null,
      ends_at: form.ends_at || null,
      is_active: Boolean(form.is_active),
    }

    try {
      if (editingBanner) {
        await promoService.updateBanner(editingBanner.id, payload)
        showNotice('Đã cập nhật banner.')
      } else {
        await promoService.createBanner(payload)
        showNotice('Đã tạo banner mới.')
      }
      setFormOpen(false)
      await loadBanners()
    } catch (err) {
      setFormError(err.response?.data?.message || 'Không thể lưu banner. Kiểm tra lại dữ liệu.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (banner) => {
    try {
      await promoService.updateBanner(banner.id, { is_active: !banner.is_active })
      showNotice(banner.is_active ? 'Đã ẩn banner.' : 'Đã bật hiển thị banner.')
      await loadBanners()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể đổi trạng thái banner.')
    }
  }

  const handleDelete = async (banner) => {
    if (!window.confirm(`Xóa banner "${banner.title}"?`)) return
    try {
      await promoService.deleteBanner(banner.id)
      showNotice('Đã xóa banner.')
      await loadBanners()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể xóa banner.')
    }
  }

  const filteredBanners = useMemo(() => {
    const q = query.trim().toLowerCase()
    return banners.filter((item) => {
      const matchesPosition = positionFilter === 'all' || item.position === positionFilter
      const matchesQuery =
        !q ||
        item.title?.toLowerCase().includes(q) ||
        item.position?.toLowerCase().includes(q)
      return matchesPosition && matchesQuery
    })
  }, [banners, query, positionFilter])

  return (
    <PortalShell
      title="Quản lý Banner"
      subtitle="Quản lý banner hiển thị trên trang chủ và các vị trí khuyến mãi"
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#102d24] px-4 py-2 text-sm font-semibold text-white hover:bg-[#184436]"
        >
          <Plus className="size-4" />
          Thêm banner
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
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
            <h2 className="font-semibold">
              {editingBanner ? `Chỉnh sửa banner #${editingBanner.id}` : 'Tạo banner mới'}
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

          <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium">Tiêu đề *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="VD: Bộ sưu tập Road 2026"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Vị trí hiển thị *</label>
              <select
                value={form.position}
                onChange={(e) => setForm((p) => ({ ...p, position: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border bg-white px-3 text-sm outline-none focus:border-primary"
              >
                <option value="home_hero">home_hero — Trang chủ (Hero)</option>
                <option value="category_top">category_top — Đầu trang danh mục</option>
                <option value="promo_strip">promo_strip — Dải khuyến mãi</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium">URL ảnh *</label>
              <input
                type="text"
                required
                value={form.image_url}
                onChange={(e) => setForm((p) => ({ ...p, image_url: e.target.value }))}
                placeholder="https://..."
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Liên kết đích (link_url)</label>
              <input
                type="text"
                value={form.link_url}
                onChange={(e) => setForm((p) => ({ ...p, link_url: e.target.value }))}
                placeholder="/products?type=Road"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Bắt đầu</label>
              <input
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => setForm((p) => ({ ...p, starts_at: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Kết thúc</label>
              <input
                type="datetime-local"
                value={form.ends_at}
                onChange={(e) => setForm((p) => ({ ...p, ends_at: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Thứ tự sắp xếp</label>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                  className="size-4 rounded border"
                />
                Đang kích hoạt hiển thị
              </label>
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2">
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
                {saving ? 'Đang lưu...' : editingBanner ? 'Lưu thay đổi' : 'Tạo banner'}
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
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo tiêu đề banner..."
              className="h-9 w-full text-sm outline-none"
            />
          </label>
          <select
            value={positionFilter}
            onChange={(e) => setPositionFilter(e.target.value)}
            className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
          >
            <option value="all">Tất cả vị trí</option>
            <option value="home_hero">Trang chủ (Hero)</option>
            <option value="category_top">Đầu trang danh mục</option>
            <option value="promo_strip">Dải khuyến mãi</option>
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Đang tải danh sách banner...
          </div>
        ) : filteredBanners.length === 0 ? (
          <div className="p-12 text-center">
            <ImageIcon className="mx-auto size-9 text-muted-foreground" />
            <p className="mt-3 font-semibold">Chưa có banner nào</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Bấm &quot;Thêm banner&quot; để tạo banner hiển thị cho storefront.
            </p>
          </div>
        ) : (
          <div role="region" aria-label="Bảng dữ liệu" tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Banner</th>
                  <th className="px-5 py-3">Vị trí</th>
                  <th className="px-5 py-3">Thứ tự</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredBanners.map((banner) => (
                  <tr key={banner.id} className="hover:bg-muted/30">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={banner.image_url}
                          alt={banner.title}
                          className="h-12 w-20 rounded-lg border object-cover"
                        />
                        <div>
                          <p className="font-medium">{banner.title}</p>
                          {banner.link_url && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {banner.link_url}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-muted-foreground">
                      {POSITION_LABELS[banner.position] || banner.position}
                    </td>
                    <td className="px-5 py-4">{banner.sort_order}</td>
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(banner)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          banner.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {banner.is_active ? 'Đang hiển thị' : 'Đang ẩn'}
                      </button>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(banner)}
                          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs hover:bg-muted"
                        >
                          <Pencil className="size-3.5" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(banner)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="size-3.5" />
                          Xóa
                        </button>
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
