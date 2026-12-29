import { useEffect, useState } from 'react'
import { Activity, Search } from 'lucide-react'
import { accountApi, extractApiError } from '../api/accountApi.js'
import AccountPortalShell from '../components/AccountPortalShell.jsx'

const ACTION_OPTIONS = [
  'customer_register',
  'customer_login',
  'customer_login_failed',
  'customer_logout',
  'customer_change_password',
  'social_login',
  'email_verified',
  'password_reset_requested',
  'password_reset_completed',
  'session_revoked',
  'sessions_revoked_others',
  'internal_login',
  'internal_login_failed',
  'internal_logout',
  'internal_change_password',
  'internal_update_profile',
  'create_staff',
  'update_staff',
  'reset_staff_password',
  'lock_staff',
  'unlock_staff',
  'delete_staff',
  'update_customer',
  'lock_customer',
  'unlock_customer',
  'delete_customer',
]

function formatTimestamp(isoString) {
  if (!isoString) return '—'
  try {
    return new Date(isoString).toLocaleString('vi-VN')
  } catch {
    return isoString
  }
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([])
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [query, setQuery] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const res = await accountApi.listAuditLogs({
          q: query.trim() || undefined,
          action: actionFilter || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          page,
          per_page: 20,
        })
        if (!cancelled) {
          setLogs(res?.data ?? [])
          setMeta(res?.meta ?? { current_page: 1, last_page: 1, total: 0 })
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Không thể tải nhật ký hoạt động.'))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [actionFilter, fromDate, page, query, toDate])

  return (
    <AccountPortalShell
      title="Nhật ký hoạt động (Audit Log)"
      subtitle="Theo dõi lịch sử đăng nhập và mọi thao tác quản trị tài khoản (chỉ ghi thêm)"
    >
      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <label className="flex min-w-52 flex-1 items-center gap-2 rounded-xl border px-3">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm theo người thao tác, hành động, IP..."
              className="h-9 w-full text-sm outline-none"
            />
          </label>

          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
          >
            <option value="">Tất cả hành động</option>
            {ACTION_OPTIONS.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
            aria-label="Từ ngày"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
            aria-label="Đến ngày"
          />
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Đang tải nhật ký hoạt động...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <Activity className="mx-auto size-9 text-muted-foreground" />
            <p className="mt-3 font-semibold">Chưa có bản ghi audit log nào</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-5 py-3">Người thao tác</th>
                  <th className="px-5 py-3">Hành động</th>
                  <th className="px-5 py-3">Đối tượng</th>
                  <th className="px-5 py-3">Thay đổi</th>
                  <th className="px-5 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-muted/30">
                    <td className="px-5 py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                      {formatTimestamp(log.created_at)}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium">
                        {log.actor?.username || log.actor?.email || 'Hệ thống'}
                      </p>
                      {log.actor?.full_name && (
                        <p className="text-xs text-muted-foreground">{log.actor.full_name}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="rounded-full bg-secondary px-2.5 py-1 font-mono text-xs font-medium text-primary">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-muted-foreground">
                      {log.target_type ? `${log.target_type} #${log.target_id}` : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono text-muted-foreground max-w-xs truncate">
                      {log.new_values ? JSON.stringify(log.new_values) : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono text-muted-foreground">
                      {log.ip_address || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {meta.last_page > 1 && (
          <div className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground">
            <span>
              Trang {meta.current_page} / {meta.last_page} (tổng {meta.total} bản ghi)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={page >= meta.last_page}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </section>
    </AccountPortalShell>
  )
}
