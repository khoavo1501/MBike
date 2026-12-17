import { createBrowserRouter } from 'react-router-dom'
import RouteGuard from './components/RouteGuard.jsx'
import StorefrontLayout from './layouts/StorefrontLayout.jsx'
import PortalLayout from './layouts/PortalLayout.jsx'
import HomePage from './pages/HomePage.jsx'
import ProductsPage from './pages/ProductsPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import ForbiddenPage from './pages/ForbiddenPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import PortalPlaceholderPage from './pages/PortalPlaceholderPage.jsx'

export const router = createBrowserRouter([
  {
    element: <StorefrontLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/products', element: <ProductsPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/403', element: <ForbiddenPage /> },
    ],
  },
  {
    path: '/admin',
    element: <RouteGuard roles={['admin']} />,
    children: [
      {
        element: <PortalLayout />,
        children: [
          {
            index: true,
            element: (
              <PortalPlaceholderPage
                title="Admin"
                description="Quản lý tài khoản, báo cáo vi phạm, audit log và thống kê."
              />
            ),
          },
          {
            path: '*',
            element: (
              <PortalPlaceholderPage
                title="Admin"
                description="Màn hình đang được dựng theo docs/phase-plan.md."
              />
            ),
          },
        ],
      },
    ],
  },
  {
    path: '/manager',
    element: <RouteGuard roles={['manager', 'admin']} />,
    children: [
      {
        element: <PortalLayout />,
        children: [
          {
            index: true,
            element: (
              <PortalPlaceholderPage
                title="Manager"
                description="Duyệt đơn đặc biệt, hoàn tiền, sản phẩm, kho, coupon và kho tri thức."
              />
            ),
          },
          {
            path: '*',
            element: (
              <PortalPlaceholderPage
                title="Manager"
                description="Màn hình đang được dựng theo docs/phase-plan.md."
              />
            ),
          },
        ],
      },
    ],
  },
  {
    path: '/staff',
    element: <RouteGuard roles={['staff', 'manager', 'admin']} />,
    children: [
      {
        element: <PortalLayout />,
        children: [
          {
            index: true,
            element: (
              <PortalPlaceholderPage
                title="Staff"
                description="Xử lý đơn, kho, khiếu nại, chat khách và bán tại quầy."
              />
            ),
          },
          {
            path: '*',
            element: (
              <PortalPlaceholderPage
                title="Staff"
                description="Màn hình đang được dựng theo docs/phase-plan.md."
              />
            ),
          },
        ],
      },
    ],
  },
  {
    path: '/pos',
    element: <RouteGuard roles={['staff', 'manager', 'admin']} />,
    children: [
      {
        element: <PortalLayout />,
        children: [
          {
            index: true,
            element: (
              <PortalPlaceholderPage
                title="POS - Bán tại quầy"
                description="Chọn sản phẩm, thanh toán, xuất bill, trừ kho (dựng ở P4)."
              />
            ),
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
