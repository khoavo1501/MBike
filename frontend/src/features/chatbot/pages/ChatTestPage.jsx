import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, Plus, RotateCw, Send, User } from 'lucide-react'
import { chatbotService } from '../chatbotService.js'

const greeting = {
  id: 'greeting',
  role: 'assistant',
  text: 'Xin chào! Đây là trang kiểm thử chatbot RAG của MBike. Bạn thử hỏi về sản phẩm, giá, thông số hoặc chính sách bảo hành, đổi trả, giao hàng.',
  sources: [],
}

const SOURCE_LABELS = {
  product: 'Sản phẩm',
  faq: 'FAQ',
  policy: 'Chính sách',
  manual: 'Bài viết',
}

const stamp = () =>
  new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date())

function Sources({ sources }) {
  if (!sources?.length) return null

  return (
    <div className="mt-2 rounded-lg border bg-slate-50 p-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Nguồn truy xuất ({sources.length})
      </p>
      <ul className="mt-1.5 space-y-1 text-xs">
        {sources.map((source) => (
          <li key={`${source.chunk_id}-${source.document_id}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="rounded bg-white px-1.5 py-0.5 font-medium ring-1 ring-border">
              {SOURCE_LABELS[source.source_type] || 'Tài liệu'}
            </span>
            {source.source_type === 'product' && source.slug ? (
              <Link to={`/products/${source.slug}`} className="font-medium text-primary underline underline-offset-2">
                {source.title}
              </Link>
            ) : (
              <span className="font-medium">{source.title}</span>
            )}
            <span className="text-muted-foreground">điểm {Number(source.score || 0).toFixed(3)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function ChatTestPage() {
  const [messages, setMessages] = useState([greeting])
  const [draft, setDraft] = useState('')
  const [thinking, setThinking] = useState(false)
  const [session, setSession] = useState(() => chatbotService.getStoredSession())
  const listRef = useRef(null)
  const conversationRef = useRef(0)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, thinking])

  useEffect(() => {
    let active = true
    chatbotService
      .getHistory()
      .then(({ session: stored, messages: history }) => {
        if (!active) return
        if (stored) setSession(stored)
        if (history.length && conversationRef.current === 0) {
          setMessages((current) => (current.length > 1 ? current : [greeting, ...history]))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const requestReply = async (text, userMessageId) => {
    const conversation = conversationRef.current
    setThinking(true)

    try {
      const result = await chatbotService.sendMessage({ message: text })
      if (conversation !== conversationRef.current) return
      setSession(result.session)
      if (!result.reply) return
      setMessages((current) => [
        ...current,
        {
          id: result.reply.id ? `srv-${result.reply.id}` : crypto.randomUUID(),
          role: 'assistant',
          text: result.reply.text,
          sources: result.reply.sources,
          unanswered: result.reply.unanswered,
          time: result.reply.time || stamp(),
        },
      ])
    } catch (error) {
      if (conversation !== conversationRef.current) return
      setMessages((current) =>
        current.map((item) =>
          item.id === userMessageId ? { ...item, failed: true, error: error.message } : item,
        ),
      )
    } finally {
      if (conversation === conversationRef.current) setThinking(false)
    }
  }

  const send = async (event) => {
    event?.preventDefault()
    const text = draft.trim()
    if (!text || thinking) return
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
    setThinking(false)
    setMessages([greeting])
    setDraft('')
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Kiểm thử chatbot RAG</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Trang nội bộ để thử hỏi đáp sản phẩm qua API chat thật. Câu trả lời dựa trên tài liệu
            sản phẩm và chính sách đã đồng bộ vào kho tri thức.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {session ? `Phiên hiện tại #${session.id} (${session.token ? 'khách' : 'đã đăng nhập'})` : 'Chưa có phiên — phiên sẽ tạo khi gửi câu hỏi đầu tiên.'}
          </p>
        </div>
        <button
          type="button"
          onClick={newConversation}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition hover:bg-slate-50"
        >
          <Plus className="size-4" /> Phiên mới
        </button>
      </div>

      <section
        ref={listRef}
        aria-live="polite"
        className="mt-5 h-[min(560px,calc(100dvh-19rem))] space-y-4 overflow-y-auto rounded-2xl border bg-[#f6f9f7] p-4"
      >
        {messages.map((message) => (
          <div key={message.id} className={'flex gap-2 ' + (message.role === 'user' ? 'justify-end' : 'justify-start')}>
            {message.role !== 'user' && (
              <span className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-[#102d24] text-lime-300">
                <Bot className="size-4" />
              </span>
            )}
            <div
              className={
                'max-w-[86%] rounded-2xl px-3.5 py-2.5 text-sm ' +
                (message.role === 'user'
                  ? 'rounded-br-sm bg-primary text-white'
                  : 'rounded-bl-sm border bg-white text-foreground')
              }
            >
              <p className="whitespace-pre-line leading-6">{message.text}</p>
              {message.role === 'assistant' && <Sources sources={message.sources} />}
              <p
                className={
                  'mt-1 text-right text-[10px] ' +
                  (message.role === 'user' ? 'text-white/65' : 'text-muted-foreground')
                }
              >
                {message.time}
                {message.role === 'assistant' && message.unanswered ? ' · chưa đủ dữ liệu' : ''}
              </p>
              {message.failed && (
                <div className="mt-2 flex items-center justify-between gap-3 text-xs text-destructive">
                  <span>{message.error || 'Gửi thất bại.'}</span>
                  <button
                    type="button"
                    onClick={() => retry(message)}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold"
                  >
                    <RotateCw className="size-3" /> Thử lại
                  </button>
                </div>
              )}
            </div>
            {message.role === 'user' && (
              <span className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <User className="size-4" />
              </span>
            )}
          </div>
        ))}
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
      </section>

      <form onSubmit={send} className="mt-4 flex items-end gap-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              void send()
            }
          }}
          rows={2}
          maxLength={2000}
          aria-label="Nhập câu hỏi kiểm thử"
          placeholder="Ví dụ: Tư vấn xe đạp địa hình dưới 6 triệu… (Enter để gửi, Shift + Enter xuống dòng)"
          className="min-h-12 flex-1 resize-y rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-primary"
        />
        <button
          type="submit"
          disabled={!draft.trim() || thinking}
          className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary/90 disabled:opacity-45"
        >
          <Send className="size-4" /> Gửi
        </button>
      </form>
    </main>
  )
}
