import { useEffect, useState } from 'react'
import {
  Bell,
  CircleDollarSign,
  Heart,
  MapPin,
  PackageCheck,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { refundService } from '../../../services/refundService.js'

const menu = [
  [UserRound, 'Tổng quan', '/account'],
  [UserRound, 'Hồ sơ cá nhân', '/account/profile'],
  [PackageCheck, 'Đơn hàng', '/account/orders'],
  [CircleDollarSign, 'Hoàn tiền', '/account/refunds'],
  [MapPin, 'Địa chỉ', '/account/addresses'],
  [Heart, 'Yêu thích', '/account/wishlist'],
  [Bell, 'Thông báo', '/account/notifications'],
  [ShieldCheck, 'Bảo mật', '/account/security'],
]

const tabs = [
  { id: 'all', label: 'Tất cả', statuses: null },
  { id: 'processing', label: 'Đang xử lý', statuses: ['pending', 'processing', 'failed'] },
  { id: 'succeeded', label: 'Đã hoàn', statuses: ['succeeded'] },
]

const statusPresentation = {
  pending: { label: 'Chờ xử lý', className: 'bg-amber-50 text-amber-800' },
  processing: { label: 'Đang hoàn', className: 'bg-amber-50 text-amber-800' },
  succeeded: { label: 'Đã hoàn', className: 'bg-emerald-100 text-emerald-800' },
  failed: { label: 'Shop đang xử lý lại', className: 'bg-orange-50 text-orange-800' },
}

const requestLabels = {
  cancel: 'Hủy đơn',
  return: 'Trả hàng',
  refund: 'Hoàn tiền',
  pos_void: 'Hủy giao dịch POS',
}

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)

const formatDate = (value) =>
  value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' }).format(new Date(value)) : null

const paymentLabel = (method) => (method === 'stripe' ? 'Stripe' : 'Shop chuyển khoản')

export default function RefundHistoryPage() {
  const [tab, setTab] = useState('all')
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState({ currentPage: 1, lastPage: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const selectedTab = tabs.find((item) => item.id === tab) || tabs[0]

  useEffect(() => {
    let active = true
    refundService
      .list({ page, status: selectedTab.statuses })
      .then((result) => {
        if (!active) return
        setItems(result.items)
        setMeta(result.meta)
        setError('')
      })
      .catch((requestError) => {
        if (!active) return
        setError(
          requestError.response?.data?.message ||
            'Không tải được lịch sử hoàn tiền. Vui lòng thử lại.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [page, reloadKey, selectedTab.statuses])

  const changeTab = (nextTab) => {
    setTab(nextTab)
    setPage(1)
    setLoading(true)
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 lg:px-8">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">My MBike</p>
      <h1 className="mt-2 text-3xl font-semibold">Tài khoản của tôi</h1>
      <div className="mt-8 grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav className="h-fit rounded-2xl border bg-white p-3" aria-label="Tài khoản">
          {menu.map(([Icon, label, to]) => (
            <Link
              key={to}
              to={to}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm ${to === '/account/refunds' ? 'bg-secondary font-semibold text-primary' : 'text-muted-foreground hover:bg-muted'}`}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          ))}
        </nav>

        <section className="min-w-0 rounded-2xl border bg-white p-5 sm:p-6">
          <div>
            <h2 className="text-xl font-semibold">Lịch sử hoàn tiền</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Theo dõi các khoản tiền shop hoàn lại cho bạn
            </p>
          </div>

          <div
            className="mt-4 flex flex-wrap gap-2"
            role="tablist"
            aria-label="Lọc khoản hoàn tiền"
          >
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => changeTab(item.id)}
                className={`rounded-xl border px-4 py-2 text-sm ${tab === item.id ? 'bg-muted font-medium' : 'hover:bg-muted/60'}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="mt-5 rounded-xl border p-5 text-sm text-muted-foreground">
              Đang tải lịch sử hoàn tiền...
            </p>
          ) : error ? (
            <div
              className="mt-5 rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive"
              role="alert"
            >
              <p>{error}</p>
              <button
                type="button"
                className="mt-3 font-semibold underline"
                onClick={() => {
                  setLoading(true)
                  setReloadKey((key) => key + 1)
                }}
              >
                Thử lại
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed p-8 text-center">
              <CircleDollarSign className="mx-auto size-9 text-muted-foreground" />
              <p className="mt-3 font-semibold">
                {tab === 'all'
                  ? 'Bạn chưa có khoản hoàn tiền nào'
                  : 'Chưa có khoản hoàn tiền trong mục này'}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Các khoản hoàn tiền sẽ xuất hiện tại đây.
              </p>
              <Link
                to="/account/orders"
                className="mt-4 inline-flex rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
              >
                Xem đơn hàng
              </Link>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {items.map((refund) => {
                const status = statusPresentation[refund.status] || statusPresentation.pending
                const date =
                  refund.status === 'succeeded'
                    ? refund.processed_at || refund.created_at
                    : refund.created_at
                const dateLabel =
                  refund.status === 'succeeded' && refund.processed_at ? 'hoàn ngày' : 'tạo ngày'

                return (
                  <article key={refund.id} className="rounded-2xl border p-4 sm:px-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
                      <p className="font-medium">Đơn {refund.order_code}</p>
                      <p className="text-lg font-semibold tabular-nums">{money(refund.amount)}</p>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                      <span>{requestLabels[refund.type] || 'Shop hoàn tiền'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{paymentLabel(refund.payment_method)}</span>
                      {date && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {dateLabel} {formatDate(date)}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${status.className}`}
                      >
                        {status.label}
                      </span>
                      <div className="flex items-center gap-4 text-sm">
                        {refund.status === 'failed' && (
                          <Link
                            to={`/contact?topic=refund&order=${encodeURIComponent(refund.order_code)}`}
                            className="font-medium text-primary hover:underline"
                          >
                            Gửi khiếu nại
                          </Link>
                        )}
                        <Link
                          to={`/account/orders/${refund.order_id}`}
                          className="font-medium text-blue-700 hover:underline"
                        >
                          Xem đơn hàng
                        </Link>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {!loading && !error && items.length > 0 && meta.lastPage > 1 && (
            <div className="mt-5 flex items-center justify-between border-t pt-4 text-sm">
              <span className="text-muted-foreground">
                Trang {meta.currentPage} / {meta.lastPage}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    setLoading(true)
                    setPage((value) => value - 1)
                  }}
                  className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= meta.lastPage}
                  onClick={() => {
                    setLoading(true)
                    setPage((value) => value + 1)
                  }}
                  className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
