import { useEffect, useState } from 'react'
import { Check, CircleDollarSign, ClipboardCheck, RefreshCw } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { Button } from '../../../components/ui/button.jsx'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog.jsx'
import PortalShell from '../../promo/components/PortalShell.jsx'
import { managerReviewService } from '../managerReviewService.js'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value || 0)

const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(value),
      )
    : '—'

const requestLabels = {
  cancel: 'Hủy đơn sau xác nhận',
  return: 'Đổi / trả hàng',
  refund: 'Hoàn tiền',
  pos_void: 'Hủy giao dịch POS',
  special: 'Đơn đặc biệt',
}

export default function ManagerReviewQueuePage({ kind }) {
  const isRefund = kind === 'refund'
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState(null)
  const [decisionNote, setDecisionNote] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let active = true
    managerReviewService
      .list(kind)
      .then(
        (result) => {
          if (!active) return
          setItems(result.items)
          setError('')
        },
        (requestError) => {
          if (!active) return
          setError(
            requestError.response?.data?.message ||
              requestError.message ||
              'Không thể tải danh sách yêu cầu.',
          )
        },
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [kind, reloadKey])

  const refresh = () => {
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const approveRefund = async (item) => {
    setBusyId(item.id)
    setActionError('')
    try {
      await managerReviewService.approveRefund(item.requestId)
      setNotice(`Đã duyệt hoàn tiền cho ${item.orderCode}.`)
      setLoading(true)
      setReloadKey((key) => key + 1)
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message ||
          requestError.message ||
          'Không thể duyệt hoàn tiền.',
      )
    } finally {
      setBusyId(null)
    }
  }

  const rejectRefund = async () => {
    if (!selected || !decisionNote.trim()) {
      setActionError('Vui lòng nhập lý do từ chối để khách hàng biết quyết định.')
      return
    }
    setBusyId(selected.id)
    setActionError('')
    try {
      await managerReviewService.decideOrderRequest(selected.requestId, 'rejected', decisionNote)
      setNotice(`Đã từ chối yêu cầu ${selected.orderCode}. Lý do đã được gửi đến khách hàng.`)
      setSelected(null)
      setDecisionNote('')
      setLoading(true)
      setReloadKey((key) => key + 1)
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message ||
          requestError.message ||
          'Không thể từ chối yêu cầu hoàn tiền.',
      )
    } finally {
      setBusyId(null)
    }
  }

  const decidePosVoid = async (decision) => {
    if (!selected) return
    setBusyId(selected.id)
    setActionError('')
    try {
      await managerReviewService.decideOrderRequest(selected.requestId, decision, decisionNote)
      setNotice(
        decision === 'approved'
          ? `Đã duyệt hủy bill ${selected.orderCode}; hệ thống đã ghi nhận hoàn tiền và hoàn kho.`
          : `Đã từ chối yêu cầu hủy bill ${selected.orderCode}.`,
      )
      setSelected(null)
      setLoading(true)
      setReloadKey((key) => key + 1)
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message ||
          requestError.message ||
          'Không thể xử lý yêu cầu hủy bill.',
      )
    } finally {
      setBusyId(null)
    }
  }

  const decideSpecial = async (decision) => {
    if (!selected) return
    setBusyId(selected.id)
    setActionError('')
    try {
      await managerReviewService.decideSpecial(selected.orderId, decision, decisionNote)
      setNotice(
        decision === 'approve'
          ? `Đã duyệt yêu cầu ${selected.orderCode}.`
          : `Đã từ chối yêu cầu ${selected.orderCode}.`,
      )
      setSelected(null)
      setLoading(true)
      setReloadKey((key) => key + 1)
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message || requestError.message || 'Không thể xử lý yêu cầu.',
      )
    } finally {
      setBusyId(null)
    }
  }

  const title = isRefund ? 'Duyệt hoàn tiền' : 'Duyệt đơn đặc biệt'
  const subtitle = isRefund
    ? 'Rà soát hoàn tiền và yêu cầu hủy bill POS.'
    : 'Xem xét yêu cầu đơn hàng cần Manager phê duyệt.'

  return (
    <PortalShell
      title={title}
      subtitle={subtitle}
      actions={
        <Button variant="outline" onClick={refresh} disabled={loading}>
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Tải lại
        </Button>
      }
    >
      <section className="space-y-4">
        {notice && (
          <p
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {notice}
          </p>
        )}
        {actionError && !selected && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          >
            {actionError}
          </p>
        )}
        {loading ? (
          <LoadingState message="Đang tải yêu cầu chờ duyệt…" />
        ) : error ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={isRefund ? CircleDollarSign : ClipboardCheck}
            title={
              isRefund
                ? 'Không có yêu cầu hoàn tiền hoặc hủy bill POS chờ duyệt'
                : 'Không có yêu cầu đặc biệt chờ duyệt'
            }
            description="Yêu cầu mới sẽ xuất hiện tại đây khi khách hàng gửi hoặc đơn hàng được chuyển cấp."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-background">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Đơn hàng</th>
                  <th className="px-4 py-3">Khách hàng</th>
                  <th className="px-4 py-3">Yêu cầu</th>
                  <th className="px-4 py-3">Lý do</th>
                  <th className="px-4 py-3">Thời gian</th>
                  {isRefund && <th className="px-4 py-3">Số tiền</th>}
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-4 font-medium">{item.orderCode}</td>
                    <td className="px-4 py-4">{item.customer}</td>
                    <td className="px-4 py-4">
                      {requestLabels[item.requestType] || item.requestType}
                    </td>
                    <td className="max-w-72 px-4 py-4 text-muted-foreground">
                      {item.reason || 'Không có ghi chú'}
                    </td>
                    <td className="px-4 py-4">{formatDate(item.createdAt)}</td>
                    {isRefund && <td className="px-4 py-4 font-medium">{money(item.amount)}</td>}
                    <td className="px-4 py-4 text-right">
                      {isRefund && item.requestType !== 'pos_void' ? (
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === item.id}
                            onClick={() => {
                              setSelected(item)
                              setDecisionNote('')
                              setActionError('')
                            }}
                          >
                            Từ chối
                          </Button>
                          <Button
                            size="sm"
                            disabled={busyId === item.id}
                            onClick={() => approveRefund(item)}
                          >
                            <Check className="size-4" />{' '}
                            {busyId === item.id ? 'Đang xử lý…' : 'Duyệt hoàn tiền'}
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelected(item)
                            setDecisionNote('')
                            setActionError('')
                          }}
                        >
                          {item.requestType === 'pos_void' ? 'Xem yêu cầu hủy bill' : 'Xem xét'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Dialog
          open={Boolean(selected)}
          onOpenChange={(open) => {
            if (!open && busyId === null) setSelected(null)
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {selected?.requestType === 'pos_void'
                  ? 'Xem yêu cầu hủy bill POS'
                  : isRefund
                    ? 'Từ chối yêu cầu hoàn tiền'
                    : 'Xem xét yêu cầu đơn đặc biệt'}
              </DialogTitle>
              <DialogDescription>
                {selected?.orderCode} ·{' '}
                {requestLabels[selected?.requestType] || selected?.requestType}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p>
                  <span className="font-medium">Khách hàng:</span> {selected?.customer}
                </p>
                <p className="mt-2">
                  <span className="font-medium">Lý do:</span>{' '}
                  {selected?.reason || 'Không có ghi chú'}
                </p>
              </div>
              <label className="block space-y-1.5 text-sm font-medium">
                {isRefund && selected?.requestType !== 'pos_void'
                  ? 'Lý do từ chối (bắt buộc)'
                  : 'Ghi chú quyết định'}
                <textarea
                  maxLength={1000}
                  value={decisionNote}
                  onChange={(event) => setDecisionNote(event.target.value)}
                  rows={3}
                  className="w-full rounded-lg border bg-background px-3 py-2 font-normal"
                />
              </label>
              {actionError && (
                <p role="alert" className="text-sm text-destructive">
                  {actionError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                {isRefund && selected?.requestType !== 'pos_void' ? (
                  <Button
                    variant="outline"
                    disabled={busyId === selected?.id}
                    onClick={rejectRefund}
                  >
                    {busyId === selected?.id ? 'Đang xử lý…' : 'Xác nhận từ chối'}
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      disabled={busyId === selected?.id}
                      onClick={() =>
                        selected?.requestType === 'pos_void'
                          ? decidePosVoid('rejected')
                          : decideSpecial('reject')
                      }
                    >
                      Từ chối
                    </Button>
                    <Button
                      disabled={busyId === selected?.id}
                      onClick={() =>
                        selected?.requestType === 'pos_void'
                          ? decidePosVoid('approved')
                          : decideSpecial('approve')
                      }
                    >
                      {busyId === selected?.id ? 'Đang xử lý…' : 'Duyệt yêu cầu'}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </section>
    </PortalShell>
  )
}
