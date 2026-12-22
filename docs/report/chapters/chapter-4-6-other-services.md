# Chương 4.6: Dịch vụ phụ, Hỗ trợ khách hàng & Thống kê (Hà)

## 1. Phạm vi và kiến trúc module

Phân hệ do **Hà** phụ trách bao gồm 5 module độc lập trong kiến trúc Modular Monolith (`backend/app/Modules/`) và các trang giao diện tương ứng trên React (`frontend/src/features/`):

| Module | Backend (`app/Modules/`) | Frontend (`src/features/`) | Vai trò sử dụng |
|---|---|---|---|
| **Promo & Content** | `Promo` | `promo/` | Guest, User, Manager |
| **Notification & Mail** | `Notify` | `notify/` | User, Staff, Manager |
| **Review** | `Review` | `review/` | Guest, User, Staff, Manager |
| **Complaint & Report** | `Complaint` | `complaint/` | User, Staff, Manager, Admin |
| **Statistics & Export** | `Stats` | `stats/` | Manager, Admin |

---

## 2. Chi tiết triển khai

### 2.1. Promotion & Content (`Promo`)
- **`CouponService` (`CouponServiceInterface`):**
  - Kiểm tra mã giảm giá chuẩn hóa chữ hoa, hiệu lực `starts_at..ends_at`, `is_active`, giá trị đơn tối thiểu `min_order_value`, giới hạn tổng lượt `usage_limit` và lượt mỗi người `per_user_limit`.
  - Hỗ trợ giảm theo phần trăm (có trần `max_discount`) và giảm cố định.
  - Ghi nhận lượt dùng (`recordUsage`) trong transaction có `lockForUpdate()` và hoàn lượt (`releaseUsage`) khi đơn bị hủy/từ chối.
- **Banner, Trang nội dung & Liên hệ:**
  - API công khai `/banners`, `/pages/{slug}` (`about`, `faq`, `warranty`, `return-policy`), `/contact`.
  - Giao diện quản trị Manager: CRUD Coupon (`/manager/coupons`), CRUD Banner (`/manager/banners`), sửa trang nội dung (`/manager/content`).

### 2.2. Notification & Mail (`Notify`)
- **`MailService` (`MailServiceInterface`):** Gửi mail qua Mailtrap cho OTP, xác thực email, xác nhận đơn hàng, đổi trạng thái đơn và cập nhật khiếu nại.
- **Thông báo trong ứng dụng (`NotificationService`):** Lưu bảng `notifications` (UUID) và hiển thị qua chuông thông báo (`NotificationBell`) trên cả Storefront và Portal, kèm trang danh sách thông báo và thao tác đánh dấu đã đọc.

### 2.3. Đánh giá sản phẩm (`Review`)
- Khách hàng chỉ được tạo đánh giá 1–5 sao khi đã mua và đơn ở trạng thái `delivered` hoặc `completed` (`order_item_id` unique).
- Tự động đồng bộ lại `products.avg_rating` và `products.review_count` mỗi khi thêm/sửa/xóa/ẩn đánh giá.
- Staff trả lời đánh giá; Manager có quyền ẩn/hiện đánh giá vi phạm (`/staff/reviews`, `/manager/reviews`).

### 2.4. Khiếu nại nghiệp vụ & Báo cáo vi phạm (`Complaint`)
- **Khiếu nại (`complaints`):** Luồng trạng thái `new → received → processing → escalated / resolved / rejected`, lưu lịch sử chuyển trạng thái (`complaint_actions`) và trao đổi (`complaint_messages`). Staff có thể leo thang lên Manager.
- **Báo cáo vi phạm tài khoản (`reports`):** Phân tách rõ khỏi khiếu nại nghiệp vụ; Admin tiếp nhận, ghi `report_actions` và ra quyết định (`cảnh cáo`, `khóa`, `xóa`, `từ chối`) tại `/admin/reports`.

### 2.5. Thống kê & Xuất dữ liệu (`Stats`)
- Dashboard trực quan hóa bằng **Recharts** tại `/manager/statistics` và `/admin/statistics`: doanh thu theo thời gian, tỷ trọng kênh Online vs POS, sản phẩm bán chạy, phân bố trạng thái đơn.
- Xuất dữ liệu CSV (UTF-8 BOM) tại `/manager/exports` và `/admin/exports` cho các tập `orders`, `revenue`, `products`, `inventory` và `users` (riêng Admin).

---

## 3. Tài liệu API & Kiểm thử
- Đặc tả chi tiết endpoint: `docs/api/bike-shop-api-modules.md` và `docs/api/openapi.yaml`.
- Unit test module backend: `backend/tests/Unit/Modules/Notify/MailServiceTest.php`, `backend/tests/Unit/Modules/Promo/StubCouponServiceTest.php`.

