import { useState } from 'react'
import { CheckCircle2, Star } from 'lucide-react'
import { reviewService } from '../reviewService.js'

export default function OrderItemReviewBox({ item }) {
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submittedRating, setSubmittedRating] = useState(null)
  const [error, setError] = useState('')

  if (submittedRating !== null) {
    return (
      <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="size-3.5" />
        Đã gửi đánh giá ({submittedRating} sao)
      </div>
    )
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')

    try {
      await reviewService.create(item.product_id || 0, {
        order_item_id: item.id,
        rating,
        comment: comment.trim() || null,
      })
      setSubmittedRating(rating)
      setOpen(false)
    } catch (err) {
      const msg = err.response?.data?.message || ''
      if (msg.toLowerCase().includes('already been taken') || err.response?.status === 422) {
        setError(
          msg.toLowerCase().includes('already been taken')
            ? 'Bạn đã đánh giá sản phẩm trong đơn này rồi.'
            : msg || 'Không thể gửi đánh giá.',
        )
      } else {
        setError('Không thể gửi đánh giá. Vui lòng thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mt-2">
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setError('')
            setOpen(true)
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-secondary/40 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-secondary"
        >
          <Star className="size-3.5 fill-amber-400 text-amber-400" />
          Viết đánh giá
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="mt-2 space-y-3 rounded-xl border bg-muted/30 p-3.5">
          {error && (
            <p role="alert" className="text-xs text-red-600">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium">Chọn số sao:</span>
            <div className="inline-flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  aria-label={`${n} sao`}
                  className="cursor-pointer"
                >
                  <Star
                    className={`size-4 ${
                      n <= rating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/30'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Nhận xét về sản phẩm..."
            className="w-full rounded-lg border bg-white p-2.5 text-xs outline-none focus:border-primary"
          />

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#102d24] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {submitting ? 'Đang gửi...' : 'Gửi đánh giá'}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg border bg-white px-3 py-1.5 text-xs"
            >
              Hủy
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

