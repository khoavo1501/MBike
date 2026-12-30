import { useEffect, useRef, useState } from 'react'
import { catalogAdminRepository as api } from '../../../services/api/catalogAdminRepository.js'
import { errorMessage } from '../catalogForms.js'

const types = ['image/jpeg', 'image/png', 'image/webp']
export const imageAccept = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'

export function validProductImage(file) {
  return file.size <= 2 * 1024 * 1024 && (file.type
    ? types.includes(file.type)
    : /\.(jpe?g|png|webp)$/i.test(file.name))
}

export function useProductImageQueue({ startOrder = 0, hasPrimary = false } = {}) {
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const current = useRef([])
  const nextOrder = useRef(startOrder)

  function update(next) {
    current.current = next
    setItems(next)
  }
  useEffect(() => () => {
    current.current.forEach((item) => URL.revokeObjectURL(item.preview))
  }, [])

  function add(files) {
    const selected = Array.from(files)
    const invalid = selected.filter((file) => !validProductImage(file))
    setError(invalid.length ? 'Ảnh không hợp lệ (JPG, PNG, WebP, tối đa 2 MB): ' + invalid.map((file) => file.name).join(', ') : '')
    const next = [...current.current]
    for (const file of selected.filter(validProductImage)) {
      const order = nextOrder.current++
      next.push({ key: order, file, preview: URL.createObjectURL(file),
        primary: !hasPrimary && next.length === 0, order, error: '' })
    }
    update(next)
  }
  function remove(key) {
    const item = current.current.find((entry) => entry.key === key)
    if (item) URL.revokeObjectURL(item.preview)
    const next = current.current.filter((entry) => entry.key !== key)
    if (item?.primary && next.length) next[0] = { ...next[0], primary: true }
    update(next)
  }
  function primary(key) {
    update(current.current.map((item) => ({ ...item, primary: item.key === key })))
  }
  async function upload(productId) {
    setUploading(true)
    let failed = 0
    for (const item of [...current.current]) {
      try {
        await api.uploadImage(productId, item.file, { is_primary: item.primary, sort_order: item.order })
        URL.revokeObjectURL(item.preview)
        update(current.current.filter((entry) => entry.key !== item.key))
      } catch (err) {
        failed++
        update(current.current.map((entry) => entry.key === item.key ? { ...entry, error: errorMessage(err) } : entry))
      }
    }
    setUploading(false)
    return failed
  }
  return { items, error, uploading, add, remove, primary, upload }
}

export function ProductImagesUploader({ product, refresh }) {
  const images = product.images || []
  const queue = useProductImageQueue({
    startOrder: Math.max(-1, ...images.map((image) => Number(image.sort_order) || 0)) + 1,
    hasPrimary: images.some((image) => image.is_primary),
  })
  const [notice, setNotice] = useState('')
  async function upload() {
    setNotice('')
    const failed = await queue.upload(product.id)
    setNotice(failed ? 'Một số ảnh chưa tải được. Bạn có thể thử lại.' : 'Đã tải ảnh lên.')
    try { await refresh() } catch { setNotice('Chưa tải lại được danh sách ảnh. Hãy tải lại trang.') }
  }
  return <section className="mt-5 space-y-3 rounded-2xl border bg-white p-4 sm:p-5">
    <h2 className="font-semibold">Tải ảnh sản phẩm</h2>
    <ProductImagePicker queue={queue} />
    <button type="button" disabled={!queue.items.length || queue.uploading} onClick={() => void upload()}
      className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
      {queue.uploading ? 'Đang tải…' : 'Tải ảnh lên'}
    </button>
    {notice && <p role="status" className="text-sm">{notice}</p>}
  </section>
}

export function ImageReplacementPicker({ onChange }) {
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const url = useRef('')
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current) }, [])
  function select(file) {
    if (url.current) URL.revokeObjectURL(url.current)
    const valid = file && validProductImage(file)
    url.current = valid ? URL.createObjectURL(file) : ''
    setPreview(url.current)
    setError(file && !valid ? 'Chọn JPG, PNG hoặc WebP tối đa 2 MB.' : '')
    onChange(valid ? file : null)
  }
  return <div className="space-y-2">
    <label className="block text-sm font-medium">Hoặc chọn ảnh thay thế
      <input type="file" accept={imageAccept} className="mt-1 block w-full text-sm" onChange={(event) => select(event.target.files?.[0])} />
    </label>
    {preview && <img src={preview} alt="Xem trước" className="h-24 w-32 object-contain" />}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>
}

export function ProductImagePicker({ queue, disabled = false }) {
  return <div className="space-y-3">
    <label className="block text-sm font-semibold">Chọn nhiều ảnh từ máy tính
      <input type="file" multiple accept={imageAccept} disabled={disabled || queue.uploading}
        onChange={(event) => { queue.add(event.target.files); event.target.value = '' }}
        className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-secondary file:px-3 file:py-2" />
    </label>
    <p className="text-xs text-muted-foreground">JPG, PNG, WebP · Tối đa 2 MB mỗi ảnh.</p>
    {queue.error && <p role="alert" className="break-words text-sm text-destructive">{queue.error}</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {queue.items.map((item) => <div key={item.key} className="min-w-0 rounded-xl border bg-white p-3">
        <img src={item.preview} alt="" className="aspect-[4/3] w-full rounded-lg object-contain" />
        <p className="mt-2 break-all text-sm">{item.file.name}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex items-center gap-2"><input type="radio" name="primary-upload-image" checked={item.primary}
            disabled={disabled || queue.uploading} onChange={() => queue.primary(item.key)} /> Ảnh chính</label>
          <button type="button" disabled={disabled || queue.uploading} onClick={() => queue.remove(item.key)} className="text-destructive">Bỏ</button>
        </div>
        {item.error && <p role="alert" className="mt-2 text-xs text-destructive">{item.error}</p>}
      </div>)}
    </div>
  </div>
}
