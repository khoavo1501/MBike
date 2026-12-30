import { useState } from 'react'
import { catalogAdminRepository as api } from '../../../services/api/catalogAdminRepository.js'
import { errorMessage, variantPayload } from '../catalogForms.js'
import { ImageReplacementPicker } from './ProductImagePicker.jsx'

const emptyVariant = { sku: '', frame_size: '', color: '', price: '', sale_price: '', is_active: true }
const emptyImage = { url: '', variant_id: '', is_primary: false, sort_order: 0 }

export default function ProductRelationsEditor({ product, kind, refresh }) {
  const variant = kind === 'variants'
  const empty = variant ? emptyVariant : emptyImage
  const title = variant ? 'Biến thể' : 'Hình ảnh'
  const [form, setForm] = useState(empty)
  const [editing, setEditing] = useState(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null)
  const field = (key, value) => setForm((old) => ({ ...old, [key]: value }))
  function edit(item = null) {
    setFile(null)
    setEditing(item?.id ?? null)
    setForm(item ? { ...empty, ...Object.fromEntries(Object.keys(empty).map((key) => [key, item[key] ?? ''])) } : { ...empty })
    setError(''); setNotice(''); setOpen(true)
  }
  async function save(event) {
    event.preventDefault()
    setError(''); setBusy(true)
    let saved = false
    try {
      const payload = variant ? variantPayload(form) : {
        url: form.url.trim(), variant_id: form.variant_id ? Number(form.variant_id) : null,
        is_primary: Boolean(form.is_primary), sort_order: Number(form.sort_order),
      }
      if (variant) await api.saveVariant(product.id, editing, payload)
      else if (file) await api.uploadImage(product.id, file, {
        variant_id: payload.variant_id, is_primary: payload.is_primary, sort_order: payload.sort_order,
      }, editing)
      else await api.saveImage(product.id, editing, payload)
      saved = true
      setOpen(false); setNotice('Đã lưu.')
      await refresh()
    } catch (err) { setError(saved ? 'Đã lưu nhưng chưa tải lại được dữ liệu. ' + errorMessage(err) : errorMessage(err)) }
    finally { setBusy(false) }
  }
  async function remove(item) {
    if (!window.confirm('Xóa ' + (item.sku || 'ảnh này') + '?')) return
    setBusy(true); setError(''); setNotice('')
    let removed = false
    try {
      if (variant) await api.deleteVariant(product.id, item.id)
      else await api.deleteImage(product.id, item.id)
      removed = true; setNotice('Đã xóa.'); await refresh()
    } catch (err) { setError(removed ? 'Đã xóa nhưng chưa tải lại được dữ liệu. ' + errorMessage(err) : errorMessage(err)) }
    finally { setBusy(false) }
  }
  const labels = { sku: 'SKU', frame_size: 'Kích thước', color: 'Màu', price: 'Giá bán',
    sale_price: 'Giá khuyến mãi', url: 'URL ảnh', sort_order: 'Thứ tự' }
  return <section className="rounded-2xl border bg-white p-5">
    <div className="mb-4 flex items-center justify-between">
      <h2 className="text-lg font-semibold">{title}</h2>
      <button disabled={busy} onClick={() => edit()} className="rounded-lg bg-secondary px-3 py-2 text-primary">Thêm</button>
    </div>
    {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
    {notice && <p role="status" className="mb-3 text-primary">{notice}</p>}
    <div className="space-y-2">
      {(product[kind] || []).map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
        {variant ? <span>{item.sku} · {[item.frame_size, item.color].filter(Boolean).join(' / ')} · {Number(item.sale_price ?? item.price).toLocaleString('vi-VN')} ₫{item.is_active === false && ' · Đã tắt'}</span>
          : <span className="flex items-center gap-3"><img src={item.url} alt="" className="size-12 rounded object-cover" />{item.is_primary ? 'Ảnh chính' : 'Ảnh'} · {item.sort_order}</span>}
        <span className="flex gap-3">
          <button disabled={busy} onClick={() => edit(item)} className="text-primary">Sửa</button>
          <button disabled={busy} onClick={() => remove(item)} className="text-red-700">Xóa</button>
        </span>
      </div>)}
      {!product[kind]?.length && <p className="text-sm text-muted-foreground">Chưa có dữ liệu.</p>}
    </div>
    {open && <form onSubmit={save} className="mt-4 grid gap-3 rounded-xl bg-muted/40 p-4 sm:grid-cols-2">
      {(variant ? ['sku', 'frame_size', 'color', 'price', 'sale_price'] : ['url', 'sort_order']).map((key) =>
        <label key={key} className="text-sm font-medium">{labels[key]}
          <input required={['sku', 'price', 'sort_order'].includes(key) || (key === 'url' && !file)}
            disabled={key === 'url' && Boolean(file)}
            type={key === 'url' ? 'url' : ['price', 'sale_price', 'sort_order'].includes(key) ? 'number' : 'text'}
            min={['price', 'sale_price', 'sort_order'].includes(key) ? 0 : undefined}
            value={form[key]} onChange={(e) => field(key, e.target.value)}
            className="mt-1 w-full rounded-lg border bg-white px-3 py-2 font-normal" />
        </label>)}
      {variant ? <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_active}
        onChange={(e) => field('is_active', e.target.checked)} /> Đang hoạt động</label> : <>
        <ImageReplacementPicker onChange={setFile} />
        <label className="text-sm">Biến thể
          <select value={form.variant_id} onChange={(e) => field('variant_id', e.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2">
            <option value="">Ảnh chung</option>
            {(product.variants || []).map((item) => <option key={item.id} value={item.id}>{item.sku}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_primary}
          onChange={(e) => field('is_primary', e.target.checked)} /> Ảnh chính</label>
        {form.url && !file && <img src={form.url} alt="Xem trước" className="h-20 w-28 rounded object-contain" />}
      </>}
      <div className="flex gap-3 sm:col-span-2">
        <button disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-white">Lưu</button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border px-4 py-2">Hủy</button>
      </div>
    </form>}
  </section>
}
