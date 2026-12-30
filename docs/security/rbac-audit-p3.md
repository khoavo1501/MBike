# Rà soát RBAC & Bảo mật toàn hệ thống (P3)

Người thực hiện: **Long (Account Service)** — ngày 29/12/2026.  
Đối chiếu với [docs/api/bike-shop-api-modules.md](../api/bike-shop-api-modules.md) và [docs/design/bike-shop-system-design.md](../design/bike-shop-system-design.md).

## 1. Kết quả kiểm thử tự động

Đã bổ sung bộ test rà soát liên module trong [SystemRbacAuditTest.php](../../backend/tests/Feature/Account/SystemRbacAuditTest.php) và [SecurityRateLimitAndLockoutTest.php](../../backend/tests/Feature/Account/SecurityRateLimitAndLockoutTest.php):

- **Guest (401):** Bị chặn trên toàn bộ route khách hàng và nội bộ.
- **Customer (403):** Bị chặn trên toàn bộ nhóm `/api/v1/internal/*` (Account, Catalog, Inventory, Order, Promo, Complaint, Review, Stats).
- **Staff (403):** Bị chặn khỏi route chỉ dành cho Manager/Admin (`/internal/staff-accounts`, `/internal/customers`, `/internal/audit-logs`, `/internal/reports`, `POST /internal/products`, `POST /internal/coupons`, `/internal/stats/revenue`, `/internal/stats/users-growth`) và route chỉ dành cho Customer (`/cart`, `/orders`, `PUT /me`).
- **Manager (403):** Bị chặn khỏi route chỉ dành cho Admin (`/internal/audit-logs`, `/internal/reports`, `/internal/stats/users-growth`, `DELETE /internal/staff-accounts/{id}`).
- **Bắt buộc đổi mật khẩu (`must_change_password`):** Tài khoản nội bộ chưa đổi mật khẩu tạm bị middleware `internal` chặn (`403`) trên toàn bộ endpoint nghiệp vụ (chỉ cho phép `GET /internal/me`, `POST /internal/auth/change-password`, `POST /internal/auth/logout`).
- **Rate limit, khóa tạm & thu hồi token:** Đã kiểm thử throttle `429`, khóa tạm sau 5 lần sai + tự mở sau 15 phút, khóa vĩnh viễn thu hồi ngay mọi token đang hoạt động, không lộ trường nhạy cảm (`password`, `remember_token`, `token` hash).

## 2. Backlog xử lý lỗ hổng RBAC liên module (có chủ sở hữu & mốc thực hiện)

> Theo `docs/git-workflow.md` mục 13 (không tự ý sửa module của thành viên khác khi chưa được chủ module duyệt), 4 điểm lệch phân quyền sau được chuyển thành **backlog có owner rõ ràng** để xử lý gọn trong P3/P4:

| Mã | Module | File route | Điểm lệch so với đặc tả API | Owner | Mốc xử lý | Người kiểm chứng | Trạng thái |
|---|---|---|---|---|---|---|---|
| `RBAC-01` | **Complaint** | `app/Modules/Complaint/Routes/api.php` | `PATCH /internal/complaints/{id}/assign` đang nằm trong `role:staff\|manager` (đặc tả mục 8.2: chỉ `Manager`); nhóm `/complaints` phía khách thiếu `role:customer`. | **Hà** | Đầu P4 (khi hoàn thiện Khiếu nại) | Long | Mở (chờ PR của Hà) |
| `RBAC-02` | **Promo** | `app/Modules/Promo/Routes/api.php` | `GET /internal/coupons` đang là `role:manager\|admin` (đặc tả mục 9: `Staff` cũng xem được); `GET /coupons/available` thiếu `role:customer`. | **Hà** | Cuối P3 (cùng PR CouponService) | Long | Mở (chờ PR của Hà) |
| `RBAC-03` | **Review** | `app/Modules/Review/Routes/api.php` | Nhóm tạo/sửa/xóa review phía khách chỉ có `auth:sanctum`, thiếu `role:customer`. | **Hà** | Đầu P4 (khi hoàn thiện Review) | Long | Mở (chờ PR của Hà) |
| `RBAC-04` | **Notify** | `app/Modules/Notify/Routes/api.php` | Nhóm `/notifications` phía khách chỉ có `auth:sanctum`, thiếu `role:customer`. | **Hà** | Cuối P3 (cùng PR Notification) | Long | Mở (chờ PR của Hà) |

Sau khi Hà mở PR cho từng mục, Long sẽ bổ sung assertion tương ứng vào `SystemRbacAuditTest` và đóng mục trong bảng này.
