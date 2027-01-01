import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Clock3, LoaderCircle } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import PosBillEmailForm from './PosBillEmailForm.jsx'
import { posStripeService } from '../posStripeService.js'

const paymentMessages = {
  unpaid: 'Đang chờ khách thanh toán',
  paid: 'Thanh toán thành công',
  failed: 'Thanh toán thất bại',
}

export default function PosStripeCheckout({ orderId, resume = false, onPaid, onCancelled }) {
  const [checkoutUrl, setCheckoutUrl] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('unpaid')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const callbacks = useRef({ onPaid, onCancelled })

  useEffect(() => {
    callbacks.current = { onPaid, onCancelled }
  }, [onCancelled, onPaid])

  useEffect(() => {
    let active = true
    let pollTimer

    const refreshStatus = async () => {
      try {
        const status = await posStripeService.getPaymentStatus(orderId)
        if (!active) return

        setPaymentStatus(status.payment_status)
        if (status.payment_status === 'paid') {
          callbacks.current.onPaid?.(status)
          return
        }
        if (status.order_status === 'cancelled' || status.payment_status === 'failed') {
          callbacks.current.onCancelled?.(status)
          return
        }
      } catch {
        if (active) setError('Không thể cập nhật trạng thái thanh toán. Đang thử lại…')
      }

      if (active) pollTimer = window.setTimeout(refreshStatus, 2500)
    }

    const startCheckout = async () => {
      if (resume) {
        setLoading(false)
        await refreshStatus()
        return
      }

      try {
        const session = await posStripeService.createSession(orderId)
        if (!active) return
        setCheckoutUrl(session.checkout_url)
        setLoading(false)
        await refreshStatus()
      } catch (requestError) {
        if (!active) return
        setError(requestError.response?.data?.message || 'Không thể tạo phiên thanh toán Stripe.')
        setLoading(false)
      }
    }

    startCheckout()

    return () => {
      active = false
      window.clearTimeout(pollTimer)
    }
  }, [orderId, resume])

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border p-4 text-sm" role="status">
        <LoaderCircle className="size-4 animate-spin" />
        Đang tạo phiên thanh toán…
      </div>
    )
  }

  if (error && !checkoutUrl) {
    return (
      <div className="flex items-start gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800" role="alert">
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        {error}
      </div>
    )
  }

  const paid = paymentStatus === 'paid'
  const failed = paymentStatus === 'failed'

  return (
    <section className="grid justify-items-center gap-4 rounded-2xl border bg-white p-5 text-center">
      <div className="flex items-center gap-2 font-semibold">
        {paid ? <CheckCircle2 className="size-5 text-emerald-600" /> : null}
        {failed ? <AlertCircle className="size-5 text-red-600" /> : null}
        {!paid && !failed ? <Clock3 className="size-5 text-amber-600" /> : null}
        {paymentMessages[paymentStatus] || paymentMessages.unpaid}
      </div>

      {!paid && !failed && checkoutUrl ? (
        <>
          <QRCodeSVG value={checkoutUrl} size={224} level="M" includeMargin />
          <p className="max-w-sm text-sm text-muted-foreground">
            Quét mã QR bằng điện thoại để mở trang thanh toán Stripe.
          </p>
          <a
            className="text-sm font-medium text-primary underline underline-offset-4"
            href={checkoutUrl}
            target="_blank"
            rel="noreferrer"
          >
            Mở trang thanh toán
          </a>
        </>
      ) : null}

      {!paid && !failed && !checkoutUrl ? (
        <p className="max-w-sm text-sm text-muted-foreground" role="status">
          Đang chờ Stripe xác nhận kết quả thanh toán…
        </p>
      ) : null}

      {error ? <p className="text-sm text-amber-800" role="status">{error}</p> : null}
      {paid ? <PosBillEmailForm orderId={orderId} /> : null}
    </section>
  )
}
