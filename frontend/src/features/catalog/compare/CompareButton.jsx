import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeftRight } from 'lucide-react'
import { useCompareStore } from './compareStore.js'
import { COMPARE_LIMIT } from './compareUtils.js'

export default function CompareButton({ product, showGuidance = false }) {
  const items = useCompareStore((state) => state.items)
  const addProduct = useCompareStore((state) => state.addProduct)
  const removeProduct = useCompareStore((state) => state.removeProduct)
  const [message, setMessage] = useState('')
  const selected = items.find((item) => item.id === String(product.id) || item.slug === product.slug)

  function toggle() {
    if (selected) {
      removeProduct(selected.id)
      setMessage('')
      return
    }
    const result = addProduct(product)
    setMessage(result === 'full' ? `Chỉ có thể so sánh tối đa ${COMPARE_LIMIT} sản phẩm.` : result === 'invalid' ? 'Không thể chọn sản phẩm này.' : '')
  }

  return <div>
    <button type="button" onClick={toggle} aria-pressed={Boolean(selected)}
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${selected ? 'border-primary bg-primary text-white' : 'text-primary hover:bg-secondary'}`}>
      <ArrowLeftRight className="size-4" /> {selected ? 'Đã chọn so sánh' : 'So sánh'}
    </button>
    {showGuidance && selected && <div role="status" className="mt-2 rounded-lg bg-secondary p-3 text-sm text-secondary-foreground">
      <p>Đã chọn {items.length}/{COMPARE_LIMIT} sản phẩm.</p>
      {items.length < 2 ? <p className="mt-1">Mở một sản phẩm khác và nhấn So sánh để tiếp tục.</p>
        : <Link to="/compare" className="mt-1 inline-block font-semibold text-primary underline">Xem bảng so sánh</Link>}
    </div>}
    {message && <p role="status" className="mt-1 text-xs text-destructive">{message}</p>}
  </div>
}
