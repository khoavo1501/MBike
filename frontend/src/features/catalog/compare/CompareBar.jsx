import { Link, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { useCompareStore } from './compareStore.js'
import { COMPARE_LIMIT } from './compareUtils.js'

export default function CompareBar() {
  const { pathname } = useLocation()
  const items = useCompareStore((state) => state.items)
  const removeProduct = useCompareStore((state) => state.removeProduct)
  const clear = useCompareStore((state) => state.clear)
  if (!items.length || pathname === '/compare' || pathname === '/checkout') return null

  return <aside aria-label="Sản phẩm đã chọn so sánh" className="fixed bottom-20 left-1/2 z-30 w-[min(92%,48rem)] -translate-x-1/2 rounded-2xl border bg-card p-3 shadow-xl lg:bottom-4 lg:w-[min(calc(100%_-_10rem),48rem)]">
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">So sánh sản phẩm ({items.length}/{COMPARE_LIMIT})</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {items.map((item) => <span key={item.id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-secondary px-2 py-1 text-xs">
            <span className="truncate">{item.name}</span>
            <button type="button" onClick={() => removeProduct(item.id)} aria-label={`Bỏ ${item.name}`}><X className="size-3" /></button>
          </span>)}
        </div>
      </div>
      <button type="button" onClick={clear} className="text-sm text-muted-foreground underline">Xóa hết</button>
      {items.length >= 2 ? <Link to="/compare" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">Xem so sánh</Link>
        : <span className="text-sm text-muted-foreground">Chọn thêm 1 sản phẩm</span>}
    </div>
  </aside>
}
