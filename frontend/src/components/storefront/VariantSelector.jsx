export default function VariantSelector({ variants, selectedId, onSelect }) {
  if (!variants.length) return <p className="mt-5 text-sm text-muted-foreground">Chưa có biến thể để chọn.</p>
  return <div className="mt-7">
    <h2 className="text-sm font-semibold">Chọn kích thước và màu</h2>
    <div className="mt-3 flex flex-wrap gap-2">
      {variants.map((variant) => <button key={variant.id} onClick={() => onSelect(variant.id)}
        aria-pressed={variant.id === selectedId}
        className={'rounded-xl border px-4 py-2.5 text-sm font-medium ' + (variant.id === selectedId ? 'border-primary bg-secondary text-primary' : 'hover:border-primary')}>
        {[variant.size, variant.color].filter(Boolean).join(' · ') || variant.sku || 'Biến thể ' + variant.id}
      </button>)}
    </div>
  </div>
}
