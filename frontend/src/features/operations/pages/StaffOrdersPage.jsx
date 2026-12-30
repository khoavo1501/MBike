import { useEffect, useState } from 'react'
import { ArrowLeft, ClipboardList, RefreshCw, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { ordersService } from '../ordersService.js'

const statuses = [
  ['', 'Tất cả trạng thái'],
  ['pending', 'Chờ xác nhận'],
  ['confirmed', 'Đã xác nhận'],
  ['packing', 'Đang đóng gói'],
  ['shipping', 'Đang giao'],
  ['delivered', 'Đã giao'],
  ['completed', 'Hoàn tất'],
  ['rejected', 'Đã từ chối'],
  ['cancelled', 'Đã hủy'],
]

const statusLabels = Object.fromEntries(statuses.filter(([value]) => value))
const statusStyles = {
  pending: 'bg-amber-50 text-amber-800',
  confirmed: 'bg-blue-50 text-blue-800',
  packing: 'bg-indigo-50 text-indigo-800',
  shipping: 'bg-violet-50 text-violet-800',
  delivered: 'bg-emerald-50 text-emerald-800',
  completed: 'bg-emerald-50 text-emerald-800',
  rejected: 'bg-red-50 text-red-800',
  cancelled: 'bg-muted text-muted-foreground',
}

const money = (value) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value || 0)

const dateTime = (value) => value
  ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—'

export default function StaffOrdersPage({ role = 'staff' }) {
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const ordersPath = `/${role}/orders`

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      setLoading(true)
      setError('')
      ordersService.list({ status, q: query, page, perPage: 10 }).then(
        (next) => {
          if (!active) return
          setResult(next)
          setLoading(false)
        },
        (requestError) => {
          if (!active) return
          setError(requestError.response?.data?.message || 'Không thể tải danh sách đơn hàng.')
          setLoading(false)
        },
      )
    }, 180)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [status, query, page, revision])

  const refresh = () => setRevision((value) => value + 1)
  const items = result?.items ?? []
  const meta = result?.meta ?? { current_page: page, last_page: 1, total: 0 }

  return (
    <div className="min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b bg-white px-5 py-4 sm:px-8">
        <div>
          <Link to={`/${role}/dashboard`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
            <ArrowLeft className="size-4" /> Về dashboard
          </Link>
          <h1 className="mt-2 text-xl font-semibold">Quản lý đơn hàng</h1>
          <p className="mt-1 text-sm text-muted-foreground">Tra cứu và theo dõi đơn hàng cửa hàng.</p>
        </div>
        <button type="button" onClick={refresh} className="inline-flex h-10 items-center gap-2 rounded-lg border bg-white px-3 text-sm font-medium hover:bg-muted/40">
          <RefreshCw className="size-4" /> Tải lại
        </button>
      </header>

      <div className="mx-auto min-w-0 max-w-7xl space-y-5 py-4 sm:py-6">
        <section className="rounded-2xl border bg-white p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_240px]">
            <label className="flex h-11 items-center gap-2 rounded-lg border px-3 focus-within:ring-2 focus-within:ring-primary/20">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => { setQuery(event.target.value); setPage(1) }}
                placeholder="Tìm mã đơn, khách hàng, số điện thoại..."
                aria-label="Tìm đơn hàng"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
            </label>
            <select
              value={status}
              onChange={(event) => { setStatus(event.target.value); setPage(1) }}
              aria-label="Lọc theo trạng thái"
              className="h-11 rounded-lg border bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
            >
              {statuses.map(([value, label]) => <option key={value || 'all'} value={value}>{label}</option>)}
            </select>
          </div>
        </section>

        {loading ? <LoadingState message="Đang tải đơn hàng..." /> : error ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={query || status ? 'Không tìm thấy đơn hàng phù hợp' : 'Chưa có đơn hàng'}
            description={query || status ? 'Thử thay đổi từ khóa hoặc trạng thái lọc.' : 'Đơn hàng mới sẽ xuất hiện tại đây.'}
          />
        ) : (
          <section className="overflow-hidden rounded-2xl border bg-white">
            <div role="region" aria-label="Bảng dữ liệu" tabIndex={0} className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3">Mã đơn</th>
                    <th className="px-5 py-3">Khách hàng</th>
                    <th className="px-5 py-3">Kênh</th>
                    <th className="px-5 py-3">Ngày tạo</th>
                    <th className="px-5 py-3">Tổng tiền</th>
                    <th className="px-5 py-3">Trạng thái</th>
                    <th className="px-5 py-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((order) => (
                    <tr key={order.id} className="hover:bg-muted/20">
                      <td className="px-5 py-4 font-semibold text-primary">{order.order_code}</td>
                      <td className="px-5 py-4">
                        <p className="font-medium">{order.customer?.name || 'Khách lẻ'}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{order.customer?.phone || order.customer?.email || '—'}</p>
                      </td>
                      <td className="px-5 py-4">{order.channel === 'pos' ? 'Tại quầy' : 'Trực tuyến'}</td>
                      <td className="px-5 py-4 text-muted-foreground">{dateTime(order.created_at)}</td>
                      <td className="px-5 py-4 font-medium">{money(order.grand_total)}</td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[order.status] || 'bg-muted text-foreground'}`}>
                          {statusLabels[order.status] || order.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link to={`${ordersPath}/${order.id}`} className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:border-primary hover:text-primary">
                          Xem đơn
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 text-sm text-muted-foreground">
              <span>{meta.total ?? items.length} đơn hàng</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Trước</button>
                <span>Trang {meta.current_page ?? page} / {meta.last_page ?? 1}</span>
                <button type="button" disabled={page >= (meta.last_page ?? 1)} onClick={() => setPage((value) => value + 1)} className="rounded-lg border px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Sau</button>
              </div>
            </footer>
          </section>
        )}
      </div>
    </div>
  )
}
