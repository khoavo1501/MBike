import { createBrowserRouter } from 'react-router-dom'
import RouteGuard from './components/RouteGuard.jsx'
import StorefrontLayout from './layouts/StorefrontLayout.jsx'
import HomePage from './pages/HomePage.jsx'
import ProductsPage from './pages/ProductsPage.jsx'
import ProductDetailPage from './pages/ProductDetailPage.jsx'
import CartPage from './pages/CartPage.jsx'
import CheckoutPage from './pages/CheckoutPage.jsx'
import AccountPage from './pages/AccountPage.jsx'
import PortalPage from './pages/PortalPage.jsx'
import PosPage from './pages/PosPage.jsx'
import ForbiddenPage from './pages/ForbiddenPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import VerifyOtpPage from './features/auth/pages/VerifyOtpPage.jsx'
import ResetPasswordPage from './features/auth/pages/ResetPasswordPage.jsx'
import PublicContentPage from './features/promo/pages/PublicContentPage.jsx'
import ContactPage from './features/promo/pages/ContactPage.jsx'
import ManagerBannersPage from './features/promo/pages/ManagerBannersPage.jsx'
import ManagerContentPage from './features/promo/pages/ManagerContentPage.jsx'
import ManagerCouponsPage from './features/promo/pages/ManagerCouponsPage.jsx'
import NotificationsPage from './features/notify/pages/NotificationsPage.jsx'
import ManagerProductsPage from './features/catalog/pages/ManagerProductsPage.jsx'
import ManagerProductFormPage from './features/catalog/pages/ManagerProductFormPage.jsx'
import ManagerTaxonomyPage from './features/catalog/pages/ManagerTaxonomyPage.jsx'
import CustomerLoginPage from './features/account/pages/CustomerLoginPage.jsx'
import InternalLoginPage from './features/account/pages/InternalLoginPage.jsx'
import RegisterPage from './features/account/pages/RegisterPage.jsx'
import ForgotPasswordPage from './features/account/pages/ForgotPasswordPage.jsx'
import VerifyEmailPage from './features/account/pages/VerifyEmailPage.jsx'
import SocialCallbackPage from './features/account/pages/SocialCallbackPage.jsx'
import InternalChangePasswordPage from './features/account/pages/InternalChangePasswordPage.jsx'
import ProfilePage from './features/account/pages/ProfilePage.jsx'
import StaffAccountsPage from './features/account/pages/StaffAccountsPage.jsx'
import CustomersPage from './features/account/pages/CustomersPage.jsx'
import AuditLogsPage from './features/account/pages/AuditLogsPage.jsx'
import ChatTestPage from './features/chatbot/pages/ChatTestPage.jsx'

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
  'orders/:id',
  'special-approvals',
  'refunds',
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
  'orders/:id',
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
  items.map((path) => ({ path: prefix + '/' + path, element: <PortalPage /> }))
const storefrontChildren = [
  { path: '/', element: <HomePage /> },
  { path: '/products', element: <ProductsPage /> },
  { path: '/products/:slug', element: <ProductDetailPage /> },
  { path: '/categories/:slug', element: <ProductsPage /> },
  { path: '/brands/:slug', element: <ProductsPage /> },
  { path: '/search', element: <ProductsPage /> },
  { path: '/cart', element: <CartPage /> },
  { path: '/checkout', element: <CheckoutPage /> },
  { path: '/checkout/success', element: <AccountPage /> },
  { path: '/login', element: <CustomerLoginPage /> },
  { path: '/internal/login', element: <InternalLoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/verify-otp', element: <VerifyOtpPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/auth/social/callback', element: <SocialCallbackPage /> },
  { path: '/403', element: <ForbiddenPage /> },
  { path: '/wishlist', element: <AccountPage /> },
  { path: '/about', element: <PublicContentPage fixedSlug="about" /> },
  { path: '/contact', element: <ContactPage /> },
  { path: '/faq', element: <PublicContentPage fixedSlug="faq" /> },
  { path: '/policies/:slug', element: <PublicContentPage /> },
  { path: '/chat-test', element: <ChatTestPage /> },
]
const customerPaths = [
  '/account',
  '/account/orders',
  '/account/orders/:id',
  '/account/wishlist',
  '/account/reviews',
  '/account/complaints',
  '/account/complaints/:id',
]
const customerProfilePaths = ['/account/profile', '/account/addresses', '/account/security']
export const router = createBrowserRouter([
  { element: <StorefrontLayout />, children: storefrontChildren },
  {
    element: <RouteGuard roles={['customer']} />,
    children: [
      ...customerPaths.map((path) => ({ path, element: <AccountPage /> })),
      ...customerProfilePaths.map((path) => ({ path, element: <ProfilePage /> })),
      { path: '/account/notifications', element: <NotificationsPage /> },
    ],
  },
  {
    element: <RouteGuard roles={['staff', 'manager', 'admin']} />,
    children: [{ path: '/internal/change-password', element: <InternalChangePasswordPage /> }],
  },
  {
    element: <RouteGuard roles={['admin']} />,
    children: [
      { path: '/admin/accounts', element: <StaffAccountsPage /> },
      { path: '/admin/accounts/staff', element: <StaffAccountsPage /> },
      { path: '/admin/accounts/customers', element: <CustomersPage /> },
      { path: '/admin/audit-logs', element: <AuditLogsPage /> },
      ...portalRoutes('/admin', admin),
    ],
  },
  {
    element: <RouteGuard roles={['manager']} />,
    children: [
      { path: '/manager/staff', element: <StaffAccountsPage /> },
      { path: '/manager/coupons', element: <ManagerCouponsPage /> },
      { path: '/manager/banners', element: <ManagerBannersPage /> },
      { path: '/manager/content', element: <ManagerContentPage /> },
      { path: '/manager/notifications', element: <NotificationsPage internal /> },
      { path: '/manager/products', element: <ManagerProductsPage /> },
      { path: '/manager/products/create', element: <ManagerProductFormPage /> },
      { path: '/manager/products/:id', element: <ManagerProductFormPage /> },
      { path: '/manager/categories', element: <ManagerTaxonomyPage resource="categories" /> },
      { path: '/manager/brands', element: <ManagerTaxonomyPage resource="brands" /> },
      ...portalRoutes('/manager', manager),
    ],
  },
  {
    element: <RouteGuard roles={['staff', 'manager']} />,
    children: [
      { path: '/staff/notifications', element: <NotificationsPage internal /> },
      ...portalRoutes('/staff', staff),
      { path: '/pos', element: <PosPage /> },
      { path: '/pos/history', element: <PortalPage /> },
      { path: '/pos/history/:id', element: <PortalPage /> },
      { path: '/pos/shifts', element: <PortalPage /> },
      { path: '/pos/receipt/:id', element: <PortalPage /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
