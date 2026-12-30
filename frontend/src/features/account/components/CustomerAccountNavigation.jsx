import { NavLink } from 'react-router-dom'
import { UserRound, PackageCheck, MapPin, Heart, ShieldCheck } from 'lucide-react'

const links = [
  [UserRound, 'Tổng quan', '/account'],
  [UserRound, 'Hồ sơ cá nhân', '/account/profile'],
  [PackageCheck, 'Đơn hàng', '/account/orders'],
  [MapPin, 'Địa chỉ', '/account/addresses'],
  [Heart, 'Yêu thích', '/account/wishlist'],
  [ShieldCheck, 'Bảo mật', '/account/security'],
]

export default function CustomerAccountNavigation() {
  return <nav aria-label="Tài khoản" className="grid h-fit grid-cols-2 gap-1 rounded-2xl border bg-white p-2 sm:grid-cols-3 lg:grid-cols-1 lg:p-3">
    {links.map(([Icon, label, to]) => <NavLink key={to} to={to} end={to === '/account'}
      className={({ isActive }) => `flex min-w-0 items-center gap-2 rounded-xl px-2 py-3 text-sm lg:gap-3 lg:px-3 ${isActive ? 'bg-secondary font-semibold text-primary' : 'text-muted-foreground hover:bg-muted'}`}>
      <Icon className="size-4 shrink-0" />{label}
    </NavLink>)}
  </nav>
}
