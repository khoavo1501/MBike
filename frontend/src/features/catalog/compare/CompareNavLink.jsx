import { Link } from 'react-router-dom'
import { ArrowLeftRight } from 'lucide-react'
import { useCompareStore } from './compareStore.js'

export default function CompareNavLink() {
  const count = useCompareStore((state) => state.items.length)
  return <Link to="/compare" aria-label={`So sánh sản phẩm, đã chọn ${count}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary">
    <ArrowLeftRight className="size-5" /> <span>So sánh{count > 0 ? ` (${count})` : ''}</span>
  </Link>
}
