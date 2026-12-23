import { useEffect, useId, useState } from 'react'
import { Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { catalogService } from '../../services/repositories.js'

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })

export default function SearchSuggestions() {
  const navigate = useNavigate()
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [result, setResult] = useState(null)
  const term = query.trim()
  const current = result?.term === term ? result : null
  const items = current?.items || []
  const expanded = open && term.length >= 2

  useEffect(() => {
    if (term.length < 2) return
    let active = true
    const timer = setTimeout(() => {
      catalogService.getSuggestions(term).then(
        (items) => { if (active) setResult({ term, items }) },
        () => { if (active) setResult({ term, items: [], error: true }) },
      )
    }, 300)
    return () => { active = false; clearTimeout(timer) }
  }, [term])

  function visit(item) {
    setOpen(false); setQuery(''); setActiveIndex(-1)
    navigate('/products/' + encodeURIComponent(item.slug))
  }
  function submit(event) {
    event.preventDefault()
    if (expanded && items[activeIndex]) return visit(items[activeIndex])
    setOpen(false); setActiveIndex(-1)
    navigate('/products' + (term ? '?q=' + encodeURIComponent(term) : ''))
  }
  function keyDown(event) {
    if (event.key === 'Escape') { setOpen(false); setActiveIndex(-1) }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      if (!items.length) return
      setActiveIndex((index) => event.key === 'ArrowDown'
        ? (index + 1) % items.length
        : (index <= 0 ? items.length - 1 : index - 1))
    }
  }
  return <form onSubmit={submit} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActiveIndex(-1) }
  }} className="relative order-last flex w-full items-center rounded-full border bg-muted/60 px-4 md:order-none md:ml-auto md:max-w-sm md:flex-1">
    <Search className="size-4 text-muted-foreground" />
    <input role="combobox" aria-label="Tìm xe, thương hiệu" aria-autocomplete="list" aria-expanded={expanded}
      aria-controls={id} aria-activedescendant={expanded && activeIndex >= 0 ? id + '-' + activeIndex : undefined}
      value={query} onFocus={() => setOpen(true)} onKeyDown={keyDown}
      onChange={(event) => { setQuery(event.target.value); setOpen(true); setActiveIndex(-1) }}
      placeholder="Tìm xe, thương hiệu..." className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none" />
    <button aria-label="Tìm kiếm"><Search className="size-4 text-muted-foreground" /></button>
    {expanded && <div className="absolute left-0 right-0 top-full z-50 mt-2 rounded-xl border bg-white p-2 shadow-lg">
      <div id={id} role="listbox" aria-label="Gợi ý sản phẩm">
        {items.map((item, index) => <button type="button" role="option" aria-selected={index === activeIndex}
          id={id + '-' + index} key={item.id} tabIndex={-1} onMouseDown={(event) => event.preventDefault()}
          onClick={() => visit(item)} className={'flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm ' + (index === activeIndex ? 'bg-secondary' : 'hover:bg-muted')}>
          {item.image && <img src={item.image} alt="" className="size-12 rounded object-cover" />}
          <span className="min-w-0"><span className="block truncate font-semibold">{item.name}</span>
            <span className="text-xs text-muted-foreground">{item.brand} · {money.format(item.base_price)}</span></span>
        </button>)}
      </div>
      {!current && <p className="p-3 text-sm text-muted-foreground">Đang tìm gợi ý…</p>}
      {current?.error && <p className="p-3 text-sm text-muted-foreground">Không tải được gợi ý. Nhấn Enter để tìm kiếm.</p>}
      {current && !current.error && !items.length && <p className="p-3 text-sm text-muted-foreground">Không có gợi ý phù hợp.</p>}
    </div>}
  </form>
}
