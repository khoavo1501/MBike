import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PortalShell from '../../promo/components/PortalShell.jsx'
import { catalogAdminRepository as api } from '../../../services/api/catalogAdminRepository.js'
import { errorMessage, flattenCategories } from '../catalogForms.js'
import ProductPagination from '../../../components/storefront/ProductPagination.jsx'

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })

export default function ManagerProductsPage() {
  const [filters, setFilters] = useState({ q: '', category: '', brand: '', status: '', sort: 'newest', page: 1 })
  const [options, setOptions] = useState({ categories: [], brands: [] })
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    Promise.all([api.list('categories'), api.list('brands')]).then(
      ([categories, brands]) => { if (active) setOptions({ categories, brands }) },
      (err) => { if (active) setError(errorMessage(err)) },
    )
    return () => { active = false }
  }, [])
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      api.products({ ...filters, per_page: 15 }).then(
        (page) => { if (active) setResult({ filters, revision, page }) },
        (err) => { if (active) { setError(errorMessage(err)); setResult({ filters, revision, failed: true }) } },
      )
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [filters, revision])
  const current = result?.filters === filters && result?.revision === revision ? result : null
  const change = (key, value) => { setError(''); setFilters((old) => ({ ...old, [key]: value, page: 1 })) }
  async function action(product, operation) {
    if (operation === 'delete' && !window.confirm('Xóa sản phẩm ' + product.name + '?')) return
    setBusy(true); setError(''); setNotice('')
    try {
      if (operation === 'delete') await api.deleteProduct(product.id)
      else await api.productStatus(product.id, {
        status: operation === 'status' ? (product.status === 'active' ? 'hidden' : 'active') : product.status,
        is_featured: operation === 'featured' ? !product.is_featured : Boolean(product.is_featured),
      })
      setNotice('Đã cập nhật sản phẩm.'); setRevision((n) => n + 1)
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }
  const selects = [
    ['category', 'Danh mục', flattenCategories(options.categories).map((x) => [x.id, '— '.repeat(x.depth) + x.name])],
    ['brand', 'Thương hiệu', options.brands.map((x) => [x.id, x.name])],
    ['status', 'Trạng thái', [['active', 'Hiển thị'], ['hidden', 'Đang ẩn']]],
    ['sort', 'Sắp xếp', [['newest', 'Mới nhất'], ['price_asc', 'Giá tăng'], ['price_desc', 'Giá giảm'], ['name_asc', 'Tên A–Z']]],
  ]
  return <PortalShell title="Quản lý sản phẩm" actions={<Link to="/manager/products/create" className="rounded-lg bg-primary px-4 py-2 text-white">Tạo sản phẩm</Link>}>
    <div className="mb-5 grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2 xl:grid-cols-5">
      <input value={filters.q} onChange={(e) => change('q', e.target.value)} placeholder="Tìm tên sản phẩm" aria-label="Tìm sản phẩm" className="rounded-lg border px-3 py-2" />
      {selects.map(([key, label, values]) => <select key={key} aria-label={label} value={filters[key]} onChange={(e) => change(key, e.target.value)} className="rounded-lg border bg-white px-3 py-2">
        {key !== 'sort' && <option value="">{label}</option>}
        {values.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>)}
    </div>
    {notice && <p role="status" className="mb-4 text-primary">{notice}</p>}
    {error && <p role="alert" className="mb-4 text-red-700">{error} <button className="underline" onClick={() => { setError(''); setRevision((n) => n + 1) }}>Tải lại</button></p>}
    <div className="overflow-x-auto rounded-2xl border bg-white">
      {!current ? <p className="p-6">Đang tải…</p> : current.failed ? <p className="p-6">Không thể tải danh sách.</p> :
        !current.page.items.length ? <p className="p-6">Chưa có sản phẩm phù hợp.</p> :
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-muted"><tr>{['Sản phẩm', 'Danh mục / hãng', 'Giá', 'Trạng thái', 'Thao tác'].map((label) => <th key={label} className="p-4">{label}</th>)}</tr></thead>
            <tbody>{current.page.items.map((product) => <tr key={product.id} className="border-t">
              <td className="p-4"><div className="flex items-center gap-3">
                {product.images?.[0]?.url && <img src={product.images[0].url} alt="" className="size-14 rounded-lg object-cover" />}
                <div><Link className="font-semibold text-primary" to={'/manager/products/' + product.id}>{product.name}</Link>
                  <p className="text-xs text-muted-foreground">{product.variants?.[0]?.sku || product.slug}</p></div>
              </div></td>
              <td className="p-4">{product.category?.name} / {product.brand?.name}</td>
              <td className="p-4">{money.format(product.base_price)}</td>
              <td className="p-4">{product.status === 'active' ? 'Hiển thị' : 'Đang ẩn'}{product.is_featured && ' · Nổi bật'}</td>
              <td className="p-4"><div className="flex flex-wrap gap-2">
                <Link className="rounded border px-2 py-1" to={'/manager/products/' + product.id}>Sửa</Link>
                <button disabled={busy} onClick={() => action(product, 'status')} className="rounded border px-2 py-1">{product.status === 'active' ? 'Ẩn' : 'Hiện'}</button>
                <button disabled={busy} onClick={() => action(product, 'featured')} className="rounded border px-2 py-1">{product.is_featured ? 'Bỏ nổi bật' : 'Nổi bật'}</button>
                <button disabled={busy} onClick={() => action(product, 'delete')} className="rounded border px-2 py-1 text-red-700">Xóa</button>
              </div></td>
            </tr>)}</tbody>
          </table>}
    </div>
    {current?.page && <ProductPagination page={current.page.meta.current_page} lastPage={current.page.meta.last_page}
      onPage={(page) => setFilters((old) => ({ ...old, page }))} />}
  </PortalShell>
}
