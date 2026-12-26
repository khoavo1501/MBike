export default function AddressFormFields({ form, onFieldChange, className = '' }) {
  return (
    <>
      <div className={className}>
        <label className="field grid gap-2 text-sm font-medium">
          <span>Người nhận</span>
          <input
            type="text"
            value={form.receiver_name}
            onChange={onFieldChange('receiver_name')}
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </label>
        <label className="field grid gap-2 text-sm font-medium">
          <span>Số điện thoại</span>
          <input
            type="tel"
            value={form.receiver_phone}
            onChange={onFieldChange('receiver_phone')}
            required
            maxLength={20}
            pattern="[0-9+() .-]{8,20}"
            autoComplete="tel"
            className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </label>
        <label className="field grid gap-2 text-sm font-medium">
          <span>Tỉnh / Thành phố</span>
          <input
            type="text"
            value={form.province}
            onChange={onFieldChange('province')}
            required
            maxLength={100}
            className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </label>
        <label className="field grid gap-2 text-sm font-medium">
          <span>Quận / Huyện</span>
          <input
            type="text"
            value={form.district}
            onChange={onFieldChange('district')}
            required
            maxLength={100}
            className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </label>
        <label className="field grid gap-2 text-sm font-medium">
          <span>Phường / Xã</span>
          <input
            type="text"
            value={form.ward}
            onChange={onFieldChange('ward')}
            required
            maxLength={100}
            className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </label>
        <label className="field grid gap-2 text-sm font-medium">
          <span>Số nhà, đường</span>
          <input
            type="text"
            value={form.street}
            onChange={onFieldChange('street')}
            required
            maxLength={255}
            autoComplete="street-address"
            className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </label>
      </div>
      <label className="checkbox-row flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={form.is_default}
          onChange={onFieldChange('is_default')}
        />
        <span>Đặt làm địa chỉ mặc định</span>
      </label>
    </>
  )
}
