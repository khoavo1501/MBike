import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Bike, Download, Printer, Search } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { Button } from '../../../components/ui/button.jsx'
import { useAuthStore } from '../../../store/authStore.js'
import { posHistoryService } from '../posHistoryService.js'
import { posStripeService } from '../posStripeService.js'

const money = (amount) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0)

const dateTime = (value) =>
  value
    ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(value),
      )
    : '—'

const statusLabels = {
  pending: 'Chờ thanh toán',
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy',
  failed: 'Thất bại',
}

const paymentLabels = {
  paid: 'Đã thanh toán',
  unpaid: 'Chưa thanh toán',
  refunded: 'Đã hoàn tiền',
  failed: 'Thanh toán thất bại',
}

export default function PosHistoryPage() {
  const { id } = useParams()
  const role = useAuthStore((state) => state.role)
  const [items, setItems] = useState([])
  const [order, setOrder] = useState(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [loadedRequestKey, setLoadedRequestKey] = useState('')
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [voidReason, setVoidReason] = useState('')
  const [requestingVoid, setRequestingVoid] = useState(false)
  const [voidError, setVoidError] = useState('')
  const [voidNotice, setVoidNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const requestKey = `${id || 'list'}:${page}:${query}:${status}:${reloadKey}`
  const loading = loadedRequestKey !== requestKey

  useEffect(() => {
    let active = true

    const request = id
      ? posHistoryService.get(id).then((result) => {
          if (result.channel !== 'pos') throw new Error('Đây không phải bill POS.')
          if (active) {
            setOrder(result)
            setError('')
          }
        })
      : posHistoryService.list({ page, q: query, status }).then((result) => {
          if (active) {
            setItems(result.items)
            setMeta(result.meta)
            setError('')
          }
        })

    request
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              requestError.message ||
              'Không thể tải dữ liệu bill POS.',
          )
        }
      })
      .finally(() => {
        if (active) setLoadedRequestKey(requestKey)
      })

    return () => {
      active = false
    }
  }, [id, page, query, status, reloadKey, requestKey])

  const downloadBill = async () => {
    if (!order || order.payment_status !== 'paid' || downloading) return
    setDownloading(true)
    setError('')
    try {
      await posStripeService.downloadBill(order.id)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không thể tải bill PDF.')
    } finally {
      setDownloading(false)
    }
  }

  const requestVoid = async (event) => {
    event.preventDefault()
    if (!order || requestingVoid || !voidReason.trim()) return

    setRequestingVoid(true)
    setVoidError('')
    setVoidNotice('')
    try {
      const created = await posHistoryService.requestVoid(order.id, voidReason.trim())
      setOrder((current) =>
        current ? { ...current, requests: [created, ...(current.requests || [])] } : current,
      )
      setVoidReason('')
      setVoidNotice('Đã gửi yêu cầu hủy bill. Bill sẽ được xử lý sau khi Manager duyệt.')
    } catch (requestError) {
      setVoidError(
        requestError.response?.data?.message ||
          requestError.response?.data?.errors?.reason?.[0] ||
          'Không thể gửi yêu cầu hủy bill.',
      )
    } finally {
      setRequestingVoid(false)
    }
  }

  if (loading)
    return (
      <main className="mx-auto max-w-5xl p-6">
        <LoadingState message="Đang tải bill POS…" />
      </main>
    )
  if (error)
    return (
      <main className="mx-auto max-w-5xl space-y-4 p-6">
        <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
        <Link className="text-sm font-medium text-primary" to={id ? '/pos/history' : '/pos'}>
          Quay lại
        </Link>
      </main>
    )

  if (id && order) {
    const voidRequest = (order.requests || []).find((request) => request.type === 'pos_void')
    return (
      <main className="mx-auto max-w-3xl space-y-5 p-5 sm:p-8">
        <div className="pos-bill-actions flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/pos/history"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="size-4" /> Lịch sử bill
          </Link>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" /> In bill
            </Button>
            <Button
              onClick={downloadBill}
              disabled={order.payment_status !== 'paid' || downloading}
            >
              <Download className="size-4" /> {downloading ? 'Đang tải…' : 'Tải PDF'}
            </Button>
          </div>
        </div>
        <article className="pos-bill-paper rounded-2xl border bg-white p-6 shadow-sm sm:p-9">
          <header className="border-b pb-5 text-center">
            <div className="mx-auto mb-2 grid size-11 place-items-center rounded-xl bg-primary text-white">
              <Bike className="size-6" />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
              MBike Retail
            </p>
            <h1 className="mt-2 text-2xl font-bold">Hóa đơn bán hàng</h1>
            <p className="mt-1 font-semibold">{order.order_code}</p>
            <p className="mt-1 text-sm text-muted-foreground">{dateTime(order.created_at)}</p>
          </header>
          <div className="grid gap-2 border-b py-4 text-sm sm:grid-cols-2">
            <p>
              <span className="text-muted-foreground">Trạng thái đơn:</span>{' '}
              {statusLabels[order.status] || order.status}
            </p>
            <p>
              <span className="text-muted-foreground">Thanh toán:</span>{' '}
              {paymentLabels[order.payment_status] || order.payment_status}
            </p>
            <p>
              <span className="text-muted-foreground">Phương thức:</span>{' '}
              {order.payment_method === 'cash' ? 'Tiền mặt' : 'Stripe'}
            </p>
            {order.coupon_code && (
              <p>
                <span className="text-muted-foreground">Mã giảm giá:</span> {order.coupon_code}
              </p>
            )}
          </div>
          <div className="divide-y">
            {(order.items || []).map((item) => (
              <div key={item.id} className="flex justify-between gap-4 py-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{item.product_name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.variant_label || item.sku} · {money(item.unit_price)} × {item.quantity}
                  </p>
                </div>
                <p className="shrink-0 font-medium">{money(item.line_total)}</p>
              </div>
            ))}
          </div>
          <div className="ml-auto grid max-w-sm gap-2 border-t pt-4 text-sm">
            <p className="flex justify-between">
              <span>Tạm tính</span>
              <span>{money(order.subtotal)}</span>
            </p>
            {Number(order.discount_total) > 0 && (
              <p className="flex justify-between text-emerald-700">
                <span>Giảm giá</span>
                <span>−{money(order.discount_total)}</span>
              </p>
            )}
            <p className="flex justify-between border-t pt-2 text-base font-bold">
              <span>Tổng cộng</span>
              <span>{money(order.grand_total)}</span>
            </p>
          </div>
        </article>
        {['staff', 'manager'].includes(role) &&
          order.payment_status === 'paid' &&
          order.status === 'completed' && (
            <section className="pos-bill-actions rounded-xl border bg-white p-5">
              <h2 className="font-semibold">Yêu cầu hủy bill</h2>
              {voidRequest?.status === 'pending' ? (
                <p className="mt-2 text-sm text-amber-800">
                  Yêu cầu đang chờ Manager duyệt. Lý do: {voidRequest.reason}
                </p>
              ) : voidRequest?.status === 'rejected' ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  Yêu cầu trước đã bị từ chối
                  {voidRequest.decision_note ? `: ${voidRequest.decision_note}` : ''}. Bạn có thể
                  gửi yêu cầu mới.
                </p>
              ) : null}
              {voidError && (
                <p className="mt-3 text-sm text-destructive" role="alert">
                  {voidError}
                </p>
              )}
              {voidNotice && (
                <p className="mt-3 text-sm text-emerald-700" role="status">
                  {voidNotice}
                </p>
              )}
              {voidRequest?.status !== 'pending' && (
                <form onSubmit={requestVoid} className="mt-3 grid gap-3">
                  <label className="grid gap-1 text-sm font-medium" htmlFor="pos-void-reason">
                    Lý do hủy bill
                    <textarea
                      id="pos-void-reason"
                      value={voidReason}
                      onChange={(event) => setVoidReason(event.target.value)}
                      minLength={3}
                      maxLength={1000}
                      rows={3}
                      required
                      className="rounded-lg border px-3 py-2 font-normal"
                      placeholder="Nhập lý do cần hủy bill"
                    />
                  </label>
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={requestingVoid || !voidReason.trim()}
                  >
                    {requestingVoid ? 'Đang gửi…' : 'Gửi Manager duyệt'}
                  </Button>
                </form>
              )}
            </section>
          )}
        <style>
          {
            '@media print { body { background: white !important; } .pos-bill-actions { display: none !important; } .pos-bill-paper { border: 0 !important; box-shadow: none !important; max-width: none !important; } }'
          }
        </style>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-5 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to="/pos"
            className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="size-4" /> Quay lại POS
          </Link>
          <h1 className="text-2xl font-bold">Lịch sử bill POS</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Có {meta.total ?? items.length} bill trong hệ thống.
          </p>
        </div>
      </header>
      <section className="overflow-hidden rounded-2xl border bg-white">
        <div className="flex flex-wrap gap-3 border-b p-4">
          <label className="flex min-w-56 flex-1 items-center gap-2 rounded-lg border px-3">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
              placeholder="Tìm mã bill, khách hàng…"
              className="h-10 w-full text-sm outline-none"
            />
          </label>
          <select
            aria-label="Lọc trạng thái bill"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
            }}
            className="h-10 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="">Mọi trạng thái</option>
            <option value="completed">Hoàn tất</option>
            <option value="pending">Chờ thanh toán</option>
            <option value="cancelled">Đã hủy</option>
          </select>
        </div>
        {items.length === 0 ? (
          <div className="p-12 text-center text-sm text-muted-foreground">
            Chưa có bill POS phù hợp.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Mã bill</th>
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-5 py-3">Thanh toán</th>
                  <th className="px-5 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Tổng tiền</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/30">
                    <td className="px-5 py-4 font-semibold">{item.order_code}</td>
                    <td className="px-5 py-4">{dateTime(item.created_at)}</td>
                    <td className="px-5 py-4">
                      {paymentLabels[item.payment_status] || item.payment_status}
                    </td>
                    <td className="px-5 py-4">{statusLabels[item.status] || item.status}</td>
                    <td className="px-5 py-4 text-right font-semibold">
                      {money(item.grand_total)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        to={`/pos/history/${item.id}`}
                        aria-label={`Mở bill ${item.order_code}`}
                        className="inline-flex items-center gap-1 font-semibold text-primary"
                      >
                        Mở <ArrowRight className="size-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta.last_page > 1 && (
          <div className="flex items-center justify-between border-t px-5 py-4 text-sm">
            <span>
              Trang {meta.current_page} / {meta.last_page}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                Trước
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= meta.last_page}
                onClick={() => setPage((value) => value + 1)}
              >
                Sau
              </Button>
            </div>
          </div>
        )}
      </section>
    </main>
  )
}
