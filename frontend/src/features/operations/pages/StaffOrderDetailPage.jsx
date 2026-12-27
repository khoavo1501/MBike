import { useEffect, useState } from 'react'
import { ArrowLeft, ClipboardList, MapPin, PackageCheck } from 'lucide-react'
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
const money = (value) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value || 0)
const dateTime = (value) => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—'

export default function StaffOrderDetailPage({ role = 'staff' }) {
  const { id } = useParams()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    ordersService.get(id).then(
      (data) => { if (active) { setOrder(data); setLoading(false) } },
      (requestError) => {
        if (!active) return
        setError(requestError.response?.data?.message || 'Không thể tải chi tiết đơn hàng.')
        setLoading(false)
      },
    )
    return () => { active = false }
  }, [id])

  return (
    <main className="min-h-screen bg-muted/50">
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
    </main>
  )
}
