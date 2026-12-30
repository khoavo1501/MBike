export default function AddressRadioCard({
  address,
  selected,
  onSelect,
  onEdit,
  radioName = 'saved-address',
}) {
  const fullAddress = [address.street, address.ward, address.district, address.province]
    .filter(Boolean)
    .join(', ')

  return (
    <div
      className={`flex items-start gap-3 p-4 transition ${selected ? 'bg-secondary/30' : 'hover:bg-muted/40'}`}
    >
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
        <input
          type="radio"
          name={radioName}
          value={address.id}
          checked={selected}
          onChange={() => onSelect(address)}
          className="mt-1 accent-primary"
        />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
            {address.receiver_name}
            <span className="font-normal text-muted-foreground">· {address.receiver_phone}</span>
            {address.is_default && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-primary">
                Mặc định
              </span>
            )}
          </span>
          <span className="mt-1 block text-sm leading-6 text-muted-foreground">{fullAddress}</span>
        </span>
      </label>
      {onEdit && (
        <button
          type="button"
          aria-label={`Sửa địa chỉ của ${address.receiver_name}`}
          onClick={() => onEdit(address)}
          className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-primary hover:bg-white"
        >
          Sửa
        </button>
      )}
    </div>
  )
}
