# Tổng hợp chức năng đã triển khai — Phân hệ Hà (Dịch vụ phụ & Tài liệu)

Tài liệu này mô tả đầy đủ các chức năng, API, giao diện và tài liệu đã triển khai cho phân hệ của **Hà** (gồm các module `Promo`, `Notify`, `Review`, `Complaint`, `Stats` và `Docs`), đối chiếu theo [docs/phase-plan.md](../phase-plan.md).

---

## 1. Tổng hợp theo Phase

| Phase | Nội dung chính | Trạng thái |
|---|---|---|
| **P0 — Nền tảng** | `MailService` (Mailtrap), `CouponServiceInterface` + `StubCouponService`, khung Swagger (`openapi.yaml`), khung báo cáo (`report-outline.md`), Unit tests | Đã hoàn thành |
| **P1 — Banner & Nội dung** | API công khai & CRUD cho Banner, Trang nội dung (`about`, `faq`, `warranty`, `return-policy`), Liên hệ (`/contact`), UI Storefront & Manager | Đã hoàn thành |
| **P2 — Thông báo sự kiện** | `NotificationService` (tạo thông báo trong app + gửi mail cho đơn hàng/khiếu nại) | Đã hoàn thành |
| **P3 — Coupon & Chuông thông báo** | `CouponService` thật (validate, tính giảm giá, ghi nhận & hoàn lượt), CRUD Coupon (Manager), Chuông thông báo + Trang thông báo (Customer/Staff/Manager) | Đã hoàn thành |
| **P4 — Đánh giá & Khiếu nại** | Đánh giá sản phẩm 1–5 sao (chỉ sau khi nhận hàng, đồng bộ điểm trung bình), Staff trả lời, Manager ẩn/hiện; Khiếu nại khách hàng, phân công, trao đổi, leo thang Manager, kết luận | Đã hoàn thành |
| **P5 — Báo cáo vi phạm, Thống kê & Xuất dữ liệu** | Báo cáo vi phạm tài khoản (Admin xử lý + `report_actions`), Dashboard thống kê (Recharts), Xuất CSV (`orders`, `revenue`, `products`, `inventory`, `users`), Nháp Chương 4.6 báo cáo | Đã hoàn thành |

---

## 2. Chi tiết từng phân hệ

### 2.1. Promotion & Content (`Promo`)
- **Backend (`backend/app/Modules/Promo/`):**
  - Migrations: `coupons`, `coupon_usages`, `banners`, `pages`, `contact_messages`.
  - Service: `CouponService` (cài đặt `CouponServiceInterface`, thay thế `StubCouponService` trong `PromoServiceProvider`):
    - `validateAndCalculate()`: kiểm tra hiệu lực, đơn tối thiểu, giới hạn tổng lượt & lượt/user, tính giảm `percent` (có trần `max_discount`) hoặc `fixed`.
    - `recordUsage()` & `releaseUsage()`: ghi nhận/hoàn lượt dùng trong transaction với `lockForUpdate()`.
    - `listAvailableForUser()`: liệt kê mã khả dụng cho khách hàng.
  - Endpoints:
    - Công khai: `GET /api/v1/banners`, `GET /api/v1/pages/{slug}`, `POST /api/v1/contact`.
    - Khách hàng: `GET /api/v1/coupons/available`.
    - Quản lý (Manager/Staff): `GET/POST/PUT/DELETE /api/v1/internal/coupons`, `/internal/banners`, `/internal/pages`.
- **Frontend (`frontend/src/features/promo/`):**
  - Trang công khai: `/about`, `/faq`, `/policies/:slug` (`PublicContentPage.jsx`), `/contact` (`ContactPage.jsx`).
  - Trang Manager: `/manager/coupons`, `/manager/banners`, `/manager/content` (`ManagerPromoPages.jsx`).

### 2.2. Notification & Mail (`Notify`)
- **Backend (`backend/app/Modules/Notify/`):**
  - Migration: `notifications` (UUID, `user_id`, `type`, `title`, `body`, `data`, `read_at`, `created_at`).
  - `MailService` (Mailtrap): gửi email OTP, xác thực email, xác nhận đơn hàng, đổi trạng thái đơn, cập nhật khiếu nại kèm 5 template Blade (`backend/resources/views/emails/`).
  - `NotificationService`: tạo thông báo trong app kết hợp gửi mail (`notifyOrderPlaced`, `notifyOrderStatusChanged`, `notifyComplaintUpdated`).
  - Endpoints: `GET /api/v1/notifications`, `PATCH /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all`, `GET /api/v1/internal/notifications`, `PATCH /api/v1/internal/notifications/{id}/read`.
- **Frontend (`frontend/src/features/notify/`):**
  - `NotificationBell.jsx`: chuông thông báo trên header Storefront và Portal, hiển thị số chưa đọc và đánh dấu đã đọc.
  - `NotificationsPage.jsx`: trang danh sách thông báo tại `/account/notifications`, `/staff/notifications`, `/manager/notifications`.

### 2.3. Đánh giá sản phẩm (`Review`)
- **Backend (`backend/app/Modules/Review/`):**
  - Migrations: `reviews`, `review_replies`.
  - Nghiệp vụ: kiểm tra khách đã mua và đơn ở trạng thái `delivered`/`completed`, ràng buộc mỗi `order_item_id` đánh giá 1 lần, tự động cập nhật `products.avg_rating` và `products.review_count`.
  - Endpoints: `GET/POST /api/v1/products/{id}/reviews`, `PUT/DELETE /api/v1/reviews/{id}`, `GET /api/v1/internal/reviews`, `POST /api/v1/internal/reviews/{id}/reply`, `PATCH /api/v1/internal/reviews/{id}/visibility`.
- **Frontend (`frontend/src/features/review/`):**
  - `ProductReviewsSection.jsx`: hiển thị điểm trung bình, danh sách đánh giá + phản hồi Staff, form gửi đánh giá trên trang chi tiết sản phẩm (`/products/:slug`) và mục đánh giá trong `/account/reviews`.
  - `ReviewModerationPage.jsx`: màn hình Staff trả lời đánh giá (`/staff/reviews`) và Manager ẩn/hiện đánh giá vi phạm (`/manager/reviews`).

### 2.4. Khiếu nại nghiệp vụ & Báo cáo vi phạm (`Complaint`)
- **Backend (`backend/app/Modules/Complaint/`):**
  - Migrations: `complaints`, `complaint_messages`, `complaint_actions`, `reports`, `report_actions`.
  - Khiếu nại: khách tạo khiếu nại, trao đổi tin nhắn, xem tiến trình; Manager phân công Staff; Staff cập nhật trạng thái, leo thang Manager (`escalate`) hoặc kết luận (`resolve`/`reject`).
  - Báo cáo vi phạm: người dùng/nội bộ gửi báo cáo; Admin xem lịch sử `report_actions`, nhận xử lý và kết luận (`cảnh cáo`, `khóa`, `xóa`, `từ chối`).
  - Endpoints: `/api/v1/complaints*`, `/api/v1/internal/complaints*`, `/api/v1/reports`, `/api/v1/internal/reports*`.
- **Frontend (`frontend/src/features/complaint/`):**
  - `CustomerComplaintsPage.jsx`: gửi và theo dõi khiếu nại tại `/account/complaints`.
  - `InternalComplaintsPage.jsx`: xử lý khiếu nại cho Staff (`/staff/complaints`) và Manager (`/manager/complaints`).
  - `AdminReportsPage.jsx`: xử lý báo cáo vi phạm cho Admin (`/admin/reports`).

### 2.5. Thống kê & Xuất dữ liệu (`Stats`)
- **Backend (`backend/app/Modules/Stats/`):**
  - Endpoints: `GET /api/v1/internal/stats/overview`, `revenue`, `orders-by-status`, `top-products`, `channels`, `users-growth`, `GET /api/v1/internal/exports/{type}` (stream file CSV UTF-8 BOM).
- **Frontend (`frontend/src/features/stats/`):**
  - `StatsDashboardPage.jsx`: biểu đồ Recharts (doanh thu theo ngày, tỷ trọng Online vs POS, top sản phẩm, đơn theo trạng thái) tại `/manager/statistics` và `/admin/statistics`.
  - `ExportsPage.jsx`: xuất CSV cho `orders`, `revenue`, `products`, `inventory`, `users` tại `/manager/exports` và `/admin/exports`.

### 2.6. Tài liệu & Báo cáo (`docs/`)
- `docs/api/README.md`, `docs/api/openapi.yaml`: khung OpenAPI 3.0.3 và hướng dẫn xem Swagger UI.
- `docs/report/report-outline.md`: khung báo cáo đồ án PDF và phân công chương cho 6 thành viên.
- `docs/report/chapters/chapter-4-6-other-services.md`: nháp nội dung Chương 4.6 cho phân hệ của Hà.

---

## 3. Kiểm thử & Hướng dẫn kiểm tra nhanh

- **Backend Unit Tests:** `php artisan test --testsuite=Unit` trong container `mbike-backend` đạt **11/11 passed (19 assertions)** (`MailServiceTest`, `StubCouponServiceTest`).
- **Frontend Build & Lint:** `npm run build` thành công (`vite build`), `npm run lint` đạt **0 errors**.
- **Tài khoản demo kiểm tra trên giao diện (`http://localhost:5173`):**
  - Khách hàng (`/login`): `customer@example.com`
  - Nhân viên (`/internal/login`): `st001`
  - Quản lý (`/internal/login`): `mg001`
  - Admin (`/internal/login`): `ad001`

