import { useState } from 'react'
import { CheckCircle2, Download, LoaderCircle, Mail } from 'lucide-react'
import { posStripeService } from '../posStripeService.js'

export default function PosBillEmailForm({ orderId }) {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [downloading, setDownloading] = useState(false)

  const sendBill = async (event) => {
    event.preventDefault()
    setSending(true)
    setMessage('')
    setError('')

    try {
      const data = await posStripeService.sendBill(orderId, email)
      setMessage(data.message || 'Đã gửi bill đến email khách hàng.')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không thể gửi bill. Vui lòng thử lại.')
    } finally {
      setSending(false)
    }
  }

  const downloadBill = async () => {
    setDownloading(true)
    setError('')

    try {
      await posStripeService.downloadBill(orderId)
    } catch {
      setError('Không thể tải bill PDF. Vui lòng thử lại.')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <form className="grid w-full gap-3 text-left" onSubmit={sendBill}>
      <button
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold hover:border-primary hover:text-primary disabled:opacity-60"
        type="button"
        disabled={downloading}
        onClick={downloadBill}
      >
        {downloading ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
        {downloading ? 'Đang tải…' : 'Tải bill PDF'}
      </button>
      <label className="grid gap-2 text-sm font-medium" htmlFor="pos-bill-email">
        Email khách hàng
        <input
          id="pos-bill-email"
          type="email"
          autoComplete="email"
          required
          maxLength={255}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="khach@example.com"
          className="h-10 rounded-lg border px-3 font-normal outline-none focus:border-primary"
        />
      </label>
      <button
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white disabled:opacity-60"
        type="submit"
        disabled={sending || !email.trim()}
      >
        {sending ? <LoaderCircle className="size-4 animate-spin" /> : <Mail className="size-4" />}
        {sending ? 'Đang gửi…' : 'Gửi bill'}
      </button>
      {message ? (
        <p className="flex items-center gap-2 text-sm text-emerald-700" role="status">
          <CheckCircle2 className="size-4 shrink-0" />
          {message}
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
    </form>
  )
}
