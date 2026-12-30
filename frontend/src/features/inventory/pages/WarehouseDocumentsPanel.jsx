import { useEffect, useState } from 'react'
import { ClipboardList, Plus, RefreshCw, X } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { Button } from '../../../components/ui/button.jsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog.jsx'
import { WarehouseService } from '../WarehouseService.js'

const types = [
  { value: '', label: 'Tất cả phiếu' },
  { value: 'receipt', label: 'Phiếu nhập' },
  { value: 'issue', label: 'Phiếu xuất' },
  { value: 'adjustment', label: 'Điều chỉnh' },
]

const typeLabels = { receipt: 'Nhập kho', issue: 'Xuất kho', adjustment: 'Điều chỉnh' }
const statusLabels = {
  completed: 'Hoàn tất',
  pending_approval: 'Chờ Manager duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
}
const formatDate = (value) =>
  value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—'

export default function WarehouseDocumentsPanel({ role, rows, onStockChanged }) {
  const [documents, setDocuments] = useState([])
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formType, setFormType] = useState('')
  const [variantId, setVariantId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [delta, setDelta] = useState(1)
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [reviewDocument, setReviewDocument] = useState(null)
  const [reviewNote, setReviewNote] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    WarehouseService.listDocuments({ type, status, perPage: 100 }).then(
      (result) => {
        if (!active) return
        setDocuments(result.items)
        setError('')
      },
      (requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || requestError.message || 'Không thể tải danh sách phiếu kho.')
      },
    ).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [type, status, reloadKey])

  const refresh = () => {
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const startCreate = (nextType) => {
    setFormType(nextType)
    setVariantId(String(rows[0]?.variant_id ?? ''))
    setQuantity(1)
    setDelta(1)
    setReason('')
    setFormError('')
  }

  const submitDocument = async (event) => {
    event.preventDefault()
    if (!variantId || !reason.trim()) {
      setFormError('Chọn biến thể và nhập lý do để tiếp tục.')
      return
    }
    if (formType === 'adjustment' && (!Number.isInteger(Number(delta)) || Number(delta) === 0)) {
      setFormError('Số lượng điều chỉnh phải là số nguyên khác 0.')
      return
    }
    if (formType !== 'adjustment' && (!Number.isInteger(Number(quantity)) || Number(quantity) < 1)) {
      setFormError('Số lượng phải là số nguyên lớn hơn 0.')
      return
    }

    setSaving(true)
    setFormError('')
    const payload = {
      reason: reason.trim(),
      items: [formType === 'adjustment'
        ? { variant_id: Number(variantId), delta: Number(delta) }
        : { variant_id: Number(variantId), quantity: Number(quantity) }],
    }

    try {
      if (formType === 'receipt') await WarehouseService.createReceipt(payload)
      if (formType === 'issue') await WarehouseService.createIssue(payload)
      if (formType === 'adjustment') await WarehouseService.requestAdjustment(payload)
      setFormType('')
      setNotice(formType === 'adjustment' ? 'Đã gửi yêu cầu điều chỉnh để Manager duyệt.' : 'Đã tạo phiếu kho.')
      setLoading(true)
      setReloadKey((key) => key + 1)
      if (formType !== 'adjustment') onStockChanged()
    } catch (requestError) {
      setFormError(requestError.response?.data?.message || requestError.message || 'Không thể tạo phiếu kho.')
    } finally {
      setSaving(false)
    }
  }

  const submitReview = async (decision) => {
    if (!reviewDocument) return
    setReviewing(true)
    setReviewError('')
    try {
      await WarehouseService.reviewAdjustment(reviewDocument.id, decision, reviewNote.trim())
      setNotice(decision === 'approve' ? 'Đã duyệt yêu cầu điều chỉnh.' : 'Đã từ chối yêu cầu điều chỉnh.')
      setReviewDocument(null)
      setReviewNote('')
      setLoading(true)
      setReloadKey((key) => key + 1)
      if (decision === 'approve') onStockChanged()
    } catch (requestError) {
      setReviewError(requestError.response?.data?.message || requestError.message || 'Không thể xử lý yêu cầu điều chỉnh.')
    } finally {
      setReviewing(false)
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Phiếu kho</h2>
          <p className="text-sm text-muted-foreground">Nhập, xuất và gửi yêu cầu điều chỉnh tồn kho.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => startCreate('receipt')}><Plus className="size-4" /> Tạo phiếu nhập</Button>
          <Button variant="outline" onClick={() => startCreate('issue')}><Plus className="size-4" /> Tạo phiếu xuất</Button>
          <Button onClick={() => startCreate('adjustment')}><Plus className="size-4" /> Yêu cầu điều chỉnh</Button>
        </div>
      </div>

      {notice && (
        <div role="status" className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}<button aria-label="Đóng thông báo" onClick={() => setNotice('')}><X className="size-4" /></button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 rounded-xl border bg-background p-3">
        {types.map((item) => (
          <Button key={item.value} size="sm" variant={type === item.value ? 'default' : 'outline'} onClick={() => { setLoading(true); setType(item.value) }}>
            {item.label}
          </Button>
        ))}
        <select aria-label="Lọc phiếu theo trạng thái" value={status} onChange={(event) => { setLoading(true); setStatus(event.target.value) }} className="ml-auto h-9 rounded-lg border bg-background px-3 text-sm">
          <option value="">Mọi trạng thái</option>
          <option value="completed">Hoàn tất</option>
          <option value="pending_approval">Chờ duyệt</option>
          <option value="approved">Đã duyệt</option>
          <option value="rejected">Từ chối</option>
        </select>
        <Button variant="ghost" size="icon" aria-label="Tải lại phiếu kho" onClick={refresh} disabled={loading}><RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /></Button>
      </div>

      {loading ? <LoadingState message="Đang tải danh sách phiếu…" /> : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : documents.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Chưa có phiếu kho" description="Phiếu nhập, xuất và yêu cầu điều chỉnh sẽ được lưu tại đây." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-background">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-4 py-3">Mã phiếu</th><th className="px-4 py-3">Loại</th><th className="px-4 py-3">Nội dung</th><th className="px-4 py-3">Ngày tạo</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3 text-right">Thao tác</th></tr>
            </thead>
            <tbody className="divide-y">
              {documents.map((document) => (
                <tr key={document.id}>
                  <td className="px-4 py-4 font-medium">{document.code || `WH-${document.id}`}</td>
                  <td className="px-4 py-4">{typeLabels[document.type] || document.type}</td>
                  <td className="max-w-64 px-4 py-4 text-muted-foreground">
                    <div>{document.reason}</div>
                    <div className="mt-1 text-xs">{document.items?.map((item) => `${item.sku || `VAR-${item.variant_id}`}: ${item.delta ?? item.quantity}`).join(' · ')}</div>
                    {document.review_note && <div className="mt-1 text-xs">Ghi chú duyệt: {document.review_note}</div>}
                  </td>
                  <td className="px-4 py-4">{formatDate(document.created_at)}</td>
                  <td className="px-4 py-4"><span className="rounded-full bg-muted px-2.5 py-1 text-xs">{statusLabels[document.status] || document.status}</span></td>
                  <td className="px-4 py-4 text-right">
                    {role === 'manager' && document.type === 'adjustment' && document.status === 'pending_approval' ? (
                      <Button size="sm" onClick={() => { setReviewDocument(document); setReviewNote(''); setReviewError('') }}>Duyệt yêu cầu</Button>
                    ) : <span className="text-muted-foreground">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={Boolean(formType)} onOpenChange={(open) => { if (!open && !saving) setFormType('') }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{formType === 'receipt' ? 'Tạo phiếu nhập kho' : formType === 'issue' ? 'Tạo phiếu xuất kho' : 'Yêu cầu điều chỉnh tồn kho'}</DialogTitle>
            <DialogDescription>
              {formType === 'adjustment' ? 'Yêu cầu sẽ chờ Manager duyệt trước khi cập nhật tồn.' : 'Phiếu được ghi nhận ngay sau khi tạo.'}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submitDocument}>
            <label className="block space-y-1.5 text-sm font-medium">
              Biến thể sản phẩm
              <select required value={variantId} onChange={(event) => setVariantId(event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 font-normal">
                <option value="">Chọn biến thể</option>
                {rows.map((row) => <option key={row.variant_id} value={row.variant_id}>{row.product?.name} · {row.sku || `VAR-${row.variant_id}`} · còn {row.available}</option>)}
              </select>
            </label>
            {formType === 'adjustment' ? (
              <label className="block space-y-1.5 text-sm font-medium">Số lượng tăng / giảm
                <input type="number" required value={delta} onChange={(event) => setDelta(event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 font-normal" />
                <span className="block text-xs font-normal text-muted-foreground">Số dương để tăng, số âm để giảm.</span>
              </label>
            ) : (
              <label className="block space-y-1.5 text-sm font-medium">Số lượng
                <input type="number" min="1" step="1" required value={quantity} onChange={(event) => setQuantity(event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 font-normal" />
              </label>
            )}
            <label className="block space-y-1.5 text-sm font-medium">Lý do
              <textarea required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} rows={3} className="w-full rounded-lg border bg-background px-3 py-2 font-normal" placeholder="Nhập lý do nghiệp vụ" />
            </label>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setFormType('')} disabled={saving}>Hủy</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Đang lưu…' : formType === 'adjustment' ? 'Gửi yêu cầu' : 'Tạo phiếu'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(reviewDocument)} onOpenChange={(open) => { if (!open && !reviewing) setReviewDocument(null) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Duyệt yêu cầu điều chỉnh</DialogTitle>
            <DialogDescription>{reviewDocument?.code} · {reviewDocument?.reason}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              {reviewDocument?.items?.map((item) => <p key={item.id}>SKU {item.sku || `VAR-${item.variant_id}`}: {item.delta > 0 ? '+' : ''}{item.delta}</p>)}
            </div>
            <label className="block space-y-1.5 text-sm font-medium">Ghi chú duyệt (không bắt buộc)
              <textarea maxLength={1000} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} rows={3} className="w-full rounded-lg border bg-background px-3 py-2 font-normal" />
            </label>
            {reviewError && <p role="alert" className="text-sm text-destructive">{reviewError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => submitReview('reject')} disabled={reviewing}>Từ chối</Button>
              <Button onClick={() => submitReview('approve')} disabled={reviewing}>{reviewing ? 'Đang xử lý…' : 'Duyệt và cập nhật kho'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
