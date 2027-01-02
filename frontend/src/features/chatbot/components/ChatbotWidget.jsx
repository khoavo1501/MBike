import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, Check, Headphones, History, MessageCircle, Plus, RotateCw, Send, Sparkles, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import { chatbotService } from '../chatbotService.js'

const greeting =
  'Xin chào! Tôi là trợ lý MBike. Tôi có thể giúp bạn tìm hiểu sản phẩm, so sánh xe theo nhu cầu/ngân sách và giải đáp chính sách bảo hành, đổi trả, giao hàng.'
const stamp = () => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date())
const greetingMessage = () => ({ id: 'greeting', role: 'assistant', text: greeting, time: stamp() })
const SOURCE_LABELS = { product: 'Sản phẩm', faq: 'FAQ', policy: 'Chính sách', manual: 'Bài viết' }
const STATUS_TEXT = {
  bot: 'Đang hoạt động',
  waiting_staff: 'Đang chờ nhân viên',
  with_staff: 'Nhân viên đang hỗ trợ',
  closed: 'Phiên đã đóng',
}
const STATUS_DOT = {
  bot: 'bg-lime-300',
  waiting_staff: 'bg-amber-300',
  with_staff: 'bg-sky-300',
  closed: 'bg-white/40',
}
const formatHistoryTime = (value) => {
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

function SourceList({ sources }) {
  const seen = new Set()
  const items = []
  for (const source of sources || []) {
    const key = source.document_id ?? source.title
    if (!key || seen.has(key)) continue
    seen.add(key)
    items.push(source)
    if (items.length === 3) break
  }
  if (!items.length) return null

  return (
    <div className="mt-2 border-t pt-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Nguồn tham khảo</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {items.map((source) => {
          const label = SOURCE_LABELS[source.source_type] || 'Tài liệu'
          const title = source.title || 'Tài liệu MBike'
          return (
            <span key={`${source.document_id}-${source.title}`} className="max-w-full truncate rounded-full border bg-slate-50 px-2 py-0.5 text-[11px]">
              {label}:{' '}
              {source.source_type === 'product' && source.slug ? (
                <Link to={`/products/${source.slug}`} className="underline decoration-dotted underline-offset-2 hover:text-primary">
                  {title}
                </Link>
              ) : (
                title
              )}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function StatusBanner({ status }) {
  if (status === 'bot') return null

  const tone = {
    waiting_staff: 'border-amber-200 bg-amber-50 text-amber-900',
    with_staff: 'border-sky-200 bg-sky-50 text-sky-900',
    closed: 'border-slate-200 bg-slate-50 text-slate-700',
  }[status] || 'border-slate-200 bg-slate-50 text-slate-700'

  const text = {
    waiting_staff: 'Đang chờ nhân viên MBike tiếp nhận. Bạn có thể để lại lời nhắn, nhân viên sẽ phản hồi ngay khi có mặt.',
    with_staff: 'Nhân viên MBike đã nhận phiên và đang hỗ trợ bạn.',
    closed: 'Phiên chat đã đóng. Hãy bắt đầu cuộc trò chuyện mới nếu bạn cần hỗ trợ thêm.',
  }[status] || ''

  return (
    <div role="status" className={`mx-4 mt-3 rounded-xl border px-3 py-2 text-xs leading-5 ${tone}`}>
      {text}
    </div>
  )
}

export default function ChatbotWidget() {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [thinking, setThinking] = useState(false)
  const [messages, setMessages] = useState(() => [greetingMessage()])
  const [session, setSession] = useState(() => chatbotService.getStoredSession())
  const [sessionInfo, setSessionInfo] = useState(null)
  const [handoffOpen, setHandoffOpen] = useState(false)
  const [handoffReason, setHandoffReason] = useState('')
  const [handoffBusy, setHandoffBusy] = useState(false)
  const [handoffError, setHandoffError] = useState('')
  const [feedbackBusyId, setFeedbackBusyId] = useState(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historySessions, setHistorySessions] = useState(() => chatbotService.getStoredSessions())
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historySwitching, setHistorySwitching] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const listRef = useRef(null)
  const conversationRef = useRef(0)
  const user = useAuthStore((state) => state.user)
  const role = useAuthStore((state) => state.role)
  const sessionId = session?.id ?? null
  const status = sessionInfo?.status ?? 'bot'

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, thinking, open])

  const mergeStaffMessages = useCallback((serverMessages) => {
    const incoming = serverMessages.filter((item) => item.senderType === 'staff')
    if (!incoming.length) return
    setMessages((current) => {
      const known = new Set(current.map((item) => item.id))
      const fresh = incoming.filter((item) => !known.has(item.id))
      return fresh.length ? [...current, ...fresh] : current
    })
  }, [])

  const refreshHistory = useCallback(async () => {
    const local = chatbotService.getStoredSessions()
    setHistorySessions(local)
    if (!user) {
      setHistoryError('')
      setHistoryLoading(false)
      return
    }

    setHistoryLoading(true)
    try {
      const remote = await chatbotService.listSessions()
      setHistorySessions(chatbotService.mergeSessions(local, remote))
      setHistoryError('')
    } catch (error) {
      setHistoryError(error.message || 'Không tải được lịch sử trò chuyện.')
    } finally {
      setHistoryLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (open && historyOpen) void refreshHistory()
  }, [open, historyOpen, refreshHistory])

  const selectSession = async (entry) => {
    if (!entry?.id || thinking || historySwitching) return
    const target = { id: entry.id, token: entry.token ?? null }
    setHistorySwitching(true)
    setHistoryError('')

    try {
      const statusResult = await chatbotService.getSession(target)
      if (!statusResult) throw new Error('Không tìm thấy phiên chat này.')

      const historyResult = await chatbotService.getHistory(target)
      if (!historyResult.session) throw new Error('Không tìm thấy phiên chat này.')

      const history = historyResult.messages
      conversationRef.current += 1
      chatbotService.saveCurrentSession(target)
      if (history.length) {
        const last = history[history.length - 1]
        chatbotService.touchSession(target, {
          preview: last.text,
          status: statusResult.sessionInfo?.status,
        })
      }

      setSession(target)
      setSessionInfo(statusResult.sessionInfo)
      setThinking(false)
      setDraft('')
      setHandoffOpen(false)
      setHandoffError('')
      setMessages(history.length ? [greetingMessage(), ...history] : [greetingMessage()])
      setHistoryOpen(false)
      setHistorySessions(chatbotService.getStoredSessions())
    } catch (error) {
      setHistoryError(error.message || 'Không thể mở đoạn chat này.')
      setHistorySessions(chatbotService.getStoredSessions())
    } finally {
      setHistorySwitching(false)
    }
  }

  // Khôi phục lịch sử + trạng thái phiên khi tải trang.
  useEffect(() => {
    let active = true

    const load = async () => {
      if (!chatbotService.getStoredSession()) return

      try {
        const { messages: history } = await chatbotService.getHistory()
        if (!active) return
        if (history.length) {
          const serverMessages = history
          const stored = chatbotService.getStoredSession()
          if (stored) {
            chatbotService.touchSession(stored, { preview: serverMessages[serverMessages.length - 1].text })
          }
          setMessages((current) => (current.length > 1 || conversationRef.current !== 0 ? current : [greetingMessage(), ...serverMessages]))
          setHistorySessions(chatbotService.getStoredSessions())
        }

        const statusResult = await chatbotService.getSession()
        if (!active) return
        if (statusResult) {
          setSession(statusResult.session)
          setSessionInfo(statusResult.sessionInfo)
        } else {
          setSession(null)
          setSessionInfo(null)
        }
      } catch {
        // Không chặn giao diện nếu lỗi mạng khi khôi phục.
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [])

  // Khi phiên đang chờ/do nhân viên phụ trách: định kỳ lấy trạng thái + tin nhắn mới của nhân viên.
  useEffect(() => {
    if (!open || !sessionId || !['waiting_staff', 'with_staff'].includes(status)) return undefined

    let active = true
    let timer = null

    const poll = async () => {
      try {
        const statusResult = await chatbotService.getSession()
        if (!active) return

        if (!statusResult) {
          setSession(null)
          setSessionInfo(null)
          return
        }

        setSession(statusResult.session)
        setSessionInfo(statusResult.sessionInfo)

        const serverMessages = await chatbotService.fetchMessages(statusResult.session)
        if (!active) return
        mergeStaffMessages(serverMessages)

        if (statusResult.sessionInfo?.status === 'closed') return
      } catch {
        // Lỗi mạng tạm thời: thử lại ở vòng kế tiếp.
      }

      if (active) timer = setTimeout(poll, 5000)
    }

    timer = setTimeout(poll, 3500)
    return () => {
      active = false
      if (timer) clearTimeout(timer)
    }
  }, [open, sessionId, status, mergeStaffMessages])

  if (['admin', 'manager', 'staff'].includes(role)) return null

  const requestReply = async (text, userMessageId) => {
    const conversation = conversationRef.current
    const placeholderId = `stream-${crypto.randomUUID()}`
    let placeholderAdded = false
    setThinking(true)

    try {
      const result = await chatbotService.sendMessageStream({
        message: text,
        onDelta: (_delta, fullText) => {
          if (conversation !== conversationRef.current) return
          if (!placeholderAdded) {
            placeholderAdded = true
            setMessages((current) => [
              ...current,
              { id: placeholderId, role: 'assistant', text: fullText, streaming: true, time: stamp() },
            ])
          } else {
            setMessages((current) =>
              current.map((item) => (item.id === placeholderId ? { ...item, text: fullText, streaming: true } : item)),
            )
          }
        },
      })

      if (conversation !== conversationRef.current) return

      if (result.session) {
        setSession(result.session)
        chatbotService.touchSession(result.session, { preview: result.reply?.text || text })
        setHistorySessions(chatbotService.getStoredSessions())
        if (result.session.id !== sessionId) setSessionInfo(null)
      }

      if (result.reply) {
        const finalId = result.reply.serverId ? `srv-${result.reply.serverId}` : crypto.randomUUID()
        const finalMessage = {
          id: finalId,
          serverId: result.reply.serverId,
          role: 'assistant',
          senderType: 'bot',
          text: result.reply.text,
          sources: result.reply.sources,
          unanswered: result.reply.unanswered,
          feedback: result.reply.feedback ?? null,
          time: result.reply.time || stamp(),
        }

        if (placeholderAdded) {
          setMessages((current) =>
            current.map((item) => (item.id === placeholderId ? finalMessage : item)),
          )
        } else {
          setMessages((current) =>
            current.some((item) => item.id === finalId) ? current : [...current, finalMessage],
          )
        }
      } else if (placeholderAdded) {
        setMessages((current) => current.filter((item) => item.id !== placeholderId))
      }
    } catch (error) {
      if (conversation !== conversationRef.current) return

      if (placeholderAdded) {
        setMessages((current) =>
          current.map((item) =>
            item.id === placeholderId
              ? { ...item, streaming: false, failed: true, error: error.message }
              : item,
          ),
        )
      } else {
        setMessages((current) =>
          current.map((item) =>
            item.id === userMessageId ? { ...item, failed: true, error: error.message } : item,
          ),
        )
      }
    } finally {
      if (conversation === conversationRef.current) setThinking(false)
    }
  }

  const send = async (value = draft) => {
    const text = value.trim()
    if (!text || thinking || status === 'closed') return
    const id = crypto.randomUUID()
    setMessages((current) => [...current, { id, role: 'user', text, time: stamp() }])
    setDraft('')
    await requestReply(text, id)
  }

  const retry = (message) => {
    setMessages((current) => current.filter((item) => item.id !== message.id))
    void requestReply(message.text, message.id)
  }

  const newConversation = () => {
    conversationRef.current += 1
    chatbotService.resetSession()
    setSession(null)
    setSessionInfo(null)
    setThinking(false)
    setHandoffOpen(false)
    setHandoffReason('')
    setHandoffError('')
    setHistoryOpen(false)
    setHistoryError('')
    setMessages([greetingMessage()])
    setDraft('')
    setHistorySessions(chatbotService.getStoredSessions())
  }

  const requestHandoff = async () => {
    if (handoffBusy || status !== 'bot') return
    setHandoffBusy(true)
    setHandoffError('')

    try {
      const result = await chatbotService.handoff(handoffReason)
      setSession(result.session)
      setSessionInfo(result.sessionInfo)
      setHistorySessions(chatbotService.getStoredSessions())
      setHandoffOpen(false)
      setHandoffReason('')
    } catch (error) {
      setHandoffError(error.message || 'Không thể chuyển nhân viên lúc này.')
    } finally {
      setHandoffBusy(false)
    }
  }

  const sendFeedback = async (message, value) => {
    const serverId = message.serverId ?? (message.id?.startsWith('srv-') ? Number(message.id.slice(4)) : null)
    if (!serverId || feedbackBusyId) return

    const previous = message.feedback ?? null
    setFeedbackBusyId(message.id)
    setMessages((current) =>
      current.map((item) => (item.id === message.id ? { ...item, feedback: value, feedbackError: null } : item)),
    )

    try {
      await chatbotService.sendFeedback(serverId, value)
    } catch (error) {
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id
            ? { ...item, feedback: previous, feedbackError: error.message || 'Không gửi được đánh giá.' }
            : item,
        ),
      )
    } finally {
      setFeedbackBusyId(null)
    }
  }

  return (
    <>
      {open && (
        <section
          aria-label="Trò chuyện với trợ lý MBike"
          className="fixed bottom-24 right-3 z-[70] flex h-[min(620px,calc(100dvh-8rem))] w-[min(390px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl sm:bottom-24 sm:right-6"
        >
          <header className="flex items-center justify-between bg-[#102d24] px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-lime-300 text-[#102d24]">
                <Bot className="size-5" />
              </span>
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  MBike AI Assistant <Sparkles className="size-3 text-lime-300" />
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/70">
                  <span className={`size-1.5 rounded-full ${STATUS_DOT[status] || 'bg-lime-300'}`} />
                  {STATUS_TEXT[status] || STATUS_TEXT.bot}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setHistoryOpen((value) => !value)}
                aria-label="Lịch sử trò chuyện"
                title="Lịch sử trò chuyện"
                aria-expanded={historyOpen}
                className={`rounded-lg p-2 transition hover:bg-white/10 ${historyOpen ? 'bg-white/15' : ''}`}
              >
                <History className="size-4" />
              </button>
              <button
                type="button"
                onClick={newConversation}
                aria-label="Cuộc trò chuyện mới"
                title="Cuộc trò chuyện mới"
                className="rounded-lg p-2 hover:bg-white/10"
              >
                <Plus className="size-4" />
              </button>
              <button type="button" onClick={() => setOpen(false)} aria-label="Đóng chat" className="rounded-lg p-2 hover:bg-white/10">
                <X className="size-4" />
              </button>
            </div>
          </header>

          {historyOpen && (
            <div className="max-h-64 shrink-0 overflow-y-auto border-b bg-white">
              <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold">
                <span>Lịch sử trò chuyện</span>
                {historyLoading && <span className="text-[11px] font-normal text-muted-foreground">Đang tải…</span>}
              </div>
              {historyError && <p className="px-3 pb-2 text-[11px] text-destructive">{historyError}</p>}
              {historySwitching && <p className="px-3 pb-2 text-[11px] text-muted-foreground">Đang mở đoạn chat…</p>}
              {!historyLoading && !historySessions.length ? (
                <p className="px-3 pb-3 text-xs text-muted-foreground">Chưa có đoạn chat nào.</p>
              ) : (
                <ul className="divide-y">
                  {historySessions.map((item) => {
                    const selected = item.id === sessionId
                    const statusLabel = STATUS_TEXT[item.status] || ''
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          disabled={historySwitching}
                          onClick={() => void selectSession(item)}
                          className={
                            'flex w-full flex-col gap-1 px-3 py-2 text-left transition hover:bg-slate-50 disabled:opacity-60 ' +
                            (selected ? 'bg-primary/5' : '')
                          }
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold">
                              {item.preview || `Đoạn chat #${item.id}`}
                            </span>
                            {selected && (
                              <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                                Đang xem
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                            <span>{formatHistoryTime(item.updatedAt)}</span>
                            {statusLabel && <span>{statusLabel}</span>}
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}

          <div ref={listRef} className="flex-1 overflow-y-auto bg-[#f6f9f7] pb-4" aria-live="polite">
            <StatusBanner status={status} />
            <div className="space-y-4 p-4">
              {messages.map((message) => {
                const isUser = message.role === 'user'
                const isStaff = message.role === 'staff'
                return (
                  <div key={message.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={
                        'max-w-[88%] rounded-2xl px-3.5 py-2.5 ' +
                        (isUser
                          ? 'rounded-br-sm bg-primary text-white'
                          : isStaff
                            ? 'rounded-bl-sm border border-sky-200 bg-sky-50 text-foreground'
                            : 'rounded-bl-sm border bg-white text-foreground')
                      }
                    >
                      {isStaff && (
                        <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-sky-700">
                          <Headphones className="size-3" /> Nhân viên MBike
                        </p>
                      )}
                      <p className="whitespace-pre-line text-sm leading-5">
                        {message.text}
                        {message.streaming && <span className="ml-0.5 inline-block h-4 w-1 animate-pulse bg-primary align-middle" />}
                      </p>
                      {!isUser && !isStaff && <SourceList sources={message.sources} />}
                      {!isUser && !isStaff && !message.streaming && !message.failed && message.serverId && (
                        <div className="mt-2 flex items-center gap-1.5 border-t pt-2">
                          <button
                            type="button"
                            disabled={feedbackBusyId === message.id}
                            onClick={() => void sendFeedback(message, 'helpful')}
                            aria-label="Câu trả lời hữu ích"
                            title="Hữu ích"
                            className={
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition disabled:opacity-50 ' +
                              (message.feedback === 'helpful'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                : 'text-muted-foreground hover:border-emerald-200 hover:text-emerald-700')
                            }
                          >
                            {message.feedback === 'helpful' ? <Check className="size-3" /> : <ThumbsUp className="size-3" />}
                            Hữu ích
                          </button>
                          <button
                            type="button"
                            disabled={feedbackBusyId === message.id}
                            onClick={() => void sendFeedback(message, 'unhelpful')}
                            aria-label="Câu trả lời chưa hữu ích"
                            title="Chưa hữu ích"
                            className={
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition disabled:opacity-50 ' +
                              (message.feedback === 'unhelpful'
                                ? 'border-rose-300 bg-rose-50 text-rose-700'
                                : 'text-muted-foreground hover:border-rose-200 hover:text-rose-700')
                            }
                          >
                            {message.feedback === 'unhelpful' ? <Check className="size-3" /> : <ThumbsDown className="size-3" />}
                            Chưa hữu ích
                          </button>
                        </div>
                      )}
                      {message.feedbackError && <p className="mt-1 text-[11px] text-destructive">{message.feedbackError}</p>}
                      <p className={'mt-1 text-right text-[10px] ' + (isUser ? 'text-white/65' : 'text-muted-foreground')}>
                        {message.time}
                        {message.role === 'assistant' && message.unanswered ? ' · chưa đủ dữ liệu' : ''}
                      </p>
                      {message.failed && (
                        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-destructive">
                          <span>{message.error || 'Gửi thất bại.'}</span>
                          {isUser && (
                            <button onClick={() => retry(message)} className="inline-flex shrink-0 items-center gap-1 font-semibold">
                              <RotateCw className="size-3" />
                              Thử lại
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
              {thinking && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="flex gap-1">
                    <i className="size-1.5 animate-bounce rounded-full bg-primary" />
                    <i className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:120ms]" />
                    <i className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:240ms]" />
                  </span>
                  MBike đang soạn câu trả lời…
                </div>
              )}
            </div>
          </div>

          {status === 'bot' && !handoffOpen && (
            <div className="flex items-center justify-between gap-2 border-t bg-white px-3 pt-2 text-[11px] text-muted-foreground">
              <span>Cần người thật hỗ trợ?</span>
              <button
                type="button"
                onClick={() => setHandoffOpen(true)}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium text-primary transition hover:bg-primary/5"
              >
                <Headphones className="size-3.5" /> Chuyển nhân viên
              </button>
            </div>
          )}

          {status === 'bot' && handoffOpen && (
            <div className="border-t bg-white px-3 pt-2">
              <label htmlFor="chat-handoff-reason" className="text-[11px] font-medium text-muted-foreground">
                Lý do cần nhân viên (tùy chọn)
              </label>
              <textarea
                id="chat-handoff-reason"
                value={handoffReason}
                onChange={(event) => setHandoffReason(event.target.value)}
                rows={2}
                maxLength={255}
                placeholder="Ví dụ: Mình cần kiểm tra đơn hàng cụ thể…"
                className="mt-1 w-full resize-none rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-primary"
              />
              {handoffError && <p className="mt-1 text-[11px] text-destructive">{handoffError}</p>}
              <div className="mt-1.5 flex justify-end gap-2 pb-2">
                <button
                  type="button"
                  disabled={handoffBusy}
                  onClick={() => {
                    setHandoffOpen(false)
                    setHandoffError('')
                  }}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={handoffBusy}
                  onClick={() => void requestHandoff()}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white transition hover:bg-primary/90 disabled:opacity-50"
                >
                  <Headphones className="size-3.5" />
                  {handoffBusy ? 'Đang gửi…' : 'Gửi yêu cầu'}
                </button>
              </div>
            </div>
          )}

          <p className="border-t bg-white px-4 pt-2 text-[11px] text-muted-foreground">
            {user
              ? 'Câu trả lời được tổng hợp từ dữ liệu sản phẩm và chính sách của MBike. Bạn có thể hỏi kiểm tra đơn hàng khi đã đăng nhập.'
              : 'Trợ lý trả lời dựa trên dữ liệu sản phẩm và chính sách của MBike.'}
          </p>

          {status === 'closed' ? (
            <div className="bg-white p-3 pt-2">
              <button
                type="button"
                onClick={newConversation}
                className="flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium text-primary transition hover:bg-primary/5"
              >
                <Plus className="size-4" /> Bắt đầu cuộc trò chuyện mới
              </button>
            </div>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void send()
              }}
              className="flex items-end gap-2 bg-white p-3 pt-2"
            >
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void send()
                  }
                }}
                rows={1}
                maxLength={2000}
                aria-label="Nhập tin nhắn"
                placeholder={status === 'bot' ? 'Nhập câu hỏi… (Shift + Enter xuống dòng)' : 'Nhắn cho nhân viên…'}
                className="max-h-28 min-h-11 flex-1 resize-y rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={!draft.trim() || thinking}
                aria-label="Gửi tin nhắn"
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-white transition hover:bg-primary/90 disabled:opacity-45"
              >
                <Send className="size-4" />
              </button>
            </form>
          )}
        </section>
      )}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? 'Đóng chatbot' : 'Mở chatbot MBike'}
        aria-expanded={open}
        className="fixed bottom-4 right-3 z-[70] grid size-14 place-items-center rounded-full bg-primary text-white shadow-lg transition hover:scale-105 hover:bg-primary/90 sm:bottom-6 sm:right-6"
      >
        {open ? (
          <X className="size-6" />
        ) : (
          <>
            <MessageCircle className="size-6" />
            <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-lime-300" />
          </>
        )}
      </button>
    </>
  )
}
