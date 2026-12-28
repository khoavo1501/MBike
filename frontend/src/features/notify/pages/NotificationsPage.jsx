import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Bell, Check, CheckCheck } from 'lucide-react'
import PortalShell from '../../promo/components/PortalShell.jsx'
import { notifyService } from '../notifyService.js'

const TYPE_LABELS = {
  order_status: 'Đơn hàng',
  complaint_update: 'Khiếu nại',
  inventory_low: 'Tồn kho',
}

function NotificationListContent({ internal = false }) {
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [lastPage, setLastPage] = useState(1)

  useEffect(() => {
    let cancelled = false
    notifyService
      .list({ internal, page })
      .then((res) => {
        if (!cancelled) {
          setItems(res.items)
          setUnreadCount(res.unreadCount)
          setLastPage(res.meta.lastPage)
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Không thể tải danh sách thông báo.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [internal, page])

  const handleMarkRead = async (item) => {
    if (item.read_at) return
    try {
      const updated = await notifyService.markRead(item.id, { internal })
      setItems((prev) => prev.map((x) => (x.id === item.id ? updated : x)))
      setUnreadCount((c) => Math.max(0, c - 1))
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể đánh dấu đã đọc.')
    }
  }

  const handleReadAll = async () => {
    try {
      await notifyService.readAll()
      const now = new Date().toISOString()
      setItems((prev) => prev.map((x) => ({ ...x, read_at: x.read_at || now })))
      setUnreadCount(0)
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể đánh dấu tất cả đã đọc.')
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
        <div>
          <h2 className="font-semibold">Thông báo của bạn</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {unreadCount > 0 ? `${unreadCount} thông báo chưa đọc` : 'Bạn đã đọc tất cả thông báo'}
          </p>
        </div>
        {!internal && unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void handleReadAll()}
            className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold hover:bg-muted"
          >
            <CheckCheck className="size-4 text-primary" />
            Đánh dấu tất cả đã đọc
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-sm text-muted-foreground">Đang tải thông báo...</div>
      ) : items.length === 0 ? (
        <div className="p-12 text-center">
          <Bell className="mx-auto size-9 text-muted-foreground" />
          <p className="mt-3 font-semibold">Chưa có thông báo nào</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Các cập nhật đơn hàng và khiếu nại sẽ hiển thị tại đây.
          </p>
        </div>
      ) : (
        <div className="divide-y">
          {items.map((item) => (
            <div
              key={item.id}
              className={`flex flex-wrap items-start justify-between gap-4 p-5 ${
                item.read_at ? 'bg-white' : 'bg-emerald-50/40'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                    {TYPE_LABELS[item.type] || item.type}
                  </span>
                  {!item.read_at && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-white">
                      Mới
                    </span>
                  )}
                </div>
                <p className="mt-2 font-semibold text-foreground">{item.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{item.body}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {item.created_at ? new Date(item.created_at).toLocaleString('vi-VN') : ''}
                </p>
              </div>

              {!item.read_at && (
                <button
                  type="button"
                  onClick={() => void handleMarkRead(item)}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                >
                  <Check className="size-3.5 text-primary" />
                  Đã đọc
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {lastPage > 1 && (
        <div className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
          >
            Trang trước
          </button>
          <span>
            Trang {page} / {lastPage}
          </span>
          <button
            type="button"
            disabled={page >= lastPage}
            onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
            className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
          >
            Trang sau
          </button>
        </div>
      )}
    </section>
  )
}

export default function NotificationsPage({ internal = false }) {
  if (internal) {
    return (
      <PortalShell
        title="Thông báo nội bộ"
        subtitle="Cập nhật đơn hàng mới, khiếu nại và cảnh báo vận hành"
      >
        <NotificationListContent internal />
      </PortalShell>
    )
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 lg:px-8">
      <Link
        to="/account"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        Quay lại tài khoản
      </Link>
      <NotificationListContent />
    </main>
  )
}

