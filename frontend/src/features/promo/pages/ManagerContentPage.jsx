import { useEffect, useMemo, useState } from 'react'
import { Check, Eye, FileText, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import PortalShell from '../components/PortalShell.jsx'
import { promoService } from '../promoService.js'

const EMPTY_FORM = {
  slug: '',
  title: '',
  content: '',
  is_published: true,
}

const PRESET_SLUGS = [
  { slug: 'about', title: 'Về MBike Cycle Studio' },
  { slug: 'faq', title: 'Câu hỏi thường gặp (FAQ)' },
  { slug: 'warranty', title: 'Chính sách bảo hành' },
  { slug: 'return-policy', title: 'Chính sách đổi trả' },
]

export default function ManagerContentPage() {
  const [pages, setPages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')

  const [editingPage, setEditingPage] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const loadPages = async () => {
    setLoading(true)
    setError('')
    try {
      const items = await promoService.listInternalPages()
      setPages(items)
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách trang nội dung.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    promoService
      .listInternalPages()
      .then((items) => {
        if (!cancelled) setPages(items)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Không thể tải danh sách trang nội dung.')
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

  const openCreate = (preset) => {
    setEditingPage(null)
    setForm({
      slug: preset?.slug || '',
      title: preset?.title || '',
      content: '',
      is_published: true,
    })
    setFormError('')
    setFormOpen(true)
  }

  const openEdit = (page) => {
    setEditingPage(page)
    setForm({
      slug: page.slug || '',
      title: page.title || '',
      content: page.content || '',
      is_published: Boolean(page.is_published),
    })
    setFormError('')
    setFormOpen(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')

    const payload = {
      slug: form.slug.trim().toLowerCase(),
      title: form.title.trim(),
      content: form.content,
      is_published: Boolean(form.is_published),
    }

    try {
      if (editingPage) {
        await promoService.updatePage(editingPage.id, payload)
        showNotice('Đã cập nhật trang nội dung.')
      } else {
        await promoService.createPage(payload)
        showNotice('Đã tạo trang nội dung mới.')
      }
      setFormOpen(false)
      await loadPages()
    } catch (err) {
      setFormError(
        err.response?.data?.message || 'Không thể lưu trang nội dung. Kiểm tra lại slug/dữ liệu.',
      )
    } finally {
      setSaving(false)
    }
  }

  const handleTogglePublished = async (page) => {
    try {
      await promoService.updatePage(page.id, { is_published: !page.is_published })
      showNotice(page.is_published ? 'Đã chuyển sang bản nháp.' : 'Đã xuất bản trang.')
      await loadPages()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể đổi trạng thái xuất bản.')
    }
  }

  const handleDelete = async (page) => {
    if (!window.confirm(`Xóa trang nội dung "${page.title}" (${page.slug})?`)) return
    try {
      await promoService.deletePage(page.id)
      showNotice('Đã xóa trang nội dung.')
      await loadPages()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể xóa trang nội dung.')
    }
  }

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase()
    return pages.filter(
      (item) =>
        !q || item.title?.toLowerCase().includes(q) || item.slug?.toLowerCase().includes(q),
    )
  }, [pages, query])

  const publicUrlFor = (slug) => {
    if (slug === 'about') return '/about'
    if (slug === 'faq') return '/faq'
    return `/policies/${slug}`
  }

  return (
    <PortalShell
      title="Quản lý Nội dung Website"
      subtitle="Quản lý trang giới thiệu, FAQ, chính sách bảo hành và đổi trả"
      actions={
        <button
          type="button"
          onClick={() => openCreate()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#102d24] px-4 py-2 text-sm font-semibold text-white hover:bg-[#184436]"
        >
          <Plus className="size-4" />
          Tạo trang mới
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
              {editingPage
                ? `Chỉnh sửa trang: ${editingPage.slug}`
                : 'Tạo trang nội dung mới'}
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

          {!editingPage && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Mẫu nhanh:</span>
              {PRESET_SLUGS.map((preset) => (
                <button
                  key={preset.slug}
                  type="button"
                  onClick={() => openCreate(preset)}
                  className="rounded-full border px-3 py-1 text-xs hover:bg-muted"
                >
                  {preset.slug}
                </button>
              ))}
            </div>
          )}

          {formError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium">Slug đường dẫn *</label>
              <input
                type="text"
                required
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                placeholder="warranty"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-sm font-medium">Tiêu đề trang *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Chính sách bảo hành"
                className="mt-1.5 h-10 w-full rounded-xl border px-3 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium">Nội dung *</label>
              <textarea
                required
                rows={8}
                value={form.content}
                onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                placeholder="Nhập nội dung trang (tách đoạn bằng 2 lần xuống dòng)..."
                className="mt-1.5 w-full rounded-xl border p-3.5 text-sm leading-6 outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-center">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={form.is_published}
                  onChange={(e) => setForm((p) => ({ ...p, is_published: e.target.checked }))}
                  className="size-4 rounded border"
                />
                Xuất bản công khai
              </label>
            </div>

            <div className="flex justify-end gap-2">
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
                {saving ? 'Đang lưu...' : editingPage ? 'Lưu thay đổi' : 'Tạo trang'}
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
              placeholder="Tìm theo slug hoặc tiêu đề..."
              className="h-9 w-full text-sm outline-none"
            />
          </label>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Đang tải danh sách trang nội dung...
          </div>
        ) : filteredPages.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="mx-auto size-9 text-muted-foreground" />
            <p className="mt-3 font-semibold">Chưa có trang nội dung nào</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Tạo các trang `about`, `faq`, `warranty`, `return-policy` để hiển thị cho khách.
            </p>
          </div>
        ) : (
          <div role="region" aria-label="Bảng dữ liệu" tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Slug</th>
                  <th className="px-5 py-3">Tiêu đề</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredPages.map((page) => (
                  <tr key={page.id} className="hover:bg-muted/30">
                    <td className="px-5 py-4 font-mono text-xs font-semibold text-primary">
                      {page.slug}
                    </td>
                    <td className="px-5 py-4 font-medium">{page.title}</td>
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => void handleTogglePublished(page)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          page.is_published
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {page.is_published ? 'Đã xuất bản' : 'Bản nháp'}
                      </button>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex gap-2">
                        <a
                          href={publicUrlFor(page.slug)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs hover:bg-muted"
                        >
                          <Eye className="size-3.5" />
                          Xem
                        </a>
                        <button
                          type="button"
                          onClick={() => openEdit(page)}
                          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs hover:bg-muted"
                        >
                          <Pencil className="size-3.5" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(page)}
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
