import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, RefreshCw, Send, XCircle } from 'lucide-react'
import AccountPortalShell from '../../account/components/AccountPortalShell.jsx'
import { useAuthStore } from '../../../store/authStore.js'
import { staffChatService } from '../staffChatService.js'

const STATUS_META = {
  bot: { label: 'Bot', className: 'bg-slate-100 text-slate-700' },
  waiting_staff: { label: 'Chờ nhân viên', className: 'bg-amber-100 text-amber-800' },
  with_staff: { label: 'Đang hỗ trợ', className: 'bg-sky-100 text-sky-800' },
  closed: { label: 'Đã đóng', className: 'bg-emerald-50 text-emerald-700' },
}

const FILTERS = [
  ['', 'Đang hoạt động'],
  ['waiting_staff', 'Chờ nhân viên'],
  ['with_staff', 'Đang hỗ trợ'],
  ['closed', 'Đã đóng'],
  ['bot', 'Bot'],
]

const SENDER_LABEL = {
  user: 'Khách hàng',
  bot: 'Trợ lý AI',
  staff: 'Nhân viên',
}

const formatDateTime = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const lastMessage = (session) => {
  const messages = session?.messages
  if (!Array.isArray(messages) || !messages.length) return 'Chưa có tin nhắn'
  const message = messages[messages.length - 1]
  return `${SENDER_LABEL[message.sender_type] || message.sender_type}: ${message.content}`
}

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.bot
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.className}`}>
      {meta.label}
    </span>
  )
}

export default function StaffChatConsolePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const role = useAuthStore((state) => state.role)
  const me = useAuthStore((state) => state.user)
  const activeId = id && /^\d+$/.test(id) ? Number(id) : null

  const [statusFilter, setStatusFilter] = useState('')
  const [sessions, setSessions] = useState([])
  const [listLoading, setListLoading] = useState(false)
  const [listError, setListError] = useState('')
  const [active, setActive] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState('')
  const [actionError, setActionError] = useState('')
  const messagesRef = useRef(null)

  const loadSessions = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setListLoading(true)
      try {
        const result = await staffChatService.listSessions({ status: statusFilter })
        setSessions(result.items)
        setListError('')
      } catch (error) {
        if (!silent) setListError(error.message)
      } finally {
        if (!silent) setListLoading(false)
      }
    },
    [statusFilter],
  )

  const loadDetail = useCallback(
    async ({ silent = false } = {}) => {
      if (!activeId) {
        setActive(null)
        setDetailLoading(false)
        return
      }
      if (!silent) setDetailLoading(true)
      try {
        const session = await staffChatService.getSession(activeId)
        setActive(session)
        setDetailError('')
      } catch (error) {
        if (!silent) {
          setActive(null)
          setDetailError(error.message)
        }
      } finally {
        if (!silent) setDetailLoading(false)
      }
    },
    [activeId],
  )

  useEffect(() => {
    const kickoff = setTimeout(() => {
      void loadSessions()
    }, 0)
    const timer = setInterval(() => {
      void loadSessions({ silent: true })
    }, 5000)
    return () => {
      clearTimeout(kickoff)
      clearInterval(timer)
    }
  }, [loadSessions])

  useEffect(() => {
    const kickoff = setTimeout(() => {
      void loadDetail()
    }, 0)
    const timer = setInterval(() => {
      void loadDetail({ silent: true })
    }, 5000)
    return () => {
      clearTimeout(kickoff)
      clearInterval(timer)
    }
  }, [loadDetail])

  useEffect(() => {
    messagesRef.current?.scrollTo({ top: messagesRef.current.scrollHeight })
  }, [active?.messages?.length, activeId])

  const refreshAll = () => {
    void loadSessions()
    void loadDetail()
  }

  const acceptSession = async () => {
    if (!activeId || busy) return
    setBusy('accept')
    setActionError('')
    try {
      const updated = await staffChatService.acceptSession(activeId)
      setActive(updated)
      void loadSessions({ silent: true })
    } catch (error) {
      setActionError(error.message)
      void loadDetail({ silent: true })
      void loadSessions({ silent: true })
    } finally {
      setBusy('')
    }
  }

  const closeSession = async () => {
    if (!activeId || busy) return
    setBusy('close')
    setActionError('')
    try {
      const updated = await staffChatService.closeSession(activeId)
      setActive((current) => ({ ...(current || {}), ...(updated || {}), messages: current?.messages ?? [] }))
      void loadSessions({ silent: true })
    } catch (error) {
      setActionError(error.message)
      void loadDetail({ silent: true })
    } finally {
      setBusy('')
    }
  }

  const sendReply = async (event) => {
    event?.preventDefault()
    const content = draft.trim()
    if (!content || !activeId || busy) return
    setBusy('send')
    setActionError('')
    try {
      const message = await staffChatService.sendMessage(activeId, content)
      setDraft('')
      setActive((current) =>
        current ? { ...current, messages: [...(current.messages || []), message] } : current,
      )
      void loadSessions({ silent: true })
    } catch (error) {
      setActionError(error.message)
      void loadDetail({ silent: true })
    } finally {
      setBusy('')
    }
  }

  const isPrivileged = ['manager', 'admin'].includes(role)
  const isAssignedToMe = active?.assigned_staff_id != null && Number(active.assigned_staff_id) === Number(me?.id)
  const canHandle = Boolean(active) && (isPrivileged || isAssignedToMe)
  const canReply = active?.status === 'with_staff' && canHandle
  const canClose =
    active &&
    ['waiting_staff', 'with_staff'].includes(active.status) &&
    (isPrivileged || active.assigned_staff_id == null || isAssignedToMe)

  return (
    <AccountPortalShell
      title="Chat khách hàng"
      subtitle="Hàng chờ phiên cần nhân viên, trả lời trực tiếp và đóng phiên khi hoàn tất."
      actions={
        <button
          type="button"
          onClick={refreshAll}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition hover:bg-slate-50"
        >
          <RefreshCw className="size-4" /> Làm mới
        </button>
      }
    >
      <div className="grid gap-5 lg:h-[calc(100dvh-14rem)] lg:min-h-[480px] lg:grid-cols-[minmax(280px,360px)_1fr]">
        <section className="flex h-[min(55dvh,420px)] min-h-0 flex-col overflow-hidden rounded-2xl border bg-white lg:h-full">
          <div className="border-b p-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map(([value, label]) => (
                <button
                  key={value || 'active'}
                  type="button"
                  onClick={() => setStatusFilter(value)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    statusFilter === value
                      ? 'border-primary bg-primary text-white'
                      : 'text-muted-foreground hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {listError && <p className="border-b bg-rose-50 px-3 py-2 text-xs text-rose-700">{listError}</p>}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {listLoading && !sessions.length ? (
              <p className="p-4 text-sm text-muted-foreground">Đang tải danh sách phiên…</p>
            ) : !sessions.length ? (
              <p className="p-4 text-sm text-muted-foreground">Không có phiên chat phù hợp.</p>
            ) : (
              <ul className="divide-y">
                {sessions.map((session) => {
                  const selected = session.id === activeId
                  const mine = session.assigned_staff_id != null && Number(session.assigned_staff_id) === Number(me?.id)
                  return (
                    <li key={session.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setActionError('')
                          setDraft('')
                          navigate(`/staff/chat/${session.id}`)
                        }}
                        className={`w-full px-3 py-3 text-left transition hover:bg-slate-50 ${
                          selected ? 'bg-primary/5' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">#{session.id}</span>
                          <StatusBadge status={session.status} />
                        </div>
                        {session.handoff_reason && (
                          <p className="mt-1 line-clamp-1 text-xs font-medium text-amber-700">
                            Lý do: {session.handoff_reason}
                          </p>
                        )}
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{lastMessage(session)}</p>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span>{formatDateTime(session.handoff_at || session.created_at)}</span>
                          {mine && <span className="rounded bg-sky-50 px-1.5 py-0.5 font-medium text-sky-700">Của tôi</span>}
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        <section className="flex h-[min(70dvh,600px)] min-h-0 flex-col overflow-hidden rounded-2xl border bg-white lg:h-full">
          {!activeId ? (
            <div className="grid flex-1 place-items-center p-8 text-center text-sm text-muted-foreground">
              Chọn một phiên chat ở danh sách bên trái để xem nội dung và trả lời khách.
            </div>
          ) : detailLoading && !active ? (
            <div className="grid flex-1 place-items-center p-8 text-sm text-muted-foreground">Đang tải phiên chat…</div>
          ) : detailError && !active ? (
            <div className="grid flex-1 place-items-center p-8 text-sm text-rose-700">{detailError}</div>
          ) : active ? (
            <>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold">Phiên #{active.id}</h2>
                    <StatusBadge status={active.status} />
                    {isAssignedToMe && <span className="text-[11px] font-medium text-sky-700">Bạn phụ trách</span>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {active.user_id ? `Khách đã đăng nhập (user #${active.user_id})` : 'Khách vãng lai'}
                    {' · '}
                    Tạo lúc {formatDateTime(active.created_at)}
                    {active.handoff_reason ? ` · Lý do: ${active.handoff_reason}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {active.status === 'waiting_staff' && (
                    <button
                      type="button"
                      disabled={busy === 'accept'}
                      onClick={() => void acceptSession()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary/90 disabled:opacity-50"
                    >
                      <CheckCircle2 className="size-3.5" />
                      {busy === 'accept' ? 'Đang nhận…' : 'Nhận phiên'}
                    </button>
                  )}
                  {canClose && (
                    <button
                      type="button"
                      disabled={busy === 'close'}
                      onClick={() => void closeSession()}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                    >
                      <XCircle className="size-3.5" />
                      {busy === 'close' ? 'Đang đóng…' : 'Đóng phiên'}
                    </button>
                  )}
                </div>
              </header>

              {actionError && <p className="border-b bg-rose-50 px-4 py-2 text-xs text-rose-700">{actionError}</p>}

              <div ref={messagesRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#f6f9f7] p-4">
                {(active.messages || []).length === 0 ? (
                  <p className="text-center text-xs text-muted-foreground">Phiên chưa có tin nhắn.</p>
                ) : (
                  (active.messages || []).map((message) => {
                    const isStaff = message.sender_type === 'staff'
                    const isUser = message.sender_type === 'user'
                    return (
                      <div key={message.id} className={`flex ${isStaff ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={
                            'max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ' +
                            (isStaff
                              ? 'rounded-br-sm bg-primary text-white'
                              : isUser
                                ? 'rounded-bl-sm border bg-white text-foreground'
                                : 'rounded-bl-sm border border-slate-200 bg-slate-50 text-foreground')
                          }
                        >
                          <p
                            className={`mb-1 text-[10px] font-semibold uppercase tracking-wide ${
                              isStaff ? 'text-white/75' : 'text-muted-foreground'
                            }`}
                          >
                            {SENDER_LABEL[message.sender_type] || message.sender_type}
                            {message.sender_id ? ` #${message.sender_id}` : ''}
                          </p>
                          <p className="whitespace-pre-line leading-6">{message.content}</p>
                          {Array.isArray(message.sources) && message.sources.length > 0 && (
                            <p className="mt-1.5 text-[11px] text-muted-foreground">
                              Nguồn: {message.sources.map((source) => source.title).filter(Boolean).join(', ')}
                            </p>
                          )}
                          <p
                            className={`mt-1 text-right text-[10px] ${
                              isStaff ? 'text-white/65' : 'text-muted-foreground'
                            }`}
                          >
                            {formatDateTime(message.created_at)}
                            {message.is_unanswered ? ' · chưa đủ dữ liệu' : ''}
                            {message.feedback ? ` · ${message.feedback === 'helpful' ? 'hữu ích' : 'chưa hữu ích'}` : ''}
                          </p>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {active.status === 'closed' ? (
                <p className="border-t bg-slate-50 px-4 py-3 text-xs text-muted-foreground">
                  Phiên chat đã đóng lúc {formatDateTime(active.closed_at) || 'không rõ'}.
                </p>
              ) : active.status === 'waiting_staff' ? (
                <p className="border-t bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  Nhấn “Nhận phiên” để bắt đầu trả lời khách.
                </p>
              ) : active.status === 'with_staff' && !canReply ? (
                <p className="border-t bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  Phiên này do nhân viên khác phụ trách nên bạn chỉ xem được nội dung.
                </p>
              ) : (
                <form onSubmit={sendReply} className="border-t bg-white p-3">
                  <div className="flex items-end gap-2">
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault()
                          void sendReply()
                        }
                      }}
                      rows={2}
                      maxLength={2000}
                      aria-label="Nhập câu trả lời cho khách"
                      placeholder="Nhập nội dung trả lời khách… (Enter để gửi, Shift + Enter xuống dòng)"
                      className="min-h-12 flex-1 resize-y rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-primary"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim() || busy === 'send'}
                      className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary/90 disabled:opacity-45"
                    >
                      <Send className="size-4" />
                      {busy === 'send' ? 'Đang gửi…' : 'Gửi'}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="grid flex-1 place-items-center p-8 text-sm text-muted-foreground">
              Không tìm thấy phiên chat.
            </div>
          )}
        </section>
      </div>
    </AccountPortalShell>
  )
}
