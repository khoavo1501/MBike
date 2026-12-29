import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog.jsx'
import { Button } from '../../../components/ui/button.jsx'
import { Textarea } from '../../../components/ui/textarea.jsx'

const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)

export default function OrderChangeRequestDialog({
  open,
  order,
  requestTypes,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}) {
  const initialType = requestTypes[0]?.value ?? ''
  const initialLabel = requestTypes[0]?.label ?? ''
  const title = initialType === 'cancel' && requestTypes.length === 1
    ? 'Yêu cầu hủy đơn'
    : 'Yêu cầu trả hàng/hoàn tiền'
  const type = initialType
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (!open) return
    setReason('')
  }, [open, initialType])

  const close = () => {
    if (!submitting) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (!submitting ? onOpenChange(nextOpen) : null)}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Gửi yêu cầu để cửa hàng xem xét. Nếu muốn đổi sản phẩm, vui lòng trả hàng rồi đặt đơn mới.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <section className="rounded-xl bg-muted/50 p-4 text-sm">
            <p className="font-semibold">Đơn {order.order_code}</p>
            <div className="mt-2 space-y-1 text-muted-foreground">
              {(order.order_items || []).map((item) => (
                <p key={item.id}>
                  {item.product_name} · {item.variant_label} · SL {item.quantity}
                </p>
              ))}
              <p className="pt-1 font-semibold text-foreground">
                Tổng tiền: {money(Number(order.grand_total || 0))}
              </p>
            </div>
          </section>

          <div className="grid gap-2">
            <p className="text-sm font-medium">
              Loại yêu cầu
            </p>
            <p className="rounded-lg border bg-muted/30 px-3 py-2.5 text-sm">{initialLabel}</p>
          </div>

          <div className="grid gap-2">
            <label htmlFor="order-request-reason" className="text-sm font-medium">
              Lý do <span className="text-destructive">*</span>
            </label>
            <Textarea
              id="order-request-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Nhập lý do bạn gửi yêu cầu"
              maxLength={1000}
              rows={4}
              required
              disabled={submitting}
            />
            <p className="text-right text-xs text-muted-foreground">{reason.length}/1000 ký tự</p>
          </div>

          {type === 'return' && (
            <p className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              Cửa hàng sẽ xử lý yêu cầu sau khi nhận được hàng trả. Nếu đơn đã thanh toán, tiền được
              hoàn sau khi cửa hàng duyệt yêu cầu.
            </p>
          )}
          {type === 'cancel' && order.payment_status === 'paid' && (
            <p className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
              Vì đơn đã thanh toán, tiền chỉ được hoàn sau khi cửa hàng duyệt yêu cầu hủy.
            </p>
          )}

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={submitting}>
            Đóng
          </Button>
          <Button
            type="button"
            onClick={() => onSubmit({ type, reason: reason.trim() })}
            disabled={submitting || !type || !reason.trim()}
          >
            {submitting ? 'Đang gửi...' : 'Gửi yêu cầu'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
