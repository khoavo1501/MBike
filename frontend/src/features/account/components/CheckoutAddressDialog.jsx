import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog.jsx'
import AddressFormFields from './AddressFormFields.jsx'

const emptyAddress = {
  receiver_name: '',
  receiver_phone: '',
  province: '',
  district: '',
  ward: '',
  street: '',
  is_default: false,
}

export default function CheckoutAddressDialog({
  open,
  address,
  isFirstAddress,
  saving,
  error,
  onOpenChange,
  onSave,
}) {
  const [form, setForm] = useState(emptyAddress)
  const isEditing = Boolean(address?.id)

  useEffect(() => {
    if (!open) return
    setForm(
      address
        ? {
            receiver_name: address.receiver_name || '',
            receiver_phone: address.receiver_phone || '',
            province: address.province || '',
            district: address.district || '',
            ward: address.ward || '',
            street: address.street || '',
            is_default: Boolean(address.is_default),
          }
        : { ...emptyAddress, is_default: isFirstAddress },
    )
  }, [address, isFirstAddress, open])

  const setField = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setForm((current) => ({ ...current, [field]: value }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Sửa địa chỉ giao hàng' : 'Thêm địa chỉ giao hàng'}</DialogTitle>
          <DialogDescription>Nhập thông tin người nhận và địa chỉ giao hàng.</DialogDescription>
        </DialogHeader>

        <form
          id="checkout-address-form"
          onSubmit={(event) => {
            event.preventDefault()
            onSave(form)
          }}
          className="grid gap-4"
        >
          <AddressFormFields form={form} onFieldChange={setField} className="grid gap-4 sm:grid-cols-2" />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </form>

        <DialogFooter>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="h-10 rounded-xl border px-4 text-sm font-semibold hover:bg-muted"
          >
            Hủy
          </button>
          <button
            type="submit"
            form="checkout-address-form"
            disabled={saving}
            className="h-10 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? 'Đang lưu...' : 'Lưu địa chỉ'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
