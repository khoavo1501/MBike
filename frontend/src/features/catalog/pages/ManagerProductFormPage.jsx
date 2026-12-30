import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import PortalShell from '../../promo/components/PortalShell.jsx'
import ProductRelationsEditor from '../components/ProductRelationsEditor.jsx'
import { ProductImagePicker, ProductImagesUploader, useProductImageQueue } from '../components/ProductImagePicker.jsx'
import { errorMessage, flattenCategories, productPayload } from '../catalogForms.js'
import { catalogAdminRepository as api } from '../../../services/api/catalogAdminRepository.js'

const empty = { name: '', slug: '', category_id: '', brand_id: '', bike_type: '', description: '',
  specs: '{}', base_price: '', status: 'hidden', is_featured: false, source_url: '' }

function toForm(product) {
  if (!product) return { ...empty }
  return { ...empty, ...Object.fromEntries(Object.keys(empty).map((key) => [key, product[key] ?? empty[key]])),
    specs: JSON.stringify(product.specs || {}, null, 2), base_price: String(product.base_price ?? '') }
}

export default function ManagerProductFormPage() {
  const { id } = useParams()
  return <ProductForm key={id || 'create'} id={id} />
}

function ProductForm({ id }) {
  const navigate = useNavigate()
  const [product, setProduct] = useState(null)
  const [form, setForm] = useState(empty)
  const [options, setOptions] = useState({ categories: [], brands: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [createdId, setCreatedId] = useState(null)
  const imageQueue = useProductImageQueue()
  useEffect(() => {
    let active = true
    Promise.all([api.list('categories'), api.list('brands'), id ? api.product(id) : Promise.resolve(null)]).then(
      ([categories, brands, item]) => {
        if (!active) return
        setOptions({ categories, brands }); setProduct(item); setForm(toForm(item)); setLoading(false)
      },
      (err) => { if (active) { setError(errorMessage(err)); setLoading(false) } },
    )
    return () => { active = false }
  }, [id, attempt])
  const field = (key, value) => setForm((old) => ({ ...old, [key]: value }))
  async function refreshProduct() {
    const item = await api.product(id)
    setProduct(item)
    setForm((old) => ({ ...old, base_price: String(item.base_price ?? '') }))
    return item
  }
  async function save(event) {
    event.preventDefault()
    setError(''); setNotice(''); setSaving(true)
    let saved = false
    try {
      const payload = productPayload(form)
      if (!id) {
        const item = createdId ? { id: createdId } : await api.createProduct({ ...payload, status: form.status })
        setCreatedId(item.id)
        const failed = await imageQueue.upload(item.id)
        if (failed) {
          setError('Sản phẩm đã được tạo. Một số ảnh chưa tải được, hãy thử lại bên dưới.')
          return
        }
        navigate('/manager/products/' + item.id, { replace: true })
        return
      }
      if (product.variants?.length) delete payload.base_price
      let item = await api.updateProduct(id, payload)
      saved = true
      if (item.status !== form.status) item = await api.productStatus(id, { status: form.status })
      setProduct(item); setForm(toForm(item)); setNotice('Đã lưu sản phẩm.')
    } catch (err) { setError((saved ? 'Thông tin đã lưu, trạng thái chưa được xác nhận. ' : '') + errorMessage(err)) }
    finally { setSaving(false) }
  }
  const labels = { name: 'Tên sản phẩm', slug: 'Slug', bike_type: 'Loại xe', base_price: 'Giá cơ bản (VND)', source_url: 'URL nguồn' }
  return <PortalShell title={id ? 'Chỉnh sửa sản phẩm' : 'Tạo sản phẩm'} actions={<Link to="/manager/products" className="rounded-lg border px-4 py-2">Danh sách</Link>}>
    {loading ? <p>Đang tải…</p> : <>
      {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-4 text-primary">{notice}</p>}
      {id && !product ? <button onClick={() => { setLoading(true); setError(''); setAttempt((n) => n + 1) }} className="text-primary underline">Thử lại</button> :
        <form onSubmit={save} className="rounded-2xl border bg-white p-5">
          <fieldset disabled={saving || Boolean(createdId)} className="grid gap-4 sm:grid-cols-2">
            {Object.keys(labels).map((key) => <label key={key} className="text-sm font-medium">{labels[key]}
              <input type={key === 'base_price' ? 'number' : key === 'source_url' ? 'url' : 'text'}
                min={key === 'base_price' ? 0 : undefined} required={['name', 'base_price'].includes(key)}
                readOnly={key === 'base_price' && Boolean(product?.variants?.length)}
                value={form[key]} onChange={(e) => field(key, e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" />
            </label>)}
            {[
              ['category_id', 'Danh mục', flattenCategories(options.categories).map((x) => [x.id, '— '.repeat(x.depth) + x.name])],
              ['brand_id', 'Thương hiệu', options.brands.map((x) => [x.id, x.name])],
            ].map(([key, label, values]) => <label key={key} className="text-sm font-medium">{label}
              <select required value={form[key]} onChange={(e) => field(key, e.target.value)} className="mt-1 w-full rounded-lg border bg-white px-3 py-2">
                <option value="">Chọn {label.toLowerCase()}</option>
                {values.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>)}
            <label className="text-sm font-medium">Trạng thái
              <select value={form.status} onChange={(e) => field('status', e.target.value)} className="mt-1 w-full rounded-lg border bg-white px-3 py-2">
                <option value="hidden">Đang ẩn</option><option value="active">Hiển thị</option>
              </select>
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_featured}
              onChange={(e) => field('is_featured', e.target.checked)} /> Sản phẩm nổi bật</label>
            {['description', 'specs'].map((key) => <label key={key} className="text-sm font-medium sm:col-span-2">
              {key === 'description' ? 'Mô tả' : 'Thông số kỹ thuật (JSON)'}
              <textarea rows={key === 'specs' ? 5 : 3} value={form[key]} onChange={(e) => field(key, e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 font-normal" />
            </label>)}
            {!id && !createdId && <div className="sm:col-span-2"><ProductImagePicker queue={imageQueue} /></div>}
            <button className="rounded-lg bg-primary px-4 py-2 text-white sm:col-span-2">{saving ? 'Đang lưu…' : 'Lưu sản phẩm'}</button>
          </fieldset>
        </form>}
      {!id && !createdId && <p className="mt-3 text-sm text-muted-foreground">Lưu sản phẩm để thêm biến thể.</p>}
      {!id && createdId && <div className="mt-4 space-y-3">
        <ProductImagePicker queue={imageQueue} disabled={saving} />
        <button type="button" disabled={saving} onClick={async () => {
          setSaving(true); setError('')
          const failed = await imageQueue.upload(createdId)
          setSaving(false)
          if (failed) setError('Một số ảnh chưa tải được. Vui lòng thử lại.')
          else navigate('/manager/products/' + createdId, { replace: true })
        }} className="rounded-lg bg-primary px-4 py-2 text-white">{saving ? 'Đang tải…' : 'Thử tải ảnh còn lại'}</button>
        <Link to={'/manager/products/' + createdId} className="ml-3 text-sm text-primary underline">Mở sản phẩm đã tạo</Link>
      </div>}
      {product && <ProductImagesUploader product={product} refresh={refreshProduct} />}
      {product && <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <ProductRelationsEditor product={product} kind="variants" refresh={refreshProduct} />
        <ProductRelationsEditor product={product} kind="images" refresh={refreshProduct} />
      </div>}
    </>}
  </PortalShell>
}
