import { useEffect, useState } from 'react'
import { MessageSquareWarning, RefreshCw } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState } from '../../../components/AsyncState.jsx'
import { Button } from '../../../components/ui/button.jsx'
import PortalShell from '../../promo/components/PortalShell.jsx'
import ChatAdminTabs from '../components/ChatAdminTabs.jsx'
import { knowledgeService } from '../knowledgeService.js'

const formatDateTime = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export default function ManagerUnansweredPage() {
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [feedbackFilter, setFeedbackFilter] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let active = true
    knowledgeService
      .listUnanswered({ feedback: feedbackFilter, page, perPage: 20 })
      .then(
        (result) => {
          if (!active) return
          setItems(result.items)
          setMeta(result.meta)
          setError('')
        },
        (requestError) => {
          if (!active) return
          setError(requestError.message || 'Không thể tải danh sách câu hỏi chưa trả lời.')
        },
      )
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [feedbackFilter, page, reloadKey])

  const reload = () => {
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const changeFeedback = (value) => {
    setLoading(true)
    setFeedbackFilter(value)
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
      title="Câu hỏi chưa trả lời"
      subtitle="Các câu hỏi chatbot chưa đủ dữ liệu trả lời hoặc bị khách đánh giá chưa hữu ích — dùng để bổ sung tài liệu tri thức."
      actions={
        <Button variant="outline" onClick={reload} disabled={loading}>
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Tải lại
        </Button>
      }
    >
      <ChatAdminTabs />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-white p-4">
          {[
            ['', 'Tất cả'],
            ['unhelpful', 'Khách đánh giá chưa hữu ích'],
          ].map(([value, label]) => (
            <button
              key={value || 'all'}
              type="button"
              onClick={() => changeFeedback(value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                feedbackFilter === value
                  ? 'border-primary bg-primary text-white'
                  : 'text-muted-foreground hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingState message="Đang tải câu hỏi chưa trả lời…" />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={MessageSquareWarning}
            title="Chưa có câu hỏi nào cần bổ sung"
            description="Khi chatbot không tìm được ngữ cảnh phù hợp hoặc khách đánh giá câu trả lời chưa hữu ích, các câu hỏi sẽ xuất hiện tại đây."
          />
        ) : (
          <>
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item.id} className="rounded-2xl border bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        Phiên #{item.session_id}
                      </span>
                      {item.is_unanswered && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">
                          Bot chưa đủ dữ liệu
                        </span>
                      )}
                      {item.feedback === 'unhelpful' && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 font-medium text-rose-700">
                          Khách đánh giá chưa hữu ích
                        </span>
                      )}
                      {item.feedback === 'helpful' && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                          Khách đánh giá hữu ích
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDateTime(item.created_at)}</span>
                  </div>

                  <div className="mt-3 space-y-2 text-sm">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Câu hỏi của khách</p>
                      <p className="mt-1 whitespace-pre-line font-medium">{item.question || '(Không tìm thấy câu hỏi trước đó)'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Câu trả lời của bot</p>
                      <p className="mt-1 whitespace-pre-line text-muted-foreground">{item.content}</p>
                    </div>
                    {Array.isArray(item.sources) && item.sources.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Nguồn đã dùng: {item.sources.map((source) => source.title).filter(Boolean).join(', ')}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>
                Tổng {total} câu hỏi · Trang {currentPage}/{lastPage}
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
