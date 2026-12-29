import { CheckCircle2, LoaderCircle, PackageCheck, ShoppingBag } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import client from '../api/client.js'
import { orderService } from '../services/orderService.js'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number(value || 0))

export default function OrderSuccessPage() {
  const location = useLocation()
  const [params] = useSearchParams()
  const orderId = params.get('order_id')
  const [order, setOrder] = useState(location.state?.order ?? null)
  const [orderLoadError, setOrderLoadError] = useState(false)
  const [paymentStatus, setPaymentStatus] = useState(
    orderId || order?.payment_method === 'stripe' ? 'checking' : 'cod',
  )

  useEffect(() => {
    if (!orderId) return
    let active = true

    orderService
      .get(orderId)
      .then((loadedOrder) => {
        if (active) setOrder(loadedOrder)
      })
      .catch(() => {
        if (active) setOrderLoadError(true)
      })

    return () => {
      active = false
    }
  }, [orderId])

  useEffect(() => {
    if (!orderId) return
    let active = true
    let attempts = 0
    let timer
    const check = async () => {
      try {
        const { data } = await client.get(`/orders/${orderId}/payment`)
        if (!active) return
        if (data.payment_status === 'paid') {
          setPaymentStatus('paid')
          return
        }
        attempts += 1
        if (attempts >= 5) {
          setPaymentStatus('pending')
          return
        }
        timer = window.setTimeout(check, 2000)
      } catch {
        if (active) setPaymentStatus('pending')
      }
    }
    void check()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [orderId])

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:py-20">
      <section className="rounded-3xl border bg-white px-6 py-10 text-center shadow-sm sm:px-12">
        <CheckCircle2 className="mx-auto size-16 text-emerald-600" strokeWidth={1.7} />
        <h1 className="mt-5 text-3xl font-semibold">
          {paymentStatus === 'paid' || paymentStatus === 'cod'
            ? 'Đặt hàng thành công'
            : 'Đang xác nhận thanh toán'}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Đơn hàng của bạn đang chờ cửa hàng xác nhận.
        </p>

        <div className="mx-auto mt-7 max-w-md rounded-2xl bg-muted/40 p-5 text-left">
          <div className="flex items-center justify-between gap-4 py-2 text-sm">
            <span className="text-muted-foreground">Mã đơn</span>
            <span className="font-semibold">
              {order?.order_code ||
                (orderLoadError ? 'Không tải được đơn hàng' : 'Đang tải đơn hàng...')}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t py-3 text-sm">
            <span className="text-muted-foreground">Thanh toán</span>
            <span className="inline-flex items-center gap-2 font-medium">
              {paymentStatus === 'checking' && <LoaderCircle className="size-4 animate-spin" />}
              {paymentStatus === 'paid'
                ? 'Đã thanh toán qua Stripe'
                : paymentStatus === 'pending'
                  ? 'Thanh toán đang được xác nhận'
                  : 'Thanh toán khi nhận hàng'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t pt-3 text-sm">
            <span className="text-muted-foreground">Tổng tiền</span>
            <span className="text-lg font-bold text-primary">
              {order ? money(order.grand_total) : orderLoadError ? '—' : 'Đang tải...'}
            </span>
          </div>
        </div>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            to="/account/orders"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <PackageCheck className="size-4" />
            Xem đơn hàng
          </Link>
          <Link
            to="/products"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-5 text-sm font-semibold hover:bg-muted"
          >
            <ShoppingBag className="size-4" />
            Tiếp tục mua sắm
          </Link>
        </div>
      </section>
    </main>
  )
}
