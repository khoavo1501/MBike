import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog.jsx'
import AddressRadioCard from './AddressRadioCard.jsx'

export default function OrderEditDialog({
  open,
  order,
  addresses,
  saving,
  error,
  onOpenChange,
  onSave,
  onAddAddress,
}) {
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [wasOpen, setWasOpen] = useState(false)

  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setSelectedAddressId('')
      setReceiverPhone(order?.receiver_phone || '')
    }
  }

  const selectAddress = (address) => {
    setSelectedAddressId(String(address.id))
    setReceiverPhone(address.receiver_phone || '')
  }

  const currentAddress = [order?.shipping_address].filter(Boolean).join('')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-2xl p-6 sm:p-8">
        <DialogHeader>
          <DialogTitle>Sửa thông tin giao hàng</DialogTitle>
          <DialogDescription>Đơn chỉ có thể chỉnh sửa khi đang chờ xác nhận.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-5">
          <section className="rounded-xl border bg-muted/20 p-4">
            <p className="text-sm font-semibold">
              Đang giao đến: {order?.receiver_name} · {order?.receiver_phone}
            </p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{currentAddress}</p>
          </section>

          {addresses.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Đổi địa chỉ</h3>
              <div className="divide-y rounded-xl border">
                {addresses.map((address) => (
                  <AddressRadioCard
                    key={address.id}
                    address={address}
                    selected={selectedAddressId === String(address.id)}
                    onSelect={selectAddress}
                    radioName="order-shipping-address"
                  />
                ))}
              </div>
            </section>
          )}

          <button
            type="button"
            onClick={onAddAddress}
            className="w-fit text-sm font-semibold text-primary hover:underline"
          >
            + Thêm địa chỉ mới
          </button>

          <label className="grid gap-1.5 text-sm font-medium">
            SĐT nhận hàng
            <input
              type="tel"
              required
              minLength={8}
              maxLength={20}
              value={receiverPhone}
              onChange={(event) => setReceiverPhone(event.target.value)}
              className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </label>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="h-10 rounded-xl border px-4 text-sm font-semibold hover:bg-muted disabled:opacity-60"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => onSave({
              ...(selectedAddressId ? { address_id: Number(selectedAddressId) } : {}),
              receiver_phone: receiverPhone.trim(),
            })}
            disabled={saving || receiverPhone.trim().length < 8}
            className="h-10 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
