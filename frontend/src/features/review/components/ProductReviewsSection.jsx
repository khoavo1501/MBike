import { useEffect, useState } from 'react'
import { MessageSquare, Pencil, Star, Trash2 } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import { reviewService } from '../reviewService.js'

function Stars({ value, interactive = false, onChange }) {
  return (
    <div className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!interactive}
          onClick={() => interactive && onChange?.(n)}
          aria-label={`${n} sao`}
          className={interactive ? 'cursor-pointer' : 'cursor-default'}
        >
          <Star
            className={`size-4 ${
              n <= value ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/30'
            }`}
          />
        </button>
      ))}
    </div>
  )
}

export default function ProductReviewsSection({ productId }) {
  const user = useAuthStore((s) => s.user)
  const role = useAuthStore((s) => s.role)
  const isCustomer = role === 'customer'

  const [reviews, setReviews] = useState([])
  const [summary, setSummary] = useState({ review_count: 0, avg_rating: 0 })
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [lastPage, setLastPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [orderItemId, setOrderItemId] = useState('')
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!productId) return
    let cancelled = false
    reviewService
      .listByProduct(productId, page)
      .then((res) => {
        if (!cancelled) {
          setReviews(res.items)
          setSummary(res.summary)
          setLastPage(res.lastPage)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [productId, page, refreshKey])

  const reload = () => setRefreshKey((k) => k + 1)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setFeedback('')

    try {
      if (editingId) {
        await reviewService.update(editingId, { rating, comment })
        setFeedback('Đã cập nhật đánh giá của bạn.')
      } else {
        await reviewService.create(productId, {
          order_item_id: Number(orderItemId),
          rating,
          comment,
        })
        setFeedback('Cảm ơn bạn đã gửi đánh giá!')
      }
      setShowForm(false)
      setEditingId(null)
      setOrderItemId('')
      setComment('')
      setRating(5)
      reload()
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Bạn chỉ có thể đánh giá sau khi đơn hàng chứa sản phẩm này đã giao thành công.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleEdit = (review) => {
    setEditingId(review.id)
    setRating(review.rating)
    setComment(review.comment || '')
    setError('')
    setShowForm(true)
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Xóa đánh giá này?')) return
    try {
      await reviewService.remove(id)
      reload()
    } catch {
      // Ignore
    }
  }

  return (
    <section className="mt-10 rounded-2xl border bg-white p-6 sm:p-9">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
        <div>
          <h2 className="text-xl font-semibold">Đánh giá sản phẩm</h2>
          <div className="mt-2 flex items-center gap-3 text-sm">
            <Stars value={Math.round(summary.avg_rating || 0)} />
            <span className="font-semibold">{summary.avg_rating || 0} / 5</span>
            <span className="text-muted-foreground">({summary.review_count} đánh giá)</span>
          </div>
        </div>

        {isCustomer && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null)
              setRating(5)
              setComment('')
              setError('')
              setShowForm((v) => !v)
            }}
            className="rounded-xl bg-[#102d24] px-4 py-2 text-sm font-semibold text-white hover:bg-[#184436]"
          >
            {showForm ? 'Đóng biểu mẫu' : 'Viết đánh giá'}
          </button>
        )}
      </div>

      {feedback && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      {showForm && isCustomer && (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4 rounded-xl border bg-muted/30 p-5">
          <p className="text-sm font-semibold">
            {editingId ? 'Chỉnh sửa đánh giá' : 'Đánh giá sản phẩm đã nhận hàng'}
          </p>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {!editingId && (
            <div>
              <label className="block text-xs font-medium">Mã dòng đơn hàng (order_item_id) *</label>
              <input
                type="number"
                required
                min={1}
                value={orderItemId}
                onChange={(e) => setOrderItemId(e.target.value)}
                placeholder="Nhập mã dòng sản phẩm trong đơn đã giao"
                className="mt-1 h-10 w-full max-w-xs rounded-xl border bg-white px-3 text-sm outline-none focus:border-primary"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium">Số sao *</label>
            <Stars value={rating} interactive onChange={setRating} />
          </div>

          <div>
            <label className="block text-xs font-medium">Nhận xét</label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Chia sẻ trải nghiệm sử dụng xe đạp..."
              className="mt-1 w-full rounded-xl border bg-white p-3 text-sm outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {submitting ? 'Đang gửi...' : editingId ? 'Lưu cập nhật' : 'Gửi đánh giá'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Đang tải đánh giá...</p>
      ) : reviews.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Chưa có đánh giá nào cho sản phẩm này.
        </p>
      ) : (
        <div className="mt-5 divide-y">
          {reviews.map((review) => {
            const isOwner = user && Number(user.id) === Number(review.user_id)
            return (
              <article key={review.id} className="py-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Stars value={review.rating} />
                    <span className="text-xs text-muted-foreground">
                      {review.created_at
                        ? new Date(review.created_at).toLocaleDateString('vi-VN')
                        : ''}
                    </span>
                  </div>
                  {isOwner && (
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleEdit(review)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs hover:bg-muted"
                      >
                        <Pencil className="size-3" />
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(review.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="size-3" />
                        Xóa
                      </button>
                    </div>
                  )}
                </div>

                {review.comment && (
                  <p className="mt-2.5 text-sm leading-6 text-foreground/90">{review.comment}</p>
                )}

                {review.replies?.length > 0 && (
                  <div className="mt-3 space-y-2 border-l-2 border-primary/30 pl-4">
                    {review.replies.map((reply) => (
                      <div key={reply.id} className="rounded-xl bg-muted/40 p-3 text-xs">
                        <p className="inline-flex items-center gap-1.5 font-semibold text-primary">
                          <MessageSquare className="size-3.5" />
                          Phản hồi từ MBike
                        </p>
                        <p className="mt-1 text-sm text-foreground">{reply.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {lastPage > 1 && (
        <div className="mt-4 flex items-center justify-between border-t pt-4 text-xs text-muted-foreground">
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

