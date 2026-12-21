import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, PackageCheck, UserRound, Heart, MapPin, ShieldCheck } from 'lucide-react'
import { useAuthStore } from '../store/authStore.js'
import { mockRepository } from '../services/mock/repository.js'
import { products } from '../data/products.js'
import ProductCard from '../components/storefront/ProductCard.jsx'

const money=(n)=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(n)

export default function AccountPage(){
  const user=useAuthStore((s)=>s.user)
  const location=useLocation()
  const orders=mockRepository.getOrders()
  const wishlist=mockRepository.getWishlist()
  const title=location.pathname.split('/').filter(Boolean).at(-1)
  const isWishlist=title==='wishlist'
  const isOrders=title==='orders'
  const isAddresses=title==='addresses'
  const menu=[[UserRound,'Tổng quan','/account'],[PackageCheck,'Đơn hàng','/account/orders'],[MapPin,'Địa chỉ','/account/addresses'],[Heart,'Yêu thích','/account/wishlist'],[ShieldCheck,'Bảo mật','/account/security']]

  return <main className="mx-auto max-w-7xl px-4 py-10 lg:px-8">
    <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="size-4"/>Quay lại trang chủ</Link>
    <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">My MBike</p>
    <h1 className="mt-2 text-3xl font-semibold">Xin chào, {user?.full_name||'bạn'}!</h1>
    <div className="mt-8 grid gap-6 lg:grid-cols-[240px_1fr]">
      <nav className="h-fit rounded-2xl border bg-white p-3">{menu.map(([Icon,label,to])=><Link key={to} to={to} className={'flex items-center gap-3 rounded-xl px-3 py-3 text-sm '+(location.pathname===to?'bg-secondary font-semibold text-primary':'text-muted-foreground hover:bg-muted')}><Icon className="size-4"/>{label}</Link>)}</nav>
      <section className="min-w-0 rounded-2xl border bg-white p-6">
        <div className="flex items-center justify-between gap-4"><div><h2 className="text-xl font-semibold">{isWishlist?'Xe yêu thích':isOrders?'Lịch sử đơn hàng':isAddresses?'Sổ địa chỉ':'Tài khoản của tôi'}</h2><p className="mt-1 text-sm text-muted-foreground">{user?.email||'customer@example.com'}</p></div><span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">Customer</span></div>
        {isWishlist?wishlist.length?<div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{products.filter((product)=>wishlist.includes(product.id)).map((product)=><ProductCard key={product.id} product={product}/>)}</div>:<div className="mt-6 rounded-xl border border-dashed p-10 text-center"><Heart className="mx-auto size-9 text-muted-foreground"/><p className="mt-3 font-semibold">Chưa có xe yêu thích</p><p className="mt-1 text-sm text-muted-foreground">Lưu mẫu xe bạn quan tâm để xem lại tại đây.</p><Link to="/products" className="mt-3 inline-block text-sm font-medium text-primary underline">Khám phá sản phẩm</Link></div>
        :isAddresses?<div className="mt-6 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Chưa có địa chỉ giao hàng. Địa chỉ mới sẽ được lưu cùng mock profile.</div>
        :isOrders||orders.length?orders.length?<div className="mt-6 space-y-3">{orders.map((order)=><article key={order.id} className="rounded-xl border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{order.id}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleDateString('vi-VN')} · {order.items.length} sản phẩm</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">{order.status==='pending'?'Chờ xác nhận':order.status}</span></div><div className="mt-4 flex justify-between border-t pt-3 text-sm"><span className="text-muted-foreground">Tổng đơn</span><span className="font-semibold">{money(order.total)}</span></div></article>)}</div>:<div className="mt-6 rounded-xl border border-dashed p-10 text-center"><PackageCheck className="mx-auto size-9 text-muted-foreground"/><p className="mt-3 font-semibold">Bạn chưa có đơn hàng nào</p><Link to="/products" className="mt-2 inline-block text-sm text-primary underline">Bắt đầu mua sắm</Link></div>
        :<div className="mt-6 grid gap-4 sm:grid-cols-2"><Link to="/account/orders" className="rounded-xl border p-5 hover:border-primary"><PackageCheck className="size-5 text-primary"/><p className="mt-3 font-semibold">Đơn hàng của tôi</p><p className="mt-1 text-sm text-muted-foreground">{orders.length} đơn hàng</p></Link><Link to="/account/wishlist" className="rounded-xl border p-5 hover:border-primary"><Heart className="size-5 text-primary"/><p className="mt-3 font-semibold">Xe yêu thích</p><p className="mt-1 text-sm text-muted-foreground">{wishlist.length} sản phẩm đã lưu</p></Link></div>}
      </section>
    </div>
  </main>
}
