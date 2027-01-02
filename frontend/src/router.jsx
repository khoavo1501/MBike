import { createBrowserRouter } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import RouteGuard from './components/RouteGuard.jsx'
import StorefrontLayout from './layouts/StorefrontLayout.jsx'
const HomePage = lazy(() => import('./pages/HomePage.jsx'))
const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'))
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage.jsx'))
const CartPage = lazy(() => import('./pages/CartPage.jsx'))
const CheckoutPage = lazy(() => import('./pages/CheckoutPage.jsx'))
const OrderSuccessPage = lazy(() => import('./pages/OrderSuccessPage.jsx'))
const AccountPage = lazy(() => import('./pages/AccountPage.jsx'))
const PortalPage = lazy(() => import('./pages/PortalPage.jsx'))
const PosPage = lazy(() => import('./pages/PosPage.jsx'))
const ForbiddenPage = lazy(() => import('./pages/ForbiddenPage.jsx'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'))
const VerifyOtpPage = lazy(() => import('./features/auth/pages/VerifyOtpPage.jsx'))
const ResetPasswordPage = lazy(() => import('./features/auth/pages/ResetPasswordPage.jsx'))
const PublicContentPage = lazy(() => import('./features/promo/pages/PublicContentPage.jsx'))
const ContactPage = lazy(() => import('./features/promo/pages/ContactPage.jsx'))
const ManagerBannersPage = lazy(() => import('./features/promo/pages/ManagerBannersPage.jsx'))
const ManagerContentPage = lazy(() => import('./features/promo/pages/ManagerContentPage.jsx'))
const ManagerCouponsPage = lazy(() => import('./features/promo/pages/ManagerCouponsPage.jsx'))
const NotificationsPage = lazy(() => import('./features/notify/pages/NotificationsPage.jsx'))
const ReviewModerationPage = lazy(() => import('./features/review/pages/ReviewModerationPage.jsx'))
const CustomerComplaintsPage = lazy(() => import('./features/complaint/pages/CustomerComplaintsPage.jsx'))
const InternalComplaintsPage = lazy(() => import('./features/complaint/pages/InternalComplaintsPage.jsx'))
const ManagerProductsPage = lazy(() => import('./features/catalog/pages/ManagerProductsPage.jsx'))
const ManagerProductFormPage = lazy(() => import('./features/catalog/pages/ManagerProductFormPage.jsx'))
const ManagerTaxonomyPage = lazy(() => import('./features/catalog/pages/ManagerTaxonomyPage.jsx'))
const CustomerLoginPage = lazy(() => import('./features/account/pages/CustomerLoginPage.jsx'))
const InternalLoginPage = lazy(() => import('./features/account/pages/InternalLoginPage.jsx'))
const RegisterPage = lazy(() => import('./features/account/pages/RegisterPage.jsx'))
const ForgotPasswordPage = lazy(() => import('./features/account/pages/ForgotPasswordPage.jsx'))
const VerifyEmailPage = lazy(() => import('./features/account/pages/VerifyEmailPage.jsx'))
const SocialCallbackPage = lazy(() => import('./features/account/pages/SocialCallbackPage.jsx'))
const InternalChangePasswordPage = lazy(() => import('./features/account/pages/InternalChangePasswordPage.jsx'))
const InternalProfilePage = lazy(() => import('./features/account/pages/InternalProfilePage.jsx'))
const ProfilePage = lazy(() => import('./features/account/pages/ProfilePage.jsx'))
const StaffAccountsPage = lazy(() => import('./features/account/pages/StaffAccountsPage.jsx'))
const CustomersPage = lazy(() => import('./features/account/pages/CustomersPage.jsx'))
const AuditLogsPage = lazy(() => import('./features/account/pages/AuditLogsPage.jsx'))
const ChatTestPage = lazy(() => import('./features/chatbot/pages/ChatTestPage.jsx'))
const StaffOrderDetailPage = lazy(() => import('./features/operations/pages/StaffOrderDetailPage.jsx'))
const ManagerReviewQueuePage = lazy(() => import('./features/operations/pages/ManagerReviewQueuePage.jsx'))

function page(Component, props = {}) {
  return <Suspense fallback={<main role="status" className="mx-auto min-h-48 max-w-7xl px-4 py-12 text-sm text-muted-foreground">Đang tải trang…</main>}><Component {...props} /></Suspense>
}

const admin = [
  'dashboard',
  'accounts',
  'accounts/staff',
  'accounts/customers',
  'reports',
  'reports/:id',
  'audit-logs',
  'statistics',
  'exports',
  'profile',
]
const manager = [
  'dashboard',
  'orders',
  'payments',
  'inventory',
  'inventory/adjustments',
  'staff',
  'staff/:id',
  'reviews',
  'complaints',
  'chat/knowledge',
  'chat/unanswered',
  'chat/logs',
  'statistics',
  'exports',
  'notifications',
  'profile',
]
const staff = [
  'dashboard',
  'orders',
  'inventory',
  'inventory/receipts',
  'inventory/issues',
  'inventory/adjustments',
  'reviews',
  'complaints',
  'complaints/:id',
  'chat',
  'chat/:id',
  'notifications',
  'profile',
]
const portalRoutes = (prefix, items) =>
  items.map((path) => ({ path: prefix + '/' + path, element: page(PortalPage) }))
const storefrontChildren = [
  { path: '/', element: page(HomePage) },
  { path: '/products', element: page(ProductsPage) },
  { path: '/products/:slug', element: page(ProductDetailPage) },
  { path: '/categories/:slug', element: page(ProductsPage) },
  { path: '/brands/:slug', element: page(ProductsPage) },
  { path: '/search', element: page(ProductsPage) },
  { path: '/cart', element: page(CartPage) },
  { path: '/checkout', element: page(CheckoutPage) },
  { path: '/checkout/success', element: page(OrderSuccessPage) },
  { path: '/login', element: page(CustomerLoginPage) },
  { path: '/internal/login', element: page(InternalLoginPage) },
  { path: '/register', element: page(RegisterPage) },
  { path: '/verify-email', element: page(VerifyEmailPage) },
  { path: '/forgot-password', element: page(ForgotPasswordPage) },
  { path: '/verify-otp', element: page(VerifyOtpPage) },
  { path: '/reset-password', element: page(ResetPasswordPage) },
  { path: '/auth/social/callback', element: page(SocialCallbackPage) },
  { path: '/403', element: page(ForbiddenPage) },
  { path: '/about', element: page(PublicContentPage, { fixedSlug: 'about' }) },
  { path: '/contact', element: page(ContactPage) },
  { path: '/faq', element: page(PublicContentPage, { fixedSlug: 'faq' }) },
  { path: '/policies/:slug', element: page(PublicContentPage) },
  { path: '/chat-test', element: page(ChatTestPage) },
]
const customerPaths = [
  '/account',
  '/account/orders',
  '/account/orders/:id',
  '/account/wishlist',
  '/wishlist',
  '/account/reviews',
]
const customerProfilePaths = ['/account/profile', '/account/addresses', '/account/security']
export const router = createBrowserRouter([
  { element: <StorefrontLayout />, children: storefrontChildren },
  {
    element: <RouteGuard roles={['customer']} />,
    children: [
      ...customerPaths.map((path) => ({ path, element: page(AccountPage) })),
      ...customerProfilePaths.map((path) => ({ path, element: page(ProfilePage) })),
      { path: '/account/notifications', element: page(NotificationsPage) },
      { path: '/account/complaints', element: page(CustomerComplaintsPage) },
      { path: '/account/complaints/:id', element: page(CustomerComplaintsPage) },
    ],
  },
  {
    element: <RouteGuard roles={['staff', 'manager', 'admin']} />,
    children: [{ path: '/internal/change-password', element: page(InternalChangePasswordPage) }],
  },
  {
    element: <RouteGuard roles={['admin']} />,
    children: [
      { path: '/admin/accounts', element: page(StaffAccountsPage) },
      { path: '/admin/accounts/staff', element: page(StaffAccountsPage) },
      { path: '/admin/accounts/customers', element: page(CustomersPage) },
      { path: '/admin/audit-logs', element: page(AuditLogsPage) },
      { path: '/admin/profile', element: page(InternalProfilePage) },
      ...portalRoutes('/admin', admin),
    ],
  },
  {
    element: <RouteGuard roles={['manager']} />,
    children: [
      { path: '/manager/special-approvals', element: page(ManagerReviewQueuePage, { kind: 'special' }) },
      { path: '/manager/refunds', element: page(ManagerReviewQueuePage, { kind: 'refund' }) },
      { path: '/manager/orders/:id', element: page(StaffOrderDetailPage, { role: 'manager' }) },
      { path: '/manager/coupons', element: page(ManagerCouponsPage) },
      { path: '/manager/banners', element: page(ManagerBannersPage) },
      { path: '/manager/content', element: page(ManagerContentPage) },
      { path: '/manager/notifications', element: page(NotificationsPage, { internal: true }) },
      { path: '/manager/reviews', element: page(ReviewModerationPage) },
      { path: '/manager/complaints', element: page(InternalComplaintsPage) },
      { path: '/manager/complaints/:id', element: page(InternalComplaintsPage) },
      { path: '/manager/products', element: page(ManagerProductsPage) },
      { path: '/manager/products/create', element: page(ManagerProductFormPage) },
      { path: '/manager/products/:id', element: page(ManagerProductFormPage) },
      { path: '/manager/categories', element: page(ManagerTaxonomyPage, { resource: 'categories' }) },
      { path: '/manager/brands', element: page(ManagerTaxonomyPage, { resource: 'brands' }) },
      { path: '/manager/staff', element: page(StaffAccountsPage) },
      { path: '/manager/profile', element: page(InternalProfilePage) },
      ...portalRoutes('/manager', manager),
    ],
  },
  {
    element: <RouteGuard roles={['staff', 'manager']} />,
    children: [
      { path: '/staff/orders/:id', element: page(StaffOrderDetailPage, { role: 'staff' }) },
      { path: '/staff/notifications', element: page(NotificationsPage, { internal: true }) },
      { path: '/staff/reviews', element: page(ReviewModerationPage) },
      { path: '/staff/complaints', element: page(InternalComplaintsPage) },
      { path: '/staff/complaints/:id', element: page(InternalComplaintsPage) },
      ...portalRoutes('/staff', staff),
      { path: '/staff/profile', element: page(InternalProfilePage) },
      { path: '/pos', element: page(PosPage) },
      { path: '/pos/history', element: page(PortalPage) },
      { path: '/pos/history/:id', element: page(PortalPage) },
      { path: '/pos/shifts', element: page(PortalPage) },
      { path: '/pos/receipt/:id', element: page(PortalPage) },
    ],
  },
  { path: '*', element: page(NotFoundPage) },
])
