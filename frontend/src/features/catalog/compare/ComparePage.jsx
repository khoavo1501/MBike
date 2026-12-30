import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { catalogService } from '../../../services/repositories.js'
import { useCompareStore } from './compareStore.js'
import { COMPARE_LIMIT, formatSpec } from './compareUtils.js'

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })

export default function ComparePage() {
  const items = useCompareStore((state) => state.items)
  const removeProduct = useCompareStore((state) => state.removeProduct)
  const clear = useCompareStore((state) => state.clear)
  const [attempt, setAttempt] = useState(0)

  return <main className="mx-auto min-h-96 max-w-7xl px-4 py-10 lg:px-8">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold">So sánh sản phẩm</h1>
        <p className="mt-2 text-sm text-muted-foreground">So sánh tối đa {COMPARE_LIMIT} xe theo giá và thông số kỹ thuật.</p>
      </div>
      <Link to="/products" className="rounded-lg border px-4 py-2 text-sm font-medium text-primary">Chọn sản phẩm</Link>
    </div>
    {items.length ? <>
      <div className="mt-6 flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Đã chọn {items.length}/{COMPARE_LIMIT} sản phẩm</p>
        <button type="button" onClick={clear} className="text-sm text-primary underline">Xóa tất cả</button>
      </div>
      {items.length < 2 && <p className="mt-3 text-sm text-muted-foreground">Chọn thêm sản phẩm để so sánh.</p>}
      <ComparisonTable key={JSON.stringify([items.map((item) => item.slug), attempt])} items={items}
        removeProduct={removeProduct} retry={() => setAttempt((n) => n + 1)} />
    </> : <p className="mt-10 rounded-2xl border p-6 text-muted-foreground">Chưa có sản phẩm nào được chọn.</p>}
  </main>
}

function ComparisonTable({ items, removeProduct, retry }) {
  const [results, setResults] = useState(null)
  useEffect(() => {
    let active = true
    Promise.all(items.map(async (item) => {
      try {
        const product = await catalogService.getProduct(item.slug)
        return { product }
      } catch (error) {
        return { error: error.response?.status === 404 ? 'Sản phẩm không còn khả dụng.' : 'Không thể tải sản phẩm.' }
      }
    })).then((data) => { if (active) setResults(data) })
    return () => { active = false }
  }, [items])

  const specKeys = [...new Set((results || []).flatMap((result) => Object.keys(result.product?.specs || {})))]
  const rows = [
    ['Giá', (product) => money.format(product.price)],
    ['Thương hiệu', (product) => product.brand || '—'],
    ['Loại xe', (product) => product.type || '—'],
    ['Danh mục', (product) => product.category?.name || '—'],
    ...specKeys.map((key) => [key.replaceAll('_', ' '), (product) => formatSpec(product.specs?.[key])]),
  ]

  return <div className="mt-4 rounded-2xl border">
    <p className="border-b px-4 py-2 text-xs text-muted-foreground sm:hidden">Vuốt ngang để xem các sản phẩm còn lại.</p>
    <div role="region" aria-label="Bảng so sánh sản phẩm" tabIndex={0} className="overflow-x-auto rounded-2xl">
    <table className="w-full border-collapse text-left text-sm">
      <thead><tr>
        <th scope="col" className="sticky left-0 z-10 min-w-24 border-b bg-muted p-3 sm:min-w-32 sm:p-4">Sản phẩm</th>
        {items.map((item, index) => <th scope="col" key={item.id} className="min-w-40 border-b border-l p-3 align-top font-normal sm:min-w-48 sm:p-4">
          <button type="button" onClick={() => removeProduct(item.id)} aria-label={`Bỏ ${item.name}`}
            className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"><X className="size-3" /> Bỏ</button>
          {results?.[index]?.product?.image && <img src={results[index].product.image} alt="" className="mb-3 aspect-[4/3] w-full max-w-56 rounded-lg bg-white object-contain" />}
          <Link to={`/products/${item.slug}`} className="font-semibold text-primary hover:underline">{item.name}</Link>
          {!results && <p role="status" className="mt-2 text-xs text-muted-foreground">Đang tải…</p>}
          {results?.[index]?.error && <div className="mt-2 text-xs text-destructive">
            <p>{results[index].error}</p>
            <button type="button" onClick={retry} className="mt-1 underline">Thử lại</button>
          </div>}
        </th>)}
      </tr></thead>
      <tbody>{rows.map(([label, getValue], rowIndex) => <tr key={rowIndex}>
        <th scope="row" className="sticky left-0 z-10 border-b bg-muted p-3 font-medium capitalize sm:p-4">{label}</th>
        {items.map((item, index) => <td key={item.id} className="border-b border-l p-4 align-top">
          {results?.[index]?.product ? getValue(results[index].product) : '—'}
        </td>)}
      </tr>)}</tbody>
    </table>
    </div>
    {results && !specKeys.length && <p className="p-4 text-sm text-muted-foreground">Chưa có thông số kỹ thuật để hiển thị.</p>}
  </div>
}
