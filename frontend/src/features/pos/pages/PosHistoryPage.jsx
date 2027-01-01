import { useEffect, useState } from 'react'
import { ArrowLeft, FileDown, Printer, RefreshCw, Search, TriangleAlert } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { Button } from '../../../components/ui/button.jsx'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog.jsx'
import { posService } from '../posService.js'

const money = (value) => new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
}).format(value || 0)

const dateTime = (value) => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—'

const statusLabels = {
  pending: 'Chờ thanh toán',
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy',
  rejected: 'Từ chối',
}
const paymentLabels = { paid: 'Đã thanh toán', unpaid: 'Chưa thanh toán', failed: 'Thất bại', refunded: 'Đã hoàn tiền' }

export default function PosHistoryPage() {
  const { id } = useParams()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [loadedListKey, setLoadedListKey] = useState('')
  const [list, setList] = useState({ items: [], meta: { current_page: 1, last_page: 1, total: 0 } })
  const [loadedOrderId, setLoadedOrderId] = useState(null)
  const [order, setOrder] = useState(null)
  const [error, setError] = useState('')
  const [printError, setPrintError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [voidDialogOpen, setVoidDialogOpen] = useState(false)
  const [voidReason, setVoidReason] = useState('')
  const [voidSubmitting, setVoidSubmitting] = useState(false)
  const [voidError, setVoidError] = useState('')
  const [voidNotice, setVoidNotice] = useState('')
  const isMock = import.meta.env.VITE_DATA_SOURCE === 'mock'
  const listKey = `${query}|${status}|${page}|${reloadKey}`

  useEffect(() => {
    let active = true
    if (id) {
      posService.getBill(id).then(
        (result) => {
          if (!active) return
          if (result.channel !== 'pos') {
            setOrder(null)
            setError('Không tìm thấy bill POS.')
            setLoadedOrderId(id)
            return
          }
          setOrder(result)
          setError('')
          setLoadedOrderId(id)
        },
        (requestError) => {
          if (!active) return
          setOrder(null)
          setError(requestError.response?.data?.message || requestError.message || 'Không thể tải bill POS.')
          setLoadedOrderId(id)
        },
      )
    } else {
      posService.listBills({ query, status, page, perPage: 20 }).then(
        (result) => {
          if (!active) return
          setList(result)
          setError('')
          setLoadedListKey(listKey)
        },
        (requestError) => {
          if (!active) return
          setError(requestError.response?.data?.message || requestError.message || 'Không thể tải lịch sử bill.')
          setLoadedListKey(listKey)
        },
      )
    }
    return () => { active = false }
  }, [id, query, status, page, reloadKey, listKey])

  const loading = id ? loadedOrderId !== id : loadedListKey !== listKey
  const orderDetail = loadedOrderId === id ? order : null
  const voidRequest = orderDetail?.pos_void_request
    || orderDetail?.order_requests?.filter((item) => item.type === 'pos_void').sort((left, right) => right.id - left.id)[0]

  async function downloadPdf() {
    setDownloading(true)
    setPrintError('')
    try {
      const blob = await posService.downloadBillPdf(id)
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `${orderDetail.order_code || `POS-${id}`}.pdf`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000)
    } catch (requestError) {
      setPrintError(requestError.response?.data?.message || requestError.message || 'Không thể tải PDF bill.')
    } finally {
      setDownloading(false)
    }
  }

  async function submitVoidRequest() {
    setVoidSubmitting(true)
    setVoidError('')
    setVoidNotice('')
    try {
      const created = await posService.requestVoid(id, voidReason.trim())
      setOrder((current) => current ? {
        ...current,
        pos_void_request: created,
        order_requests: [created, ...(current.order_requests || [])],
      } : current)
      setVoidDialogOpen(false)
      setVoidReason('')
      setVoidNotice('Đã gửi yêu cầu hủy bill. Bill sẽ được xử lý sau khi Manager duyệt.')
    } catch (requestError) {
      setVoidError(requestError.response?.data?.message || requestError.message || 'Không thể gửi yêu cầu hủy bill.')
    } finally {
      setVoidSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-muted/40">
      <style>{'@media print { .pos-history-no-print { display: none !important; } .pos-history-paper { border: 0 !important; box-shadow: none !important; max-width: none !important; } body { background: white !important; } }'}</style>
      <header className="border-b bg-background px-5 py-4 sm:px-8 pos-history-no-print">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div>
            <Link to="/pos" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Về POS</Link>
            <h1 className="mt-2 text-2xl font-semibold">Lịch sử bill POS</h1>
          </div>
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}><RefreshCw className="size-4" />Tải lại</Button>
        </div>
      </header>

      {id ? (
        <section className="pos-history-paper mx-auto max-w-3xl space-y-5 p-5 sm:p-8">
          {loading ? <LoadingState message="Đang tải bill..." /> : error ? (
            <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
          ) : orderDetail ? (
            <>
              <div className="pos-history-no-print flex flex-wrap items-center justify-between gap-3">
                <Link to="/pos/history" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Lịch sử bill</Link>
                <div className="flex gap-2">
                  {orderDetail.status === 'completed' && orderDetail.payment_status === 'paid' && voidRequest?.status !== 'pending' && (
                    <Button variant="outline" onClick={() => { setVoidError(''); setVoidDialogOpen(true) }}><TriangleAlert className="size-4" />Yêu cầu hủy bill</Button>
                  )}
                  <Button variant="outline" onClick={() => window.print()}><Printer className="size-4" />In bill</Button>
                  {!isMock && orderDetail.payment_status === 'paid' && <Button onClick={downloadPdf} disabled={downloading}><FileDown className="size-4" />{downloading ? 'Đang tải...' : 'Tải PDF'}</Button>}
                </div>
              </div>
              {voidRequest?.status === 'pending' && <p role="status" className="pos-history-no-print rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Yêu cầu hủy bill đang chờ Manager duyệt.</p>}
              {voidRequest?.status === 'rejected' && <p className="pos-history-no-print rounded-lg border bg-muted p-3 text-sm">Yêu cầu hủy trước đó bị từ chối: {voidRequest.decision_note || 'Không có ghi chú.'}</p>}
              {voidNotice && <p role="status" className="pos-history-no-print rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{voidNotice}</p>}
              {printError && <p role="alert" className="pos-history-no-print rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{printError}</p>}

              <article className="rounded-2xl border bg-background p-6 shadow-sm sm:p-8">
                <div className="border-b pb-5 text-center">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">MBike Cycle Studio</p>
                  <h2 className="mt-2 text-2xl font-bold">Hóa đơn bán hàng</h2>
                  <p className="mt-2 text-sm text-muted-foreground">Mã bill: {orderDetail.order_code}</p>
                  <p className="text-sm text-muted-foreground">Thời gian: {dateTime(orderDetail.created_at)}</p>
                </div>
                <div className="grid gap-2 border-b py-5 text-sm sm:grid-cols-2">
                  <p>Khách hàng: <strong>{orderDetail.customer?.name || 'Khách lẻ'}</strong></p>
                  <p>Số điện thoại: <strong>{orderDetail.customer?.phone || '—'}</strong></p>
                  <p>Trạng thái đơn: <strong>{statusLabels[orderDetail.status] || orderDetail.status}</strong></p>
                  <p>Thanh toán: <strong>{paymentLabels[orderDetail.payment_status] || orderDetail.payment_status}</strong></p>
                </div>
                {!orderDetail.items?.length ? <EmptyState title="Bill chưa có sản phẩm" /> : (
                  <div className="overflow-x-auto py-5">
                    <table className="w-full min-w-[520px] text-left text-sm">
                      <thead className="border-b text-xs text-muted-foreground">
                        <tr><th className="pb-3">Sản phẩm</th><th className="pb-3 text-right">SL</th><th className="pb-3 text-right">Đơn giá</th><th className="pb-3 text-right">Thành tiền</th></tr>
                      </thead>
                      <tbody className="divide-y">
                        {orderDetail.items.map((item) => (
                          <tr key={item.id}>
                            <td className="py-3"><p className="font-medium">{item.product_name}</p><p className="text-xs text-muted-foreground">{item.variant_label} · {item.sku}</p></td>
                            <td className="py-3 text-right">{item.quantity}</td>
                            <td className="py-3 text-right">{money(item.unit_price)}</td>
                            <td className="py-3 text-right font-medium">{money(item.line_total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="ml-auto max-w-sm space-y-2 border-t pt-4 text-sm">
                  <p className="flex justify-between"><span>Tạm tính</span><span>{money(orderDetail.subtotal)}</span></p>
                  {Number(orderDetail.discount_total) > 0 && <p className="flex justify-between"><span>Giảm giá</span><span>-{money(orderDetail.discount_total)}</span></p>}
                  <p className="flex justify-between border-t pt-3 text-lg font-bold"><span>Tổng thanh toán</span><span>{money(orderDetail.grand_total)}</span></p>
                </div>
                <p className="mt-8 text-center text-xs text-muted-foreground">Cảm ơn quý khách đã mua hàng tại MBike.</p>
              </article>
            </>
          ) : null}
        </section>
      ) : (
        <section className="mx-auto max-w-5xl space-y-5 p-5 sm:p-8">
          <div className="grid gap-3 rounded-xl border bg-background p-4 sm:grid-cols-[1fr_200px]">
            <label className="flex items-center gap-3 rounded-lg border px-3"><Search className="size-4 text-muted-foreground" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Tìm mã bill, tên hoặc số điện thoại..." className="h-10 w-full outline-none" /></label>
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} className="h-10 rounded-lg border bg-background px-3 text-sm"><option value="">Mọi trạng thái</option><option value="completed">Hoàn tất</option><option value="pending">Chờ thanh toán</option><option value="cancelled">Đã hủy</option></select>
          </div>
          {loading ? <LoadingState message="Đang tải lịch sử bill..." /> : error ? (
            <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
          ) : list.items.length === 0 ? (
            <EmptyState title="Chưa có bill POS" description="Bill mới sẽ xuất hiện tại đây sau khi giao dịch được tạo." />
          ) : (
            <div className="overflow-hidden rounded-xl border bg-background">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-4 py-3">Mã bill</th><th className="px-4 py-3">Khách hàng</th><th className="px-4 py-3">Thời gian</th><th className="px-4 py-3">Thanh toán</th><th className="px-4 py-3 text-right">Tổng tiền</th><th className="px-4 py-3 text-right">Chi tiết</th></tr></thead>
                  <tbody className="divide-y">
                    {list.items.map((bill) => (
                      <tr key={bill.id}>
                        <td className="px-4 py-3 font-semibold">{bill.order_code}</td>
                        <td className="px-4 py-3">{bill.customer?.name || 'Khách lẻ'}</td>
                        <td className="px-4 py-3">{dateTime(bill.created_at)}</td>
                        <td className="px-4 py-3">{paymentLabels[bill.payment_status] || bill.payment_status}</td>
                        <td className="px-4 py-3 text-right font-semibold">{money(bill.grand_total)}</td>
                        <td className="px-4 py-3 text-right"><Link className="font-medium text-primary hover:underline" to={`/pos/history/${bill.id}`}>Mở bill</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="flex items-center justify-between border-t px-4 py-3 text-sm">
                <span className="text-muted-foreground">{list.meta.total ?? list.items.length} bill · Trang {list.meta.current_page ?? page} / {list.meta.last_page ?? 1}</span>
                <div className="flex gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Trước</Button><Button variant="outline" size="sm" disabled={page >= (list.meta.last_page ?? 1)} onClick={() => setPage((current) => current + 1)}>Tiếp</Button></div>
              </footer>
            </div>
          )}
        </section>
      )}

      <Dialog open={voidDialogOpen} onOpenChange={setVoidDialogOpen}>
        <DialogContent className="pos-history-no-print sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Yêu cầu hủy bill</DialogTitle>
            <DialogDescription>Bill chưa bị hủy ngay. Manager sẽ xem lý do và quyết định có duyệt yêu cầu hay không.</DialogDescription>
          </DialogHeader>
          <label className="grid gap-2 text-sm font-medium">Lý do hủy
            <textarea value={voidReason} onChange={(event) => setVoidReason(event.target.value)} maxLength={1000} rows={4} className="rounded-lg border bg-background p-3 font-normal" placeholder="Nhập lý do cần hủy bill..." />
          </label>
          <p className="text-right text-xs text-muted-foreground">{voidReason.length}/1000</p>
          {voidError && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{voidError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoidDialogOpen(false)} disabled={voidSubmitting}>Đóng</Button>
            <Button onClick={submitVoidRequest} disabled={voidSubmitting || !voidReason.trim()}>{voidSubmitting ? 'Đang gửi...' : 'Gửi Manager duyệt'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
