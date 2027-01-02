import { useEffect, useState } from 'react'
import { History, RefreshCw } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { Button } from '../../../components/ui/button.jsx'
import PortalShell from '../../promo/components/PortalShell.jsx'
import ChatAdminTabs from '../components/ChatAdminTabs.jsx'
import { knowledgeService } from '../knowledgeService.js'

const STATUS_META = {
  bot: { label: 'Bot', className: 'bg-slate-100 text-slate-700' },
  waiting_staff: { label: 'Chờ nhân viên', className: 'bg-amber-100 text-amber-800' },
  with_staff: { label: 'Đang hỗ trợ', className: 'bg-sky-100 text-sky-800' },
  closed: { label: 'Đã đóng', className: 'bg-emerald-50 text-emerald-700' },
}

const SENDER_LABEL = {
  user: 'Khách hàng',
  bot: 'Trợ lý AI',
  staff: 'Nhân viên',
}

const STATUS_FILTERS = [
  ['', 'Tất cả'],
  ['bot', 'Bot'],
  ['waiting_staff', 'Chờ nhân viên'],
  ['with_staff', 'Đang hỗ trợ'],
  ['closed', 'Đã đóng'],
]

const formatDateTime = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.bot
  return (
    <span className={'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ' + meta.className}>
      {meta.label}
    </span>
  )
}

export default function ManagerChatLogsPage() {
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let active = true
    knowledgeService
      .listLogs({ status: statusFilter, page, perPage: 20 })
      .then(
        (result) => {
          if (!active) return
          setItems(result.items)
          setMeta(result.meta)
          setError('')
        },
        (requestError) => {
          if (!active) return
          setError(requestError.message || 'Không thể tải lịch sử hội thoại.')
        },
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [statusFilter, page, reloadKey])

  const reload = () => {
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const changeStatus = (value) => {
    setLoading(true)
    setStatusFilter(value)
    setPage(1)
  }

  const changePage = (nextPage) => {
    if (nextPage < 1) return
    setLoading(true)
    setPage(nextPage)
  }

  const currentPage = Number(meta?.current_page || page)
  const lastPage = Number(meta?.last_page || 1)
  const total = Number(meta?.total || 0)

  return (
    <PortalShell
      title="Lịch sử hội thoại chatbot"
      subtitle="Xem lại các phiên chat giữa khách hàng với chatbot và nhân viên để đánh giá chất lượng tư vấn."
      actions={
        <Button variant="outline" onClick={reload} disabled={loading}>
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Tải lại
        </Button>
      }
    >
      <ChatAdminTabs />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-white p-4">
          {STATUS_FILTERS.map(([value, label]) => (
            <button
              key={value || 'all'}
              type="button"
              onClick={() => changeStatus(value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                statusFilter === value
                  ? 'border-primary bg-primary text-white'
                  : 'text-muted-foreground hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingState message="Đang tải lịch sử hội thoại…" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={History}
            title="Chưa có phiên chat phù hợp"
            description="Các phiên chat của khách với chatbot và nhân viên sẽ hiển thị tại đây."
          />
        ) : (
          <>
            <ul className="space-y-3">
              {items.map((session) => (
                <li key={session.id} className="rounded-2xl border bg-white">
                  <details className="group">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">Phiên #{session.id}</span>
                        <StatusBadge status={session.status} />
                        <span className="text-xs text-muted-foreground">
                          {session.user_id ? `Khách đã đăng nhập (user #${session.user_id})` : 'Khách vãng lai'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span>{session.messages_count ?? (session.messages || []).length} tin nhắn</span>
                        <span>{formatDateTime(session.created_at)}</span>
                      </div>
                    </summary>
                    <div className="border-t px-4 py-3">
                      {session.handoff_reason && (
                        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                          Lý do chuyển nhân viên: {session.handoff_reason}
                        </p>
                      )}
                      {(session.messages || []).length === 0 ? (
                        <p className="text-xs text-muted-foreground">Phiên chưa có tin nhắn.</p>
                      ) : (
                        <ol className="space-y-2.5">
                          {(session.messages || []).map((message) => (
                            <li key={message.id} className="text-sm">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                <span>
                                  {SENDER_LABEL[message.sender_type] || message.sender_type}
                                  {message.sender_id ? ` #${message.sender_id}` : ''}
                                </span>
                                <span className="font-normal normal-case">{formatDateTime(message.created_at)}</span>
                                {message.is_unanswered && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 normal-case text-amber-800">chưa đủ dữ liệu</span>
                                )}
                                {message.feedback && (
                                  <span
                                    className={`rounded px-1.5 py-0.5 normal-case ${
                                      message.feedback === 'helpful'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-rose-50 text-rose-700'
                                    }`}
                                  >
                                    {message.feedback === 'helpful' ? 'hữu ích' : 'chưa hữu ích'}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 whitespace-pre-line text-foreground">{message.content}</p>
                              {Array.isArray(message.sources) && message.sources.length > 0 && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  Nguồn: {message.sources.map((source) => source.title).filter(Boolean).join(', ')}
                                </p>
                              )}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>
                Tổng {total} phiên · Trang {currentPage}/{lastPage}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={loading || currentPage <= 1} onClick={() => changePage(currentPage - 1)}>
                  Trước
                </Button>
                <Button variant="outline" size="sm" disabled={loading || currentPage >= lastPage} onClick={() => changePage(currentPage + 1)}>
                  Sau
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
    </PortalShell>
  )
}
