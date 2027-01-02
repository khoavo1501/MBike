import { useEffect, useState } from 'react'
import { BookOpen, Pencil, Plus, RefreshCw, RotateCw, Search, Trash2 } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { Button } from '../../../components/ui/button.jsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog.jsx'
import PortalShell from '../../promo/components/PortalShell.jsx'
import ChatAdminTabs from '../components/ChatAdminTabs.jsx'
import { knowledgeService } from '../knowledgeService.js'

const SOURCE_TYPES = [
  ['product', 'Sản phẩm'],
  ['faq', 'FAQ'],
  ['policy', 'Chính sách'],
  ['manual', 'Hướng dẫn'],
]

const SOURCE_LABELS = Object.fromEntries(SOURCE_TYPES)

const STATUS_LABELS = {
  active: 'Đang dùng',
  archived: 'Lưu trữ',
}

const EMPTY_FORM = {
  title: '',
  source_type: 'faq',
  product_id: '',
  content: '',
  status: 'active',
}

const formatDateTime = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

const formatReindexResult = (label, stats) => {
  const matched = stats?.documents_matched ?? 0
  const indexed = stats?.documents_indexed ?? 0
  const skipped = stats?.documents_skipped ?? 0
  const chunksCreated = stats?.chunks_created ?? 0
  const chunksEmbedded = stats?.chunks_embedded ?? 0
  return `${label}: khớp ${matched} tài liệu, xử lý ${indexed}, bỏ qua ${skipped}, tạo ${chunksCreated} đoạn, embedding ${chunksEmbedded} đoạn.`
}

function StatusBadge({ status }) {
  const isActive = status === 'active'
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
        isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {STATUS_LABELS[status] || status}
    </span>
  )
}

export default function ManagerKnowledgePage() {
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [sourceType, setSourceType] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [reindexBusy, setReindexBusy] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [products, setProducts] = useState([])
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    knowledgeService
      .listDocuments({
        q: debouncedQuery,
        source_type: sourceType,
        status: statusFilter,
        page,
        perPage: 20,
      })
      .then(
        (result) => {
          if (!active) return
          setItems(result.items)
          setMeta(result.meta)
          setError('')
        },
        (requestError) => {
          if (!active) return
          setError(requestError.message || 'Không thể tải danh sách tài liệu tri thức.')
        },
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [debouncedQuery, sourceType, statusFilter, page, reloadKey])

  const reload = () => {
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const changeSourceType = (value) => {
    setActionError('')
    setLoading(true)
    setSourceType(value)
    setPage(1)
  }

  const changeStatusFilter = (value) => {
    setActionError('')
    setLoading(true)
    setStatusFilter(value)
    setPage(1)
  }

  const changePage = (nextPage) => {
    if (nextPage < 1) return
    setLoading(true)
    setPage(nextPage)
  }

  const openForm = (document) => {
    setEditing(document || null)
    setForm(
      document
        ? {
            title: document.title || '',
            source_type: document.source_type || 'faq',
            product_id: document.product_id != null ? String(document.product_id) : '',
            content: document.content || '',
            status: document.status || 'active',
          }
        : EMPTY_FORM,
    )
    setFormError('')
    setFormOpen(true)
    if (!products.length) {
      knowledgeService.listProductOptions().then((options) => {
        if (options.length) setProducts(options)
      })
    }
  }

  const submitForm = async (event) => {
    event?.preventDefault()
    if (saving) return
    if (!form.title.trim() || !form.content.trim()) {
      setFormError('Tiêu đề và nội dung là bắt buộc.')
      return
    }
    if (form.source_type === 'product' && !String(form.product_id).trim()) {
      setFormError('Cần nhập ID sản phẩm khi nguồn là product.')
      return
    }
    const payload = {
      title: form.title.trim(),
      source_type: form.source_type,
      product_id: form.source_type === 'product' ? Number(form.product_id) : null,
      content: form.content.trim(),
      status: form.status,
    }
    setSaving(true)
    setFormError('')
    try {
      if (editing) {
        await knowledgeService.updateDocument(editing.id, payload)
        setNotice(`Đã cập nhật tài liệu “${payload.title}”.`)
      } else {
        await knowledgeService.createDocument(payload)
        setNotice(`Đã thêm tài liệu “${payload.title}”. Nhớ chạy reindex để chatbot dùng nội dung mới.`)
      }
      setFormOpen(false)
      setEditing(null)
      setActionError('')
      reload()
    } catch (requestError) {
      setFormError(requestError.message || 'Không thể lưu tài liệu.')
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setActionError('')
    try {
      await knowledgeService.deleteDocument(deleteTarget.id)
      setNotice(`Đã xóa tài liệu “${deleteTarget.title}”.`)
      setDeleteTarget(null)
      reload()
    } catch (requestError) {
      setActionError(requestError.message || 'Không thể xóa tài liệu.')
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const runReindex = async (payload, key, label) => {
    if (reindexBusy) return
    const confirmed = window.confirm(
      `${label}? Việc này gọi AI để tạo embedding và có thể mất vài phút.`,
    )
    if (!confirmed) return
    setReindexBusy(key)
    setActionError('')
    setNotice('')
    try {
      const stats = await knowledgeService.reindex(payload)
      setNotice(formatReindexResult(label, stats))
      reload()
    } catch (requestError) {
      setActionError(requestError.message || 'Không thể reindex kho tri thức.')
    } finally {
      setReindexBusy('')
    }
  }

  const currentPage = Number(meta?.current_page || page)
  const lastPage = Number(meta?.last_page || 1)
  const total = Number(meta?.total || 0)
  const reindexLabel = sourceType ? `nguồn ${SOURCE_LABELS[sourceType]}` : 'toàn bộ tài liệu active'

  return (
    <PortalShell
      title="Chatbot & tri thức"
      subtitle="Quản lý tài liệu nguồn cho chatbot RAG: thêm/sửa/xóa, reindex embedding và theo dõi câu hỏi chưa trả lời."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            disabled={Boolean(reindexBusy)}
            onClick={() =>
              runReindex(
                { source_type: sourceType || null, force: true },
                'all',
                `Reindex ${reindexLabel}`,
              )
            }
          >
            <RotateCw className={`size-4 ${reindexBusy === 'all' ? 'animate-spin' : ''}`} />
            Reindex {reindexLabel}
          </Button>
          <Button onClick={() => openForm(null)}>
            <Plus className="size-4" /> Thêm tài liệu
          </Button>
        </div>
      }
    >
      <ChatAdminTabs />

      <section className="space-y-4">
        {notice && (
          <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </p>
        )}
        {actionError && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {actionError}
          </p>
        )}

        <div className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative block sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm theo tiêu đề hoặc nội dung…"
              aria-label="Tìm tài liệu tri thức"
              className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none focus:border-primary"
            />
          </label>
          <select
            aria-label="Lọc theo nguồn"
            value={sourceType}
            onChange={(event) => changeSourceType(event.target.value)}
            className="rounded-lg border bg-white px-3 py-2 text-sm"
          >
            <option value="">Tất cả nguồn</option>
            {SOURCE_TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(event) => changeStatusFilter(event.target.value)}
            className="rounded-lg border bg-white px-3 py-2 text-sm"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang dùng</option>
            <option value="archived">Lưu trữ</option>
          </select>
        </div>

        {loading ? (
          <LoadingState message="Đang tải tài liệu tri thức…" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Chưa có tài liệu phù hợp"
            description="Thêm tài liệu thủ công hoặc chạy lệnh đồng bộ sản phẩm/trang nội dung để nạp kho tri thức."
            action={
              <Button onClick={() => openForm(null)}>
                <Plus className="size-4" /> Thêm tài liệu
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border bg-background">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Tài liệu</th>
                    <th className="px-4 py-3">Nguồn</th>
                    <th className="px-4 py-3">Đoạn</th>
                    <th className="px-4 py-3">Cập nhật</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((document) => (
                    <tr key={document.id} className="align-top">
                      <td className="max-w-md px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{document.title}</span>
                          <StatusBadge status={document.status} />
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{document.content}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <span className="font-medium">{SOURCE_LABELS[document.source_type] || document.source_type}</span>
                        {document.product_id != null && (
                          <p className="mt-0.5 text-muted-foreground">SP #{document.product_id}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {document.chunks_count ?? 0}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {formatDateTime(document.updated_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={Boolean(reindexBusy) || document.status !== 'active'}
                            title={document.status !== 'active' ? 'Chỉ reindex tài liệu đang dùng' : undefined}
                            onClick={() =>
                              runReindex(
                                { document_id: document.id, force: true },
                                `doc-${document.id}`,
                                `Reindex tài liệu “${document.title}”`,
                              )
                            }
                          >
                            <RotateCw
                              className={`size-3.5 ${reindexBusy === `doc-${document.id}` ? 'animate-spin' : ''}`}
                            />
                            Reindex
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => openForm(document)}>
                            <Pencil className="size-3.5" /> Sửa
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-rose-700 hover:bg-rose-50"
                            onClick={() => setDeleteTarget(document)}
                          >
                            <Trash2 className="size-3.5" /> Xóa
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>
                Tổng {total} tài liệu · Trang {currentPage}/{lastPage}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={loading || currentPage <= 1} onClick={() => changePage(currentPage - 1)}>
                  Trước
                </Button>
                <Button variant="outline" size="sm" disabled={loading || currentPage >= lastPage} onClick={() => changePage(currentPage + 1)}>
                  Sau
                </Button>
                <Button variant="outline" size="sm" disabled={loading} onClick={reload}>
                  <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} /> Tải lại
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      <Dialog open={formOpen} onOpenChange={(open) => !saving && setFormOpen(open)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Sửa tài liệu #${editing.id}` : 'Thêm tài liệu tri thức'}</DialogTitle>
            <DialogDescription>
              Lưu tài liệu không tự tạo embedding; hãy bấm Reindex sau khi lưu để chatbot cập nhật nội dung mới.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitForm} className="space-y-3">
            {formError && (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {formError}
              </p>
            )}
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Tiêu đề</span>
              <input
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                maxLength={255}
                required
                placeholder="Ví dụ: Chính sách đổi trả xe"
                className="w-full rounded-lg border px-3 py-2 outline-none focus:border-primary"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Loại nguồn</span>
                <select
                  value={form.source_type}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      source_type: event.target.value,
                      product_id: event.target.value === 'product' ? current.product_id : '',
                    }))
                  }
                  className="w-full rounded-lg border bg-white px-3 py-2 outline-none focus:border-primary"
                >
                  {SOURCE_TYPES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Trạng thái</span>
                <select
                  value={form.status}
                  onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}
                  className="w-full rounded-lg border bg-white px-3 py-2 outline-none focus:border-primary"
                >
                  <option value="active">Đang dùng</option>
                  <option value="archived">Lưu trữ</option>
                </select>
              </label>
            </div>
            {form.source_type === 'product' && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium">Sản phẩm</span>
                <input
                  value={form.product_id}
                  onChange={(event) => setForm((current) => ({ ...current, product_id: event.target.value.replace(/[^0-9]/g, '') }))}
                  list="knowledge-product-options"
                  inputMode="numeric"
                  required
                  placeholder="Nhập hoặc chọn ID sản phẩm"
                  className="w-full rounded-lg border px-3 py-2 outline-none focus:border-primary"
                />
                <datalist id="knowledge-product-options">
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </datalist>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Tài liệu sản phẩm thường được tạo tự động bởi lệnh đồng bộ; chỉ thêm thủ công khi cần.
                </span>
              </label>
            )}
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Nội dung</span>
              <textarea
                value={form.content}
                onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))}
                rows={10}
                required
                placeholder="Nhập nội dung tài liệu để chatbot trích dẫn khi trả lời khách…"
                className="w-full resize-y rounded-lg border px-3 py-2 outline-none focus:border-primary"
              />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setFormOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Thêm tài liệu'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xóa tài liệu tri thức?</DialogTitle>
            <DialogDescription>
              Tài liệu “{deleteTarget?.title}” và toàn bộ đoạn embedding của nó sẽ bị xóa vĩnh viễn. Chatbot sẽ không còn dùng nội dung này.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Hủy
            </Button>
            <Button
              className="bg-rose-600 text-white hover:bg-rose-700"
              disabled={deleting}
              onClick={() => void confirmDelete()}
            >
              {deleting ? 'Đang xóa…' : 'Xóa tài liệu'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PortalShell>
  )
}
