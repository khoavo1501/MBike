import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, Check, CheckCheck } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import { notifyService } from '../notifyService.js'

function formatRelativeTime(iso) {
  if (!iso) return ''
  const diffMin = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (diffMin < 60) return `${diffMin} phút trước`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} giờ trước`
  return new Date(iso).toLocaleDateString('vi-VN')
}

export default function NotificationBell({ internal = false }) {
  const token = useAuthStore((s) => s.token)
  const role = useAuthStore((s) => s.role)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const containerRef = useRef(null)

  const targetPage =
    role === 'manager'
      ? '/manager/notifications'
      : role === 'staff'
        ? '/staff/notifications'
        : '/account/notifications'

  useEffect(() => {
    if (!token) return
    let cancelled = false

    const fetchBell = () => {
      notifyService
        .list({ internal })
        .then((res) => {
          if (!cancelled) {
            setItems(res.items.slice(0, 5))
            setUnreadCount(res.unreadCount)
          }
        })
        .catch(() => {})
    }

    fetchBell()

    const intervalId = window.setInterval(fetchBell, 30000)
    const handleFocus = () => fetchBell()
    const handleVisibility = () => {
      if (!document.hidden) fetchBell()
    }

    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [token, internal])

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  if (!token) return null

  const refreshList = async () => {
    setLoading(true)
    try {
      const res = await notifyService.list({ internal })
      setItems(res.items.slice(0, 5))
      setUnreadCount(res.unreadCount)
    } catch {
      // Ignore transient poll errors in header bell
    } finally {
      setLoading(false)
    }
  }

  const handleToggle = () => {
    const next = !open
    setOpen(next)
    if (next) {
      void refreshList()
    }
  }

  const handleMarkRead = async (item) => {
    if (item.read_at) return
    try {
      const updated = await notifyService.markRead(item.id, { internal })
      setItems((prev) => prev.map((x) => (x.id === item.id ? updated : x)))
      setUnreadCount((c) => Math.max(0, c - 1))
    } catch {
      // Ignore
    }
  }

  const handleReadAll = async () => {
    try {
      await notifyService.readAll({ internal })
      const now = new Date().toISOString()
      setItems((prev) => prev.map((x) => ({ ...x, read_at: x.read_at || now })))
      setUnreadCount(0)
    } catch {
      // Ignore
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Thông báo"
        className="relative grid size-9 place-items-center rounded-full hover:bg-muted"
      >
        <Bell className="size-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Thông báo</p>
              <p className="text-xs text-muted-foreground">
                {unreadCount > 0 ? `${unreadCount} chưa đọc` : 'Đã đọc tất cả'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleReadAll()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-secondary"
              >
                <CheckCheck className="size-3.5" />
                Đọc tất cả
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y overflow-y-auto">
            {loading && items.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">Đang tải...</p>
            ) : items.length === 0 ? (
              <p className="p-6 text-center text-xs text-muted-foreground">
                Chưa có thông báo nào.
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleMarkRead(item)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-muted/50 ${
                    item.read_at ? 'bg-white' : 'bg-emerald-50/40'
                  }`}
                >
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${
                      item.read_at ? 'bg-muted-foreground/30' : 'bg-primary'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{item.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground/80">
                      {formatRelativeTime(item.created_at)}
                    </p>
                  </div>
                  {!item.read_at && <Check className="mt-1 size-3.5 shrink-0 text-primary" />}
                </button>
              ))
            )}
          </div>

          <div className="border-t bg-muted/30 px-4 py-2.5 text-center">
            <Link
              to={targetPage}
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Xem tất cả thông báo
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

