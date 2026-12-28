export default function ProductPagination({ page, lastPage, onPage }) {
  if (lastPage <= 1) return null
  const pages = [...new Set([1, page - 1, page, page + 1, lastPage])]
    .filter((number) => number >= 1 && number <= lastPage)
    .sort((a, b) => a - b)
  return <nav aria-label="Phân trang sản phẩm" className="mt-8 flex flex-wrap items-center justify-center gap-2">
    <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Trước</button>
    {pages.map((number, index) => <span key={number} className="inline-flex items-center gap-2">
      {index > 0 && number - pages[index - 1] > 1 && <span>…</span>}
      <button aria-current={number === page ? 'page' : undefined} onClick={() => onPage(number)}
        className={'rounded-lg border px-3 py-2 ' + (number === page ? 'bg-primary text-white' : 'bg-white')}>{number}</button>
    </span>)}
    <button disabled={page >= lastPage} onClick={() => onPage(page + 1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Sau</button>
  </nav>
}
