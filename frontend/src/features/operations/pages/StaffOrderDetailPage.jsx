import AccountPortalShell from '../../account/components/AccountPortalShell.jsx'
import { useEffect, useState } from 'react'
import { ArrowLeft, ClipboardList, MapPin, PackageCheck, Send, ShieldAlert } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { ordersService } from '../ordersService.js'

const statusLabels = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  packing: 'Đang đóng gói',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  completed: 'Hoàn tất',
  rejected: 'Đã từ chối',
  cancelled: 'Đã hủy',
}

const paymentLabels = { unpaid: 'Chưa thanh toán', paid: 'Đã thanh toán', failed: 'Thanh toán thất bại', refunded: 'Đã hoàn tiền' }
const nextStatuses = {
  confirmed: ['packing', 'Chuyển sang đóng gói'],
  packing: ['shipping', 'Chuyển sang đang giao'],
  shipping: ['delivered', 'Đánh dấu đã giao'],
  delivered: ['completed', 'Hoàn tất đơn hàng'],
}
const money = (value) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value || 0)
const dateTime = (value) => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—'

export default function StaffOrderDetailPage({ role = 'staff' }) {
  const { id } = useParams()
  const [orderData, setOrderData] = useState(null)
  const [loadedOrderId, setLoadedOrderId] = useState(null)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionNotice, setActionNotice] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionForm, setActionForm] = useState('')
  const [reason, setReason] = useState('')
  const [escalationNote, setEscalationNote] = useState('')
  const loading = loadedOrderId !== id
  const order = loadedOrderId === id ? orderData : null

  useEffect(() => {
    let active = true
    ordersService.get(id).then(
      (data) => {
        if (!active) return
        setOrderData(data)
        setError('')
        setActionError('')
        setActionNotice('')
        setActionForm('')
        setLoadedOrderId(id)
      },
      (requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || 'Không thể tải chi tiết đơn hàng.')
        setLoadedOrderId(id)
      },
    )
    return () => { active = false }
  }, [id])

  async function performAction(action, successMessage) {
    setActionBusy(true)
    setActionError('')
    setActionNotice('')
    try {
      const updated = await action()
      setOrderData(updated)
      setActionForm('')
      setReason('')
      setEscalationNote('')
      setActionNotice(successMessage)
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || 'Không thể cập nhật đơn hàng. Vui lòng thử lại.')
    } finally {
      setActionBusy(false)
    }
  }

  const nextStatus = order ? nextStatuses[order.status] : null

  return (
    <AccountPortalShell title="Chi tiết đơn hàng">
    <div className="min-w-0">
      <header className="border-b bg-white px-5 py-4 sm:px-8">
        <Link to={`/${role}/orders`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="size-4" /> Quay lại danh sách đơn
        </Link>
        <h1 className="mt-2 text-xl font-semibold">Chi tiết đơn hàng</h1>
      </header>

      <div className="mx-auto max-w-6xl space-y-5 p-5 sm:p-8">
        {loading ? <LoadingState message="Đang tải chi tiết đơn..." /> : error ? (
          <ErrorState message={error} />
        ) : !order ? (
          <EmptyState icon={ClipboardList} title="Không tìm thấy đơn hàng" description="Đơn hàng có thể đã bị xóa hoặc đường dẫn không hợp lệ." />
        ) : (
          <>
            <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border bg-white p-5 sm:p-6">
              <div>
                <p className="text-sm text-muted-foreground">Mã đơn hàng</p>
                <h2 className="mt-1 text-2xl font-semibold">{order.order_code}</h2>
                <p className="mt-2 text-sm text-muted-foreground">Tạo lúc {dateTime(order.created_at)}</p>
              </div>
              <span className="rounded-full bg-secondary px-3 py-1.5 text-sm font-medium text-primary">{statusLabels[order.status] || order.status}</span>
            </section>

            <section className="rounded-2xl border bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Thao tác đơn hàng</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Các thao tác hiển thị theo trạng thái hiện tại.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {order.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => performAction(() => ordersService.confirm(order.id), 'Đã xác nhận đơn và cập nhật tồn kho.')}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                      >
                        {actionBusy ? 'Đang xử lý...' : 'Xác nhận đơn'}
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => { setActionForm('reject'); setActionError(''); setActionNotice('') }}
                        className="rounded-lg border border-destructive/30 px-4 py-2 text-sm font-medium text-destructive disabled:opacity-50"
                      >
                        Từ chối
                      </button>
                    </>
                  )}
                  {nextStatus && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => performAction(() => ordersService.updateStatus(order.id, nextStatus[0]), `Đã cập nhật trạng thái: ${statusLabels[nextStatus[0]]}.`)}
                      className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {actionBusy ? 'Đang xử lý...' : nextStatus[1]}
                    </button>
                  )}
                  {role === 'staff' && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => { setActionForm('escalate'); setActionError(''); setActionNotice('') }}
                      className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
                    >
                      <ShieldAlert className="size-4" /> Leo thang lên Manager
                    </button>
                  )}
                </div>
              </div>

              {actionNotice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{actionNotice}</p>}
              {actionError && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{actionError}</p>}
              {order.escalated_to && <p className="mt-4 text-sm text-muted-foreground">Đơn đã được chuyển đến Manager (mã tài khoản {order.escalated_to}).</p>}

              {actionForm === 'reject' && (
                <form
                  className="mt-4 space-y-3 rounded-xl border border-red-200 bg-red-50/50 p-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    performAction(() => ordersService.reject(order.id, reason.trim()), 'Đã từ chối đơn và giải phóng tồn kho đã giữ.')
                  }}
                >
                  <label htmlFor="order-reject-reason" className="block text-sm font-medium">Lý do từ chối</label>
                  <textarea
                    id="order-reject-reason"
                    required
                    maxLength={1000}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Nhập lý do để lưu vào lịch sử đơn hàng"
                    className="min-h-24 w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" disabled={actionBusy} onClick={() => setActionForm('')} className="rounded-lg border bg-white px-3 py-2 text-sm">Hủy</button>
                    <button type="submit" disabled={actionBusy || !reason.trim()} className="rounded-lg bg-destructive px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{actionBusy ? 'Đang xử lý...' : 'Xác nhận từ chối'}</button>
                  </div>
                </form>
              )}

              {actionForm === 'escalate' && (
                <form
                  className="mt-4 space-y-3 rounded-xl border bg-muted/20 p-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    performAction(() => ordersService.escalate(order.id, escalationNote.trim()), 'Đã chuyển đơn cho Manager xử lý.')
                  }}
                >
                  <label htmlFor="order-escalation-note" className="block text-sm font-medium">Ghi chú cho Manager (không bắt buộc)</label>
                  <textarea
                    id="order-escalation-note"
                    maxLength={1000}
                    value={escalationNote}
                    onChange={(event) => setEscalationNote(event.target.value)}
                    placeholder="Mô tả vấn đề cần Manager hỗ trợ"
                    className="min-h-24 w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" disabled={actionBusy} onClick={() => setActionForm('')} className="rounded-lg border bg-white px-3 py-2 text-sm">Hủy</button>
                    <button type="submit" disabled={actionBusy} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"><Send className="size-4" />{actionBusy ? 'Đang gửi...' : 'Gửi leo thang'}</button>
                  </div>
                </form>
              )}
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
              <section className="overflow-hidden rounded-2xl border bg-white">
                <div className="flex items-center gap-2 border-b px-5 py-4 font-semibold">
                  <PackageCheck className="size-4 text-primary" /> Sản phẩm ({order.items?.length || 0})
                </div>
                {order.items?.length ? (
                  <div className="divide-y">
                    {order.items.map((item) => (
                      <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <div className="min-w-0">
                          <h3 className="font-medium">{item.product_name}</h3>
                          <p className="mt-1 text-sm text-muted-foreground">{item.variant_label} · SKU {item.sku}</p>
                          <p className="mt-1 text-sm text-muted-foreground">{money(item.unit_price)} × {item.quantity}</p>
                        </div>
                        <strong>{money(item.line_total)}</strong>
                      </article>
                    ))}
                  </div>
                ) : <div className="p-5 text-sm text-muted-foreground">Đơn hàng chưa có dòng sản phẩm.</div>}
                <div className="space-y-2 border-t bg-muted/20 px-5 py-4 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Tạm tính</span><span>{money(order.subtotal)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Phí giao hàng</span><span>{money(order.shipping_fee)}</span></div>
                  {order.discount_total > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Giảm giá</span><span>-{money(order.discount_total)}</span></div>}
                  <div className="flex justify-between border-t pt-3 text-base font-semibold"><span>Tổng thanh toán</span><span className="text-primary">{money(order.grand_total)}</span></div>
                </div>
              </section>

              <div className="space-y-5">
                <section className="rounded-2xl border bg-white p-5">
                  <h2 className="font-semibold">Khách hàng</h2>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div><dt className="text-muted-foreground">Họ tên</dt><dd className="mt-1 font-medium">{order.customer?.name || 'Khách lẻ'}</dd></div>
                    <div><dt className="text-muted-foreground">Số điện thoại</dt><dd className="mt-1">{order.customer?.phone || '—'}</dd></div>
                    <div><dt className="text-muted-foreground">Email</dt><dd className="mt-1 break-all">{order.customer?.email || '—'}</dd></div>
                  </dl>
                </section>

                <section className="rounded-2xl border bg-white p-5">
                  <h2 className="flex items-center gap-2 font-semibold"><MapPin className="size-4 text-primary" /> Giao hàng & thanh toán</h2>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div><dt className="text-muted-foreground">Địa chỉ nhận hàng</dt><dd className="mt-1">{order.shipping_address || 'Nhận tại cửa hàng'}</dd></div>
                    <div><dt className="text-muted-foreground">Kênh đặt hàng</dt><dd className="mt-1">{order.channel === 'pos' ? 'Bán tại quầy' : 'Trực tuyến'}</dd></div>
                    <div><dt className="text-muted-foreground">Thanh toán</dt><dd className="mt-1">{paymentLabels[order.payment_status] || order.payment_status} · {order.payment_method || 'Chưa chọn phương thức'}</dd></div>
                    {order.carrier && <div><dt className="text-muted-foreground">Đơn vị vận chuyển</dt><dd className="mt-1">{order.carrier}</dd></div>}
                    {order.tracking_code && <div><dt className="text-muted-foreground">Mã vận đơn</dt><dd className="mt-1">{order.tracking_code}</dd></div>}
                  </dl>
                </section>

                {order.note && <section className="rounded-2xl border bg-white p-5"><h2 className="font-semibold">Ghi chú</h2><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{order.note}</p></section>}
                {order.cancel_reason && <section className="rounded-2xl border border-red-200 bg-red-50 p-5"><h2 className="font-semibold text-red-900">Lý do từ chối/hủy</h2><p className="mt-2 whitespace-pre-wrap text-sm text-red-800">{order.cancel_reason}</p></section>}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
    </AccountPortalShell>
  )
}
