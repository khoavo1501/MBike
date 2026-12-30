import { useEffect, useState } from 'react'
import { Check, Eye, EyeOff, MessageSquare, Star } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import PortalShell from '../../promo/components/PortalShell.jsx'
import { reviewService } from '../reviewService.js'

export default function ReviewModerationPage() {
  const role = useAuthStore((s) => s.role)
  const isManager = role === 'manager'

  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [visibilityFilter, setVisibilityFilter] = useState('')
  const [ratingFilter, setRatingFilter] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const [replyOpenId, setReplyOpenId] = useState(null)
  const [replyText, setReplyText] = useState('')
  const [savingReply, setSavingReply] = useState(false)

  useEffect(() => {
    let cancelled = false
    reviewService
      .listInternal({ is_visible: visibilityFilter, rating: ratingFilter })
      .then((res) => {
        if (!cancelled) {
          setReviews(res.items)
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Không thể tải danh sách đánh giá.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [visibilityFilter, ratingFilter, refreshKey])

  const reload = () => setRefreshKey((k) => k + 1)

  const showNotice = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3000)
  }

  const handleReplySubmit = async (reviewId) => {
    if (!replyText.trim()) return
    setSavingReply(true)
    try {
      await reviewService.reply(reviewId, replyText.trim())
      setReplyOpenId(null)
      setReplyText('')
      showNotice('Đã gửi phản hồi đánh giá.')
      reload()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể gửi phản hồi.')
    } finally {
      setSavingReply(false)
    }
  }

  const handleToggleVisibility = async (review) => {
    try {
      await reviewService.toggleVisibility(review.id, !review.is_visible)
      showNotice(review.is_visible ? 'Đã ẩn đánh giá.' : 'Đã hiện đánh giá.')
      reload()
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể thay đổi trạng thái hiển thị.')
    }
  }

  return (
    <PortalShell
      title="Kiểm duyệt Đánh giá sản phẩm"
      subtitle="Staff trả lời đánh giá; Manager kiểm duyệt ẩn/hiện đánh giá vi phạm"
    >
      {notice && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <Check className="size-4" />
          {notice}
        </div>
      )}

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
          <select
            value={visibilityFilter}
            onChange={(e) => setVisibilityFilter(e.target.value)}
            className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
          >
            <option value="">Tất cả hiển thị</option>
            <option value="true">Đang hiển thị</option>
            <option value="false">Đã ẩn</option>
          </select>

          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="h-10 rounded-xl border bg-white px-3 text-sm outline-none"
          >
            <option value="">Tất cả số sao</option>
            {[5, 4, 3, 2, 1].map((s) => (
              <option key={s} value={s}>
                {s} sao
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Đang tải đánh giá...
          </div>
        ) : reviews.length === 0 ? (
          <div className="p-12 text-center">
            <Star className="mx-auto size-9 text-muted-foreground" />
            <p className="mt-3 font-semibold">Không có đánh giá nào phù hợp</p>
          </div>
        ) : (
          <div className="divide-y">
            {reviews.map((review) => (
              <div key={review.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-primary">
                        Review #{review.id} · SP #{review.product_id}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                        <Star className="size-3 fill-amber-400 text-amber-400" />
                        {review.rating} sao
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-medium ${
                          review.is_visible
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {review.is_visible ? 'Hiển thị' : 'Đang ẩn'}
                      </span>
                    </div>

                    <p className="mt-2 text-sm text-foreground">
                      {review.comment || '(Không có nhận xét)'}
                    </p>

                    {review.replies?.length > 0 && (
                      <div className="mt-3 space-y-2 border-l-2 border-primary/30 pl-3">
                        {review.replies.map((rep) => (
                          <div key={rep.id} className="rounded-lg bg-muted/40 px-3 py-2 text-xs">
                            <span className="font-semibold text-primary">Phản hồi: </span>
                            <span>{rep.content}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="inline-flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyOpenId(replyOpenId === review.id ? null : review.id)
                        setReplyText('')
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                    >
                      <MessageSquare className="size-3.5" />
                      Trả lời
                    </button>

                    {isManager && (
                      <button
                        type="button"
                        onClick={() => void handleToggleVisibility(review)}
                        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                      >
                        {review.is_visible ? (
                          <>
                            <EyeOff className="size-3.5 text-red-600" />
                            Ẩn
                          </>
                        ) : (
                          <>
                            <Eye className="size-3.5 text-emerald-700" />
                            Hiện
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {replyOpenId === review.id && (
                  <div className="mt-4 flex flex-wrap gap-2 rounded-xl bg-muted/40 p-3">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Nhập nội dung phản hồi khách hàng..."
                      className="h-9 min-w-56 flex-1 rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      disabled={savingReply}
                      onClick={() => void handleReplySubmit(review.id)}
                      className="rounded-lg bg-[#102d24] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {savingReply ? 'Đang gửi...' : 'Gửi phản hồi'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </PortalShell>
  )
}

