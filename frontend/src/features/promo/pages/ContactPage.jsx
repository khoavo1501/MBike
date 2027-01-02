import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, Mail, MapPin, Phone, Send } from 'lucide-react'
import { promoService } from '../promoService.js'

const INITIAL_FORM = {
  name: '',
  email: '',
  phone: '',
  message: '',
}

export default function ContactPage() {
  const [searchParams] = useSearchParams()
  const refundOrderCode = searchParams.get('topic') === 'refund' ? searchParams.get('order') : null
  const [form, setForm] = useState(() => ({
    ...INITIAL_FORM,
    message: refundOrderCode ? `Tôi cần hỗ trợ về khoản hoàn tiền của đơn ${refundOrderCode}.` : '',
  }))
  const [submitting, setSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }))
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setSuccessMessage('')
    setErrorMessage('')
    setFieldErrors({})

    try {
      const response = await promoService.sendContact(form)
      setSuccessMessage(
        response?.message || 'Đã tiếp nhận thông tin liên hệ. Chúng tôi sẽ phản hồi sớm nhất.',
      )
      setForm(INITIAL_FORM)
    } catch (err) {
      if (err.response?.status === 422 && err.response?.data?.errors) {
        setFieldErrors(err.response.data.errors)
        setErrorMessage(err.response.data.message || 'Vui lòng kiểm tra lại thông tin đã nhập.')
      } else {
        setErrorMessage(err.response?.data?.message || 'Không thể gửi liên hệ. Vui lòng thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-12 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
        <section className="rounded-3xl bg-[#102d24] p-8 text-white sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-300">
            Contact MBike
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Liên hệ với chúng tôi</h1>
          <p className="mt-4 text-sm leading-6 text-white/75">
            Cần tư vấn chọn xe phù hợp chiều cao, kiểm tra tình trạng đơn hàng hoặc đặt lịch bảo
            dưỡng? Hãy gửi tin nhắn cho đội ngũ MBike.
          </p>

          <div className="mt-8 space-y-5 text-sm">
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 size-5 shrink-0 text-lime-300" />
              <div>
                <p className="font-semibold">Hotline tư vấn</p>
                <p className="text-white/70">1900 6868 (08:30 – 21:00 hằng ngày)</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 size-5 shrink-0 text-lime-300" />
              <div>
                <p className="font-semibold">Email hỗ trợ</p>
                <p className="text-white/70">support@mbike.vn</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 size-5 shrink-0 text-lime-300" />
              <div>
                <p className="font-semibold">Showroom chính</p>
                <p className="text-white/70">01 Võ Văn Ngân, TP. Thủ Đức, TP. Hồ Chí Minh</p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border bg-white p-8 sm:p-10">
          <h2 className="text-xl font-semibold">Gửi tin nhắn liên hệ</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Chúng tôi thường phản hồi trong vòng 2 giờ làm việc.
          </p>

          {successMessage && (
            <div
              role="status"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="contact-name" className="block text-sm font-medium">
                Họ và tên <span className="text-red-500">*</span>
              </label>
              <input
                id="contact-name"
                type="text"
                required
                value={form.name}
                onChange={handleChange('name')}
                placeholder="Nguyễn Văn A"
                className="mt-1.5 h-11 w-full rounded-xl border px-3.5 text-sm outline-none focus:border-primary"
              />
              {fieldErrors.name && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.name[0]}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="contact-email" className="block text-sm font-medium">
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={handleChange('email')}
                  placeholder="ban@example.com"
                  className="mt-1.5 h-11 w-full rounded-xl border px-3.5 text-sm outline-none focus:border-primary"
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.email[0]}</p>
                )}
              </div>

              <div>
                <label htmlFor="contact-phone" className="block text-sm font-medium">
                  Số điện thoại
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  value={form.phone}
                  onChange={handleChange('phone')}
                  placeholder="0901234567"
                  className="mt-1.5 h-11 w-full rounded-xl border px-3.5 text-sm outline-none focus:border-primary"
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.phone[0]}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-sm font-medium">
                Nội dung cần hỗ trợ <span className="text-red-500">*</span>
              </label>
              <textarea
                id="contact-message"
                required
                rows={5}
                value={form.message}
                onChange={handleChange('message')}
                placeholder="Nhập câu hỏi hoặc yêu cầu tư vấn của bạn..."
                className="mt-1.5 w-full rounded-xl border p-3.5 text-sm outline-none focus:border-primary"
              />
              {fieldErrors.message && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.message[0]}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-full bg-[#102d24] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#184436] disabled:opacity-60"
            >
              <Send className="size-4" />
              {submitting ? 'Đang gửi...' : 'Gửi liên hệ'}
            </button>
          </form>
        </section>
      </div>
    </main>
  )
}
