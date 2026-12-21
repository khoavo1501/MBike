import { Link } from 'react-router-dom'
import { ArrowUpRight, Heart, Star } from 'lucide-react'
import { useState } from 'react'
import { mockRepository } from '../../services/mock/repository.js'

const money=(value)=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(value)
export default function ProductCard({product}) {
  const [saved,setSaved]=useState(mockRepository.getWishlist().includes(product.id))
  const toggle=()=>{const items=mockRepository.getWishlist();const next=saved?items.filter((id)=>id!==product.id):[...items,product.id];mockRepository.setWishlist(next);setSaved(!saved)}
  return <article className="group overflow-hidden rounded-2xl border bg-card transition hover:-translate-y-1 hover:shadow-xl hover:shadow-emerald-950/5">
    <div className="relative aspect-[4/3] overflow-hidden bg-muted"><Link to={`/products/${product.slug}`}><img src={product.image} alt={product.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" onError={(e)=>{e.currentTarget.src='https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=900&q=80'}}/></Link>
      <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-primary">{product.type}</span>
      <button aria-label={saved?'Bỏ yêu thích':'Thêm yêu thích'} onClick={toggle} className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/90 text-foreground hover:text-rose-600"><Heart className={`size-4 ${saved?'fill-rose-500 text-rose-500':''}`}/></button>
    </div>
    <div className="space-y-3 p-4"><div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-muted-foreground"><span>{product.brand}</span><span className="inline-flex items-center gap-1 normal-case tracking-normal"><Star className="size-3.5 fill-amber-400 text-amber-400"/>{product.rating} ({product.reviews})</span></div>
      <Link to={`/products/${product.slug}`} className="block min-h-12 text-base font-semibold leading-6 hover:text-primary">{product.name}</Link>
      <div className="flex items-center justify-between"><span className="font-bold text-primary">{money(product.price)}</span><Link to={`/products/${product.slug}`} aria-label={`Xem ${product.name}`} className="grid size-9 place-items-center rounded-full bg-secondary text-primary transition hover:bg-primary hover:text-white"><ArrowUpRight className="size-4"/></Link></div>
    </div>
  </article>
}
