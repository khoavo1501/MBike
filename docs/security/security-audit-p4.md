# Rà soát bảo mật & RBAC toàn hệ thống (P4)

Người thực hiện: **Long (Account Service)** — ngày 31/12/2026.  
Tiếp nối [rbac-audit-p3.md](./rbac-audit-p3.md) sau khi các nhánh P3 (`Chat`, `Inventory`, `Payment/Stripe`, `Notify`, `Promo`) đã merge vào `develop`.

## 1. Hạng mục đã rà soát & gia cố trong P4

| Hạng mục | Kiểm tra / Thay đổi | Bằng chứng |
|---|---|---|
| **Khóa tài khoản tức thì (Customer)** | Bổ sung middleware `account.active` (`EnsureActiveAccount`) gắn lên toàn bộ nhóm route khách `/api/v1/me*` để chặn `403` ngay cả khi trạng thái chuyển sang `locked` trực tiếp mà token chưa kịp xóa. | `EnsureActiveAccount.php`, `SecurityRateLimitAndLockoutTest` |
| **Chống tự xóa token khi thu hồi phiên** | `SessionManagementService::revokeOthers()` kiểm tra ID token hiện tại dương hợp lệ trước khi xóa; trả `409 Conflict` nếu là transient token. | `SessionManagementTest` |
| **Không lộ trường nhạy cảm** | Kiểm tra đệ quy payload trả về từ `/me`, `/me/sessions`, `/internal/me`, `/internal/me/sessions`, `/internal/staff-accounts`, `/internal/customers`, `/internal/audit-logs`: không chứa `password`, `remember_token`, `otp_hash`, `reset_token_hash`, `token` hash. | `SystemSecurityAuditP4Test` |
| **RBAC Chat & Knowledge (mới merge)** | Customer bị chặn (`403`) toàn bộ `/internal/chat/*` và `/internal/knowledge/*`; Staff bị chặn `/internal/chat/logs` và `/internal/knowledge/*` (chỉ Manager/Admin). | `SystemSecurityAuditP4Test` |
| **RBAC Inventory & Payment/Stripe (mới merge)** | Customer bị chặn toàn bộ `/internal/inventory/*`, `/internal/order-requests`, `/internal/orders/*/approve-special`, `/internal/payments/*/refund`; Staff bị chặn duyệt điều chỉnh kho & hoàn tiền/đơn đặc biệt; Manager bị chặn `escalate` (chỉ Staff); tài khoản nội bộ bị chặn route thanh toán khách `/payments/stripe/intent`, `/orders/*/payment`, `/orders/*/invoice`. | `SystemSecurityAuditP4Test` |
| **Dữ liệu seed thật thay cho mock** | Thêm `AccountDemoSeeder` idempotent (chạy lặp lại không trùng) cho đủ 4 vai trò (`ad001`, `mg001`, `st001`, `customer@mbike.local`, `customer2@mbike.local` kèm sổ địa chỉ thật). | `AccountDemoSeeder.php`, `AccountSeederTest` |

## 2. Trạng thái backlog RBAC liên module (chuyển từ P3)

- `RBAC-01` (**Complaint**, owner: **Hà**): `PATCH /internal/complaints/{id}/assign` (chỉ Manager) & thêm `role:customer` cho `/complaints` — *đang mở (nhánh `feature/review-complaint-ui` đang phát triển ở P4)*.
- `RBAC-02` (**Promo**, owner: **Hà**): `GET /internal/coupons` cho `Staff` xem & thêm `role:customer` cho `/coupons/available` — *đang mở*.
- `RBAC-03` (**Review**, owner: **Hà**): thêm `role:customer` cho review phía khách — *đang mở*.
- `RBAC-04` (**Notify**, owner: **Hà**): thêm `role:customer` cho `/notifications` phía khách — *đang mở*.
