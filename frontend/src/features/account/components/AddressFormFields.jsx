import { useMemo, useState } from 'react'

const PROVINCES = [
  'An Giang', 'Bắc Ninh', 'Cà Mau', 'Cần Thơ', 'Cao Bằng', 'Đà Nẵng',
  'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Nội',
  'Hà Tĩnh', 'Hải Phòng', 'Hồ Chí Minh', 'Huế', 'Hưng Yên', 'Khánh Hòa',
  'Lai Châu', 'Lâm Đồng', 'Lạng Sơn', 'Lào Cai', 'Nghệ An', 'Ninh Bình',
  'Phú Thọ', 'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh',
  'Thái Nguyên', 'Thanh Hóa', 'Tuyên Quang', 'Vĩnh Long',
]

// Vietnam administrative data, CC BY 4.0: https://openadmindata.org/api/vn/
let wardsRequest
function normalizeDivisionName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi')
    .replace(/^(tinh|thanh pho|tp\.?|t\.p\.?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseWardRecords(payload) {
  const rows = payload?.entities ?? payload?.data?.ward ?? payload?.data ?? payload
  if (!Array.isArray(rows)) return []

  return rows.map((ward) => ({
    name_local: ward.name_local ?? ward.name?.local,
    parent_name_local: ward.parent_name_local ?? ward.parent?.name_local ?? ward.parent?.name?.local,
  })).filter((ward) => ward.name_local && ward.parent_name_local)
}

function getVietnamWards() {
  if (!wardsRequest) {
    wardsRequest = fetch('https://api.openadmindata.org/api/v1/vn/ward.json')
      .then((response) => {
        if (!response.ok) throw new Error('Không tải được danh sách phường/xã.')
        return response.json()
      })
      .then(parseWardRecords)
      .then((records) => {
        if (!records.length) throw new Error('API không trả về danh sách phường/xã hợp lệ.')
        return records
      })
      .catch(async () => {
        const response = await fetch('https://raw.githubusercontent.com/open-admin-data/vietnam-administrative-divisions/main/data/all-ward.json')
        if (!response.ok) throw new Error('Không tải được danh sách phường/xã.')
        const records = parseWardRecords(await response.json())
        if (!records.length) throw new Error('Nguồn dự phòng không có danh sách phường/xã hợp lệ.')
        return records
      })
      .catch((error) => {
        wardsRequest = undefined
        throw error
      })
  }
  return wardsRequest
}

function SearchableField({ label, value, options, onChange, disabled = false, onFocus, allowCustom = false }) {
  const [query, setQuery] = useState(value || '')
  const [prevValue, setPrevValue] = useState(value)
  const [open, setOpen] = useState(false)
  const filteredOptions = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('vi')
    return options.filter((option) => option.toLocaleLowerCase('vi').includes(normalized))
  }, [options, query])

  if (value !== prevValue) {
    setPrevValue(value)
    setQuery(value || '')
  }

  const select = (option) => {
    setQuery(option)
    onChange(option)
    setOpen(false)
  }

  return (
    <div className="relative grid gap-2 text-sm font-medium">
      <label>
        <span className="mb-2 block">{label}</span>
        <span className={`flex h-11 items-center rounded-xl border bg-white transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 ${disabled ? 'cursor-not-allowed bg-muted/50 opacity-60' : ''}`}>
          <input
            type="text"
            role="combobox"
            aria-label={label}
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={`${label.replaceAll(/[^a-z0-9]/gi, '-')}-options`}
            value={query}
            disabled={disabled}
            required
            maxLength={100}
            autoComplete="off"
            onFocus={() => {
              setOpen(true)
              onFocus?.()
            }}
            onBlur={() => {
              window.setTimeout(() => {
                setOpen(false)
                if (!allowCustom && !options.includes(query)) setQuery(value || '')
              }, 120)
            }}
            onChange={(event) => {
              const next = event.target.value
              setQuery(next)
              setOpen(true)
              if (allowCustom) onChange(next)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpen(false)
              if (event.key === 'Enter' && open && filteredOptions.length) {
                event.preventDefault()
                select(filteredOptions[0])
              }
            }}
            className="h-full min-w-0 flex-1 rounded-l-xl bg-transparent px-3 font-normal outline-none"
          />
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Mở danh sách ${label}`}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setOpen((current) => !current)}
            className="grid h-full w-10 place-items-center rounded-r-xl text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed"
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}>
              <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </span>
      </label>
      {open && !disabled && (options.length > 0 || allowCustom) && (
        <div id={`${label.replaceAll(/[^a-z0-9]/gi, '-')}-options`} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-[80] mt-1 max-h-60 overflow-y-auto rounded-xl border border-border bg-white p-1.5 shadow-xl ring-1 ring-black/5">
          {filteredOptions.length ? filteredOptions.map((option) => (
            <button
              type="button"
              role="option"
              aria-selected={value === option}
              key={option}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(option)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-normal transition ${value === option ? 'bg-primary/10 font-medium text-primary' : 'hover:bg-muted'}`}
            >
              <span>{option}</span>
              {value === option && <span aria-hidden="true" className="text-primary">✓</span>}
            </button>
          )) : !allowCustom && <p className="px-3 py-2 text-sm font-normal text-muted-foreground">Không tìm thấy kết quả.</p>}
          {allowCustom && query.trim() && !filteredOptions.some((item) => item.toLocaleLowerCase('vi') === query.trim().toLocaleLowerCase('vi')) && (
            <button type="button" role="option" onMouseDown={(event) => event.preventDefault()} onClick={() => select(query.trim())} className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-normal text-primary hover:bg-muted">
              Dùng “{query.trim()}”
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default function AddressFormFields({ form, onFieldChange, className = '' }) {
  const [wards, setWards] = useState([])
  const [wardsLoading, setWardsLoading] = useState(false)
  const [wardsLoadFailed, setWardsLoadFailed] = useState(false)

  const loadWards = () => {
    if (wards.length || wardsLoading || wardsLoadFailed) return
    setWardsLoading(true)
    getVietnamWards()
      .then((records) => setWards(Array.isArray(records) ? records : []))
      .catch(() => setWardsLoadFailed(true))
      .finally(() => setWardsLoading(false))
  }

  const wardOptions = useMemo(() => wards
    .filter((ward) => normalizeDivisionName(ward.parent_name_local) === normalizeDivisionName(form.province))
    .map((ward) => ward.name_local)
    .sort((a, b) => a.localeCompare(b, 'vi')), [form.province, wards])

  const updateField = (field) => (value) => {
    onFieldChange(field)({ target: { type: 'text', value } })
  }

  return (
    <>
      <div className={className}>
        <label className="field grid gap-2 text-sm font-medium">
          <span>Người nhận</span>
          <input type="text" value={form.receiver_name} onChange={onFieldChange('receiver_name')} required minLength={2} maxLength={120} autoComplete="name" className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
        </label>
        <label className="field grid gap-2 text-sm font-medium">
          <span>Số điện thoại</span>
          <input type="tel" value={form.receiver_phone} onChange={onFieldChange('receiver_phone')} required maxLength={20} pattern="[0-9+() .-]{8,20}" autoComplete="tel" className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
        </label>
        <SearchableField label="Tỉnh / Thành phố" value={form.province} options={PROVINCES} onChange={(province) => {
          updateField('province')(province)
          if (province !== form.province) updateField('ward')('')
        }} />
        <SearchableField label="Phường / Xã" value={form.ward} options={wardOptions} onChange={updateField('ward')} disabled={!form.province} onFocus={loadWards} allowCustom={wardsLoadFailed} />
        <label className="field grid gap-2 text-sm font-medium">
          <span>Số nhà, đường</span>
          <input type="text" value={form.street} onChange={onFieldChange('street')} required maxLength={255} autoComplete="street-address" className="h-11 rounded-xl border px-3 font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
        </label>
        {wardsLoading && <p className="text-xs text-muted-foreground sm:col-span-2">Đang tải danh sách phường/xã…</p>}
        {wardsLoadFailed && <p className="text-xs text-muted-foreground sm:col-span-2">Danh sách phường/xã chưa tải được; bạn có thể nhập tên phường/xã.</p>}
      </div>
      <label className="checkbox-row flex items-center gap-3 text-sm">
        <input type="checkbox" checked={form.is_default} onChange={onFieldChange('is_default')} />
        <span>Đặt làm địa chỉ mặc định</span>
      </label>
    </>
  )
}
