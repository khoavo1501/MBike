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

## 2. Các điểm cần chủ module khác rà soát thêm (không tự ý sửa ngoài phạm vi Account)

| Module | Chủ module | File route | Điểm lệch so với đặc tả API | Đề xuất |
|---|---|---|---|---|
| **Complaint** | Hà | `app/Modules/Complaint/Routes/api.php` | `PATCH /internal/complaints/{id}/assign` đang nằm trong nhóm `role:staff\|manager` (đặc tả mục 8.2: chỉ `Manager`). Các route khách `/complaints`, `/reports` chỉ có `auth:sanctum`, chưa chặn `role:customer`. | Tách `assign` sang `role:manager`; thêm `role:customer` cho `/complaints` phía khách. |
| **Promo** | Hà | `app/Modules/Promo/Routes/api.php` | `GET /internal/coupons` đang yêu cầu `role:manager\|admin` (đặc tả mục 9: `Staff` cũng xem được). `/coupons/available` chưa gắn `role:customer`. | Cho `GET /internal/coupons` nhận `role:staff\|manager\|admin`; thêm `role:customer` cho `/coupons/available`. |
| **Review** | Hà | `app/Modules/Review/Routes/api.php` | Các route viết/sửa/xóa review phía khách chỉ có `auth:sanctum`, chưa gắn `role:customer`. | Thêm `role:customer` cho nhóm review phía khách. |
| **Notify** | Hà | `app/Modules/Notify/Routes/api.php` | Nhóm `/notifications` phía khách chỉ có `auth:sanctum`, chưa tách `role:customer`. | Thêm `role:customer` cho nhóm `/notifications` phía khách. |
