# Danh sách API theo module: Shop bán xe đạp

Tài liệu đi kèm `bike-shop-system-design.md`. Backend Laravel, frontend ReactJS, PostgreSQL, chatbot AI API + RAG.

---

## 0. Quy ước chung

| Mục | Quy ước |
|---|---|
| Prefix | `/api/v1` |
| API công khai/khách hàng | `/api/v1/...` |
| API cổng nội bộ (Admin, Manager, Staff) | `/api/v1/internal/...` |
| Xác thực | Laravel Sanctum (token), khách hàng và tài khoản nội bộ dùng 2 luồng đăng nhập riêng |
| Phân trang | `?page=1&per_page=20` |
| Lọc/sắp xếp | `?q=`, `?sort=price_asc`, `?status=`, `?from=&to=` |
| Định dạng lỗi | `{ "message": "...", "errors": { "field": ["..."] } }` |
| Mã lỗi chính | 401 chưa đăng nhập, 403 không đủ quyền/cấp, 404, 409 xung đột trạng thái, 422 dữ liệu sai |
| Giới hạn tốc độ | Áp dụng cho đăng nhập, OTP, chatbot |

**Ký hiệu quyền trong bảng**

| Ký hiệu | Ý nghĩa |
|---|---|
| Public | Ai cũng gọi được (Guest) |
| User | Khách hàng đã đăng nhập |
| Staff | Staff (Manager cũng gọi được, vì Manager bao gồm quyền Staff) |
| Manager | Chỉ Manager |
| Admin | Chỉ Admin |

**Danh sách module**

1. Account Service (xác thực, hồ sơ, tài khoản nội bộ, audit log)
2. Catalog (sản phẩm, danh mục, thương hiệu)
3. Cart & Wishlist
4. Order
5. Payment & Billing
6. POS (bán tại quầy)
7. Inventory
8. Review, Khiếu nại & Báo cáo
9. Promotion & Content
10. Chatbot / RAG
11. Notification
12. Statistics & Export

---

## 1. Account Service

### 1.1. Xác thực khách hàng

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| POST | `/auth/register` | Đăng ký bằng email + mật khẩu | Public |
| POST | `/auth/verify-email` | Xác thực email bằng token/mã | Public |
| POST | `/auth/login` | Đăng nhập email + mật khẩu | Public |
| GET | `/auth/social/{provider}/redirect` | Chuyển sang Google/Facebook (`provider` = google, facebook) | Public |
| GET | `/auth/social/{provider}/callback` | Nhận kết quả đăng nhập mạng xã hội, trả token | Public |
| POST | `/auth/logout` | Đăng xuất, hủy token hiện tại | User |
| POST | `/auth/forgot-password` | Gửi OTP quên mật khẩu qua mail | Public |
| POST | `/auth/verify-otp` | Kiểm tra OTP | Public |
| POST | `/auth/reset-password` | Đặt mật khẩu mới sau khi OTP hợp lệ | Public |

### 1.2. Xác thực tài khoản nội bộ (username + password)

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| POST | `/internal/auth/login` | Đăng nhập bằng username + password (rate limit, khóa tạm khi sai nhiều lần) | Public |
| POST | `/internal/auth/logout` | Đăng xuất | Staff, Manager, Admin |
| POST | `/internal/auth/change-password` | Đổi mật khẩu; **bắt buộc** ở lần đăng nhập đầu (`must_change_password`) | Staff, Manager, Admin |
| GET | `/internal/me` | Thông tin tài khoản nội bộ đang đăng nhập | Staff, Manager, Admin |
| PUT | `/internal/me` | Cập nhật họ tên, SĐT | Staff, Manager, Admin |

### 1.3. Hồ sơ khách hàng

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/me` | Xem thông tin cá nhân | User |
| PUT | `/me` | Cập nhật thông tin cá nhân | User |
| PUT | `/me/password` | Đổi mật khẩu | User |
| POST | `/me/avatar` | Tải ảnh đại diện | User |
| GET | `/me/addresses` | Danh sách địa chỉ giao hàng | User |
| POST | `/me/addresses` | Thêm địa chỉ | User |
| PUT | `/me/addresses/{id}` | Sửa địa chỉ | User |
| DELETE | `/me/addresses/{id}` | Xóa địa chỉ | User |
| PATCH | `/me/addresses/{id}/default` | Đặt địa chỉ mặc định | User |

### 1.4. Quản lý tài khoản nội bộ

Username do hệ thống tự sinh theo chức vụ (`ad001`, `mg001`, `st001`). Admin tạo Manager/Staff; Manager chỉ tạo và quản lý Staff do mình tạo. Server luôn kiểm tra *cấp của người thao tác cao hơn cấp của đối tượng*.

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/staff-accounts` | Danh sách tài khoản nội bộ (Admin: tất cả; Manager: Staff của mình) | Manager, Admin |
| POST | `/internal/staff-accounts` | Tạo tài khoản (body: họ tên, SĐT, vai trò). Trả về username + mật khẩu tạm một lần | Manager (chỉ Staff), Admin |
| GET | `/internal/staff-accounts/{id}` | Chi tiết tài khoản | Manager, Admin |
| PUT | `/internal/staff-accounts/{id}` | Sửa họ tên, SĐT, vai trò (Admin) | Manager (Staff của mình), Admin |
| POST | `/internal/staff-accounts/{id}/reset-password` | Đặt lại mật khẩu tạm, buộc đổi ở lần đăng nhập sau | Manager (Staff của mình), Admin |
| PATCH | `/internal/staff-accounts/{id}/status` | Khóa/mở khóa | Manager (Staff của mình), Admin |
| DELETE | `/internal/staff-accounts/{id}` | Xóa mềm (không tái sử dụng username) | Admin |

### 1.5. Quản lý khách hàng

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/customers` | Danh sách khách hàng, tìm kiếm, lọc | Manager (xem), Admin |
| GET | `/internal/customers/{id}` | Chi tiết khách hàng | Manager (xem), Admin |
| PUT | `/internal/customers/{id}` | Sửa thông tin | Admin |
| PATCH | `/internal/customers/{id}/status` | Khóa/mở khóa tài khoản | Admin |
| DELETE | `/internal/customers/{id}` | Xóa mềm | Admin |

### 1.6. Audit log

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/audit-logs` | Nhật ký thao tác (lọc theo người thao tác, hành động, thời gian) | Admin |

---

## 2. Catalog

### 2.1. Công khai

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/products` | Danh sách sản phẩm; lọc `category`, `brand`, `type`, `price_min`, `price_max`, `frame_size`, `color`; sắp xếp `sort`; tìm `q` | Public |
| GET | `/products/{slug}` | Chi tiết sản phẩm: ảnh, thông số, biến thể, tồn kho | Public |
| GET | `/products/{id}/related` | Sản phẩm liên quan | Public |
| GET | `/products/compare?ids=1,2,3` | So sánh thông số nhiều sản phẩm | Public |
| GET | `/products/suggest?q=` | Gợi ý tìm kiếm (autocomplete) | Public |
| GET | `/categories` | Cây danh mục | Public |
| GET | `/brands` | Danh sách thương hiệu | Public |

### 2.2. Quản trị sản phẩm

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/products` | Danh sách (kể cả sản phẩm đang ẩn) | Staff |
| GET | `/internal/products/{id}` | Chi tiết | Staff |
| POST | `/internal/products` | Tạo sản phẩm | Manager |
| PUT | `/internal/products/{id}` | Sửa sản phẩm | Manager |
| DELETE | `/internal/products/{id}` | Xóa mềm | Manager |
| PATCH | `/internal/products/{id}/status` | Hiện/ẩn, đặt nổi bật | Manager |
| POST | `/internal/products/{id}/images` | Tải ảnh lên | Manager |
| DELETE | `/internal/products/{id}/images/{imageId}` | Xóa ảnh | Manager |
| POST | `/internal/products/{id}/variants` | Thêm biến thể (size, màu, SKU, giá) | Manager |
| PUT | `/internal/products/{id}/variants/{variantId}` | Sửa biến thể | Manager |
| DELETE | `/internal/products/{id}/variants/{variantId}` | Xóa biến thể | Manager |
| POST | `/internal/products/import` | Import CSV/JSON (dữ liệu đã cào) | Manager |

### 2.3. Danh mục và thương hiệu

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/categories` | Danh sách danh mục | Staff |
| POST | `/internal/categories` | Tạo danh mục | Manager |
| PUT | `/internal/categories/{id}` | Sửa danh mục | Manager |
| DELETE | `/internal/categories/{id}` | Xóa (chặn nếu còn sản phẩm) | Manager |
| GET | `/internal/brands` | Danh sách thương hiệu | Staff |
| POST | `/internal/brands` | Tạo thương hiệu | Manager |
| PUT | `/internal/brands/{id}` | Sửa thương hiệu | Manager |
| DELETE | `/internal/brands/{id}` | Xóa (chặn nếu còn sản phẩm) | Manager |

### Catalog API đã triển khai

Các route Catalog chạy dưới `/api/v1`. Route `internal` yêu cầu `auth:sanctum` + middleware `internal` (nhân viên nội bộ, không bị khóa): thao tác đọc dành cho Staff/Manager/Admin, thao tác ghi dành cho Manager/Admin.

| Method | Endpoint | Hành vi hiện tại |
|---|---|---|
| GET | `/products` | Chỉ trả sản phẩm `active`; hỗ trợ `q`, `category`, `brand`, `type`, `price_min`, `price_max`, `frame_size`, `color`, `sort`, `per_page` |
| GET | `/products/{slug}` | Chi tiết sản phẩm active, gồm thương hiệu, danh mục, ảnh và biến thể active |
| GET | `/categories`, `/brands` | Danh sách danh mục gốc đang hoạt động và thương hiệu |
| GET/POST/PUT/DELETE | `/internal/categories[/{id}]` | Xem, tạo, sửa, xóa mềm danh mục; không xóa nếu còn sản phẩm hoặc danh mục con |
| GET/POST/PUT/DELETE | `/internal/brands[/{id}]` | Xem, tạo, sửa, xóa mềm thương hiệu; không xóa nếu còn sản phẩm |
| GET/POST/PUT/DELETE | `/internal/products[/{id}]` | Xem (gồm hidden), tạo, sửa, xóa mềm sản phẩm |
| PATCH | `/internal/products/{id}/status` | Đổi `status` thành `active` hoặc `hidden`, tùy chọn đổi `is_featured` |
| POST/PUT/DELETE | `/internal/products/{id}/images[/{imageId}]` | Gắn ảnh bằng URL, sửa hoặc gỡ ảnh |
| POST/PUT/DELETE | `/internal/products/{id}/variants[/{variantId}]` | Tạo, sửa hoặc xóa mềm biến thể |

Sản phẩm mới mặc định `hidden`. Giá là số nguyên VND; `sale_price` nếu có phải không âm và không vượt `price`. API ảnh nhận URL (`url`), chưa nhận multipart upload. Tạo sản phẩm có thể kèm `variants` trong cùng request; cập nhật biến thể sau đó dùng endpoint riêng.

Danh sách trả theo Laravel pagination trong `data`, `links`, `meta`. Lỗi validation dùng định dạng Laravel `{ "message": "...", "errors": { ... } }`.

---

## 3. Cart & Wishlist

Giỏ hàng của khách vãng lai lưu ở local (frontend); sau khi đăng nhập thì gộp vào giỏ trên server.

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/cart` | Xem giỏ hàng | User |
| POST | `/cart/items` | Thêm biến thể vào giỏ | User |
| PUT | `/cart/items/{id}` | Đổi số lượng | User |
| DELETE | `/cart/items/{id}` | Xóa một dòng | User |
| DELETE | `/cart` | Xóa toàn bộ giỏ | User |
| POST | `/cart/merge` | Gộp giỏ local vào giỏ server sau khi đăng nhập | User |
| POST | `/cart/coupon` | Áp mã giảm giá | User |
| DELETE | `/cart/coupon` | Gỡ mã giảm giá | User |
| GET | `/wishlist` | Danh sách yêu thích | User |
| POST | `/wishlist/{productId}` | Thêm vào yêu thích | User |
| DELETE | `/wishlist/{productId}` | Bỏ yêu thích | User |

### Cart & Wishlist API đã triển khai (P1)

Các endpoint trên chạy dưới `/api/v1`, yêu cầu Sanctum và vai trò `customer`. `POST /cart/merge` nhận `items: [{variant_id, quantity}]`; biến thể không còn hoạt động/không hiển thị sẽ bị bỏ qua. Dòng trùng biến thể được cộng số lượng. Giá không được lưu trong `cart_items`; quote luôn đọc `sale_price ?? price` hiện tại từ `product_variants`.

`POST /checkout/quote` nhận tùy chọn `coupon_code`, trả `items`, `subtotal`, `shipping_fee`, `discount_total`, `grand_total` và kết quả coupon. Phí vận chuyển hiện là 0 cho khung P1. Kiểm tra tồn kho khả dụng và reserve được tích hợp khi `InventoryService` của module Inventory sẵn sàng; không có số tồn kho giả trong Cart.

---

## 4. Order

### 4.1. Khách hàng

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| POST | `/checkout/quote` | Tính tạm tính: tiền hàng, phí vận chuyển, giảm giá, tổng | User |
| POST | `/orders` | Đặt hàng (địa chỉ, phương thức thanh toán, coupon). Giữ hàng trong kho | User |
| GET | `/orders` | Lịch sử đơn hàng (lọc theo trạng thái) | User |
| GET | `/orders/{id}` | Chi tiết đơn | User |
| GET | `/orders/{id}/timeline` | Tiến trình trạng thái đơn | User |
| PUT | `/orders/{id}` | Sửa SĐT, địa chỉ, phương thức thanh toán. **Chỉ khi đơn "Chờ xác nhận"** | User |
| POST | `/orders/{id}/cancel` | Hủy đơn khi còn "Chờ xác nhận". Sau xác nhận, hệ thống chuyển thành yêu cầu hủy chờ duyệt | User |
| POST | `/orders/{id}/return-request` | Yêu cầu đổi/trả/hoàn tiền | User |

`POST /orders` yêu cầu `auth:sanctum` và vai trò `customer`. Request gồm `address_id` thuộc chính customer, `payment_method` hiện nhận `cod`, cùng `coupon_code` và `note` tùy chọn. Backend đọc lại giỏ và giá hiện hành, chụp thông tin sản phẩm/địa chỉ, tạo đơn `pending`, ghi lịch sử trạng thái, gọi `InventoryServiceInterface` để giữ kho, ghi usage coupon qua `CouponServiceInterface`, rồi xóa giỏ trong cùng transaction. Contract Inventory hiện chưa có implementation thật trong nhánh này; local/testing dùng fake không kiểm tra hay giữ tồn.

Các API đọc đơn luôn truy vấn theo `user_id` của customer hiện tại; `GET /orders` hỗ trợ `status`, `page`, `per_page`, còn chi tiết trả kèm `order_items`. `PUT /orders/{id}` chỉ sửa địa chỉ, số điện thoại hoặc phương thức thanh toán khi đơn còn `pending`. `POST /orders/{id}/cancel` khóa dòng đơn trong transaction trước khi kiểm tra trạng thái; nếu hợp lệ, cập nhật trạng thái, ghi timeline, gọi Inventory nhả reservation và CouponService hoàn usage.

### 4.2. Xử lý đơn nội bộ

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/orders` | Danh sách đơn (lọc `status`, `channel`=online/pos, `from`, `to`, `q`) | Staff |
| GET | `/internal/orders/{id}` | Chi tiết đơn | Staff |
| PATCH | `/internal/orders/{id}/confirm` | Xác nhận đơn thường (trừ kho thật) | Staff |
| PATCH | `/internal/orders/{id}/reject` | Từ chối đơn (kèm lý do, hoàn kho) | Staff |
| PATCH | `/internal/orders/{id}/status` | Chuyển trạng thái: đóng gói, đang giao, đã giao, hoàn tất | Staff |
| POST | `/internal/orders/{id}/escalate` | Leo thang lên Manager, kèm ghi chú | Staff |
| POST | `/internal/orders/{id}/approve-special` | Duyệt/từ chối đơn đặc biệt (giá trị cao, hủy sau xác nhận) | Manager |
| POST | `/internal/orders/{id}/refund` | Hoàn tiền toàn phần/một phần theo đơn | Manager |
| GET | `/internal/orders/{id}/history` | Lịch sử thao tác trên đơn | Staff |

`POST /internal/orders/{id}/approve-special` nhận `{ "decision": "approved" | "rejected", "note": "..." }`.
Ngưỡng mặc định là 5.000.000 VND, cấu hình qua `ORDER_SPECIAL_APPROVAL_THRESHOLD`.
Đơn pending vượt ngưỡng phải có quyết định Manager mới nhất là `approved` trước khi Staff xác nhận.
Với COD, khi Staff chuyển đơn từ `shipping` sang `delivered`, backend ghi nhận payment thủ công thành công và cập nhật `payment_status` thành `paid` trong cùng transaction; không cần endpoint `mark-paid` riêng. Đơn Stripe không bị thay đổi payment status bởi bước giao hàng.

### Duyệt yêu cầu hủy, trả hàng và hoàn tiền

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/order-requests` | Danh sách yêu cầu, mặc định chỉ lấy `pending`; hỗ trợ `status` và `per_page` | Manager |
| PATCH | `/internal/order-requests/{id}` | Duyệt hoặc từ chối yêu cầu | Manager |

PATCH nhận `{ "decision": "approved" | "rejected", "note": "..." }`. Backend khóa yêu cầu, chỉ xử lý khi còn `pending`, rồi lưu `decided_by`, `decided_at` và `decision_note`. Manager chỉ duyệt trả hàng khi đơn đang `delivered` hoặc `completed`. Duyệt hủy chuyển đơn sang `cancelled`; duyệt trả hàng chuyển sang `returned`. Cả hai hoàn kho qua InventoryService và hoàn lượt coupon qua CouponService trong cùng transaction, đồng thời ghi lịch sử trạng thái. Khi đơn đã thanh toán, backend tạo refund qua `RefundService`; refund Stripe dùng idempotency key `refund-{refund_id}` và trạng thái payment/order đổi theo tổng tiền refund thành công.

Hai API `/internal/orders/{id}/refund` và `/internal/payments/{id}/refund` dùng chung `RefundService`, nhận `amount` tùy chọn (mặc định hoàn phần còn lại) và `reason`. Service khóa payment, tính tổng các refund `pending`, `processing`, `succeeded` để chặn tổng hoàn vượt số đã trả, tạo refund `pending` trong transaction rồi mới gọi Stripe sau commit. Stripe dùng `payment_intent` và idempotency key `refund-{refund_id}`; tiền VND gửi nguyên đơn vị, không nhân 100. Lỗi từ chối của Stripe ghi refund `failed`; lỗi mạng giữ refund `processing` để lần thử tiếp theo dùng lại cùng idempotency key, không tạo yêu cầu Stripe thứ hai. Hoàn một phần cập nhật payment thành `partially_refunded`, order vẫn `paid`; hoàn đủ chuyển order sang `refunded`. COD không gọi Stripe; Manager ghi nhận refund sau khi đã chuyển khoản tay.

Khi Stripe từ chối rõ ràng, API trả HTTP 422 và refund lưu `failed`; khi lỗi mạng, 5xx, 409, 429 hoặc không rõ kết quả, API trả 502 và giữ refund `processing`. Manager thử lại sẽ dùng cùng refund và idempotency key. Nếu lần gọi trước đã quá 24 giờ, backend tra danh sách refund Stripe theo PaymentIntent và metadata `refund_id` trước khi gửi lại. Refund cũ chưa có metadata mà không tìm thấy trên Stripe sẽ tiếp tục ở `processing` và yêu cầu đối soát thủ công, tránh tạo refund trùng. Stripe `requires_action` được chuẩn hóa thành `processing` và chờ webhook `refund.updated`/`refund.failed` chốt trạng thái.

Hai endpoint GET danh sách/chi tiết đơn yêu cầu đăng nhập nội bộ (`staff`, `manager`, `admin`). Danh sách hỗ trợ lọc `status`, `channel` (`online` hoặc `pos`), `from`/`to` theo định dạng `YYYY-MM-DD`, tìm kiếm `q` theo mã đơn, tên/số điện thoại người nhận hoặc thông tin tài khoản, và `per_page` (mặc định 20, tối đa 100). Response danh sách có phân trang và số dòng hàng; chi tiết trả thêm từng dòng hàng cùng thông tin giao nhận và thanh toán.

Các thao tác `confirm`, `reject` và `status` cũng yêu cầu vai trò nội bộ; `reject` nhận `reason`, `status` nhận trạng thái kế tiếp trong luồng. Xác nhận đơn trừ lượng đã giữ khỏi kho trong cùng transaction; từ chối giải phóng lượng giữ. Leo thang chỉ dành cho Staff, nhận `note`, gán đơn cho Manager đang hoạt động và ghi lịch sử thao tác vào `order_actions`. Chuyển trạng thái chỉ cho phép `confirmed → packing → shipping → delivered → completed`.

**Luồng trạng thái đơn:**
`Chờ xác nhận → Đã xác nhận → Đang đóng gói → Đang giao → Đã giao → Hoàn tất`
Nhánh phụ: `Từ chối`, `Đã hủy`, `Đã trả hàng`. Trạng thái thanh toán tách riêng: `Chưa thanh toán / Đã thanh toán / Thất bại / Đã hoàn`.

---

## 5. Payment & Billing

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| POST | `/payments/stripe/intent` | Tạo PaymentIntent/Checkout Session cho một đơn | User |
| POST | `/webhooks/stripe` | Nhận sự kiện Stripe (xác thực chữ ký), cập nhật trạng thái thanh toán | Stripe |
| GET | `/orders/{id}/payment` | Trạng thái thanh toán của đơn | User |
| GET | `/orders/{id}/invoice` | Tải hóa đơn (PDF) | User |
| GET | `/internal/payments` | Danh sách giao dịch (lọc theo trạng thái, thời gian) | Manager |
| GET | `/internal/payments/{id}` | Chi tiết giao dịch | Manager |
| POST | `/internal/payments/{id}/refund` | Hoàn tiền toàn phần/một phần qua Stripe hoặc ghi nhận chuyển khoản tay cho COD | Manager |
| GET | `/internal/invoices/{id}/pdf` | In/tải hóa đơn | Staff |

Hóa đơn được cấp số và PDF được tạo, lưu idempotent khi đơn chuyển sang đã thanh toán; GET trả lại PDF đã lưu. Dompdf dùng font DejaVu Sans để giữ nguyên tiếng Việt trong thông tin khách hàng và sản phẩm.

---

## 6. POS (bán tại quầy)

Giao diện riêng `/pos` cho Staff, dùng chung module Catalog, Order, Payment, Inventory. Đơn POS lưu trong bảng `orders` với `channel = pos` và đi thẳng đến `Hoàn tất` sau khi thanh toán.

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| POST | `/internal/pos/shifts/open` | Mở ca bán (tùy chọn) | Staff |
| POST | `/internal/pos/shifts/close` | Đóng ca, kết số tiền mặt (tùy chọn) | Staff |
| GET | `/internal/pos/shifts/{id}/report` | Báo cáo cuối ca (nâng cao) | Staff |
| GET | `/internal/pos/products?q=&sku=` | Tìm sản phẩm theo tên/SKU, kèm tồn kho thời gian thực | Staff |
| POST | `/internal/pos/carts` | Tạo giỏ POS mới | Staff |
| GET | `/internal/pos/carts/{id}` | Xem giỏ POS | Staff |
| POST | `/internal/pos/carts/{id}/items` | Thêm biến thể (kiểm tra tồn kho) | Staff |
| PUT | `/internal/pos/carts/{id}/items/{itemId}` | Đổi số lượng | Staff |
| DELETE | `/internal/pos/carts/{id}/items/{itemId}` | Xóa dòng | Staff |
| POST | `/internal/pos/carts/{id}/coupon` | Áp mã giảm giá | Staff |
| POST | `/internal/pos/carts/{id}/discount` | Giảm giá tại quầy. Trong hạn mức: Staff; vượt hạn mức trả 403 và cần Manager duyệt | Staff, Manager |
| POST | `/internal/pos/carts/{id}/customer` | Gắn khách theo SĐT (tùy chọn) | Staff |
| POST | `/internal/pos/carts/{id}/checkout` | Xác nhận thanh toán (tiền mặt hoặc Stripe), tạo đơn, trừ kho, xuất bill | Staff |
| GET | `/internal/pos/bills` | Lịch sử bill (tra theo mã/SĐT) | Staff |
| GET | `/internal/pos/bills/{id}` | Chi tiết bill | Staff |
| GET | `/internal/pos/bills/{id}/pdf` | In/tải bill | Staff |
| POST | `/internal/pos/bills/{id}/email` | Gửi bill qua mail | Staff |
| POST | `/internal/pos/bills/{id}/void-request` | Yêu cầu hủy/hoàn bill | Staff |
| PATCH | `/internal/pos/bills/{id}/void-approve` | Duyệt hủy/hoàn bill (hoàn kho) | Manager |

---

## 7. Inventory

Các thao tác giữ hàng (reserve), trừ kho (commit), hoàn kho (release) do Order/POS gọi nội bộ qua service, không mở thành endpoint công khai.

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/inventory` | Tồn kho theo biến thể (lọc, tìm kiếm) | Staff |
| GET | `/internal/inventory/low-stock` | Danh sách sắp hết hàng | Staff |
| GET | `/internal/inventory/{variantId}/movements` | Lịch sử nhập/xuất/điều chỉnh của một biến thể | Staff |
| POST | `/internal/inventory/receipts` | Phiếu nhập kho | Staff |
| POST | `/internal/inventory/issues` | Phiếu xuất kho | Staff |
| POST | `/internal/inventory/adjustments` | Tạo yêu cầu điều chỉnh tồn kho (kiểm kê, hao hụt) | Staff |
| PATCH | `/internal/inventory/adjustments/{id}/approve` | Duyệt/từ chối điều chỉnh | Manager |

**Quy tắc tồn kho:** giữ hàng khi đặt → trừ khi xác nhận → hoàn lại khi hủy hoặc từ chối.

Hai endpoint xem kho yêu cầu đăng nhập nội bộ (`staff`, `manager`, `admin`). Danh sách tồn kho hỗ trợ `q` (tên sản phẩm hoặc SKU), `brand_id`, `category_id`, `per_page` (mặc định 20, tối đa 100). Danh sách sắp hết hàng hỗ trợ cùng bộ lọc và `threshold` (mặc định 5), so sánh trên số lượng khả dụng `on_hand - reserved`. Cả hai trả về paginator với thông tin sản phẩm, biến thể, `on_hand`, `reserved` và `available`.

**Contract chứng từ kho:** `GET /internal/inventory/documents` nhận bộ lọc tùy chọn `type` (`receipt`, `issue`, `adjustment`), `status` (`completed`, `pending_approval`, `approved`, `rejected`) và `per_page`; endpoint chi tiết trả thông tin người tạo/người duyệt cùng các dòng hàng. Phiếu nhập/xuất nhận `{reason, items: [{variant_id, quantity}]}` và hoàn tất ngay; phiếu xuất không được làm số lượng khả dụng thấp hơn lượng đã giữ. Yêu cầu điều chỉnh nhận `{reason, items: [{variant_id, delta}]}` với `delta` khác 0 và tạo trạng thái `pending_approval`; tồn kho chỉ đổi khi Manager duyệt bằng `{decision: "approve" | "reject", review_note?}`. Phiếu nhập/xuất ghi movement ngay; duyệt điều chỉnh mới ghi movement và cập nhật tồn. Lịch sử tra tại `/internal/inventory/{variantId}/movements`.

---

## 8. Review, Khiếu nại & Báo cáo

### 8.1. Đánh giá sản phẩm

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/products/{id}/reviews` | Danh sách đánh giá (phân trang) | Public |
| POST | `/products/{id}/reviews` | Viết đánh giá 1–5 sao. **Chỉ khi đã mua và đơn đã giao** | User |
| PUT | `/reviews/{id}` | Sửa đánh giá của mình | User |
| DELETE | `/reviews/{id}` | Xóa đánh giá của mình | User |
| GET | `/internal/reviews` | Danh sách đánh giá cần xem/kiểm duyệt | Staff, Manager |
| POST | `/internal/reviews/{id}/reply` | Trả lời đánh giá | Staff, Manager |
| PATCH | `/internal/reviews/{id}/visibility` | Ẩn/hiện đánh giá (spam, vi phạm) | Manager |

### 8.2. Khiếu nại (nghiệp vụ)

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| POST | `/complaints` | Gửi khiếu nại (gắn mã đơn, mô tả, ảnh) | User |
| GET | `/complaints` | Khiếu nại của tôi | User |
| GET | `/complaints/{id}` | Chi tiết và tiến trình xử lý | User |
| POST | `/complaints/{id}/messages` | Bổ sung thông tin/trao đổi | User |
| GET | `/internal/complaints` | Danh sách khiếu nại (lọc trạng thái, người xử lý) | Staff |
| GET | `/internal/complaints/{id}` | Chi tiết khiếu nại và lịch sử xử lý | Staff |
| PATCH | `/internal/complaints/{id}/assign` | Phân công Staff xử lý | Manager |
| PATCH | `/internal/complaints/{id}/status` | Cập nhật trạng thái xử lý | Staff |
| POST | `/internal/complaints/{id}/messages` | Phản hồi khách | Staff |
| POST | `/internal/complaints/{id}/escalate` | Leo thang lên Manager (Staff) | Staff |
| POST | `/internal/complaints/{id}/resolve` | Kết thúc xử lý (giải quyết/từ chối) | Staff |

### 8.3. Báo cáo vi phạm tài khoản

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| POST | `/reports` | Báo cáo tài khoản/nội dung vi phạm | User |
| GET | `/internal/reports` | Danh sách báo cáo vi phạm | Admin |
| GET | `/internal/reports/{id}` | Chi tiết và lịch sử (`report_actions`) | Admin |
| PATCH | `/internal/reports/{id}/status` | Nhận, đang xử lý | Admin |
| POST | `/internal/reports/{id}/resolve` | Kết luận: cảnh cáo, khóa, xóa hoặc từ chối | Admin |

**Luồng leo thang:** Staff → Manager (việc nghiệp vụ, tiền, kho tri thức) → Admin (vi phạm tài khoản).
Trạng thái: `Mới → Đã nhận → Đang xử lý → Đã giải quyết / Từ chối / Đã leo thang`.

---

## 9. Promotion & Content

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/banners` | Banner trang chủ | Public |
| GET | `/pages/{slug}` | Trang nội dung: FAQ, chính sách bảo hành/đổi trả, giới thiệu | Public |
| POST | `/contact` | Gửi liên hệ | Public |
| GET | `/coupons/available` | Mã giảm giá khách có thể dùng | User |
| GET | `/internal/coupons` | Danh sách mã giảm giá | Manager, Admin |
| POST | `/internal/coupons` | Tạo mã (loại, giá trị, điều kiện, hạn dùng, giới hạn lượt) | Manager, Admin |
| PUT | `/internal/coupons/{id}` | Sửa mã | Manager, Admin |
| DELETE | `/internal/coupons/{id}` | Xóa/vô hiệu mã | Manager, Admin |
| GET/POST/PUT/DELETE | `/internal/banners[/{id}]` | CRUD banner | Manager, Admin |
| GET/POST/PUT/DELETE | `/internal/pages[/{id}]` | CRUD trang nội dung | Manager, Admin |

---

## 10. Chatbot / RAG

### 10.1. Khách hàng và vãng lai

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| POST | `/chat/sessions` | Tạo phiên chat (`data.id`, `data.status`, `data.token` cho khách) | Public |
| GET | `/chat/sessions` | Lịch sử các phiên chat của chính khách đã đăng nhập (kèm `last_message`, phân trang `per_page` ≤ 50) | Bearer Sanctum (customer) |
| GET | `/chat/sessions/{id}` | Xem trạng thái phiên hiện tại (bot/waiting_staff/with_staff/closed, lý do handoff, nhân viên phụ trách) | Public (token phiên hoặc Bearer chủ phiên) |
| POST | `/chat/sessions/{id}/messages` | Gửi tin `{ "content": "..." }`; server truy xuất RAG (top-k từ pgvector), gọi AI API, trả `user_message` + `reply` kèm `sources`, `is_unanswered` | Public (token phiên hoặc Bearer chủ phiên) |
| POST | `/chat/sessions/{id}/messages/stream` | Gửi tin và nhận câu trả lời dần qua SSE (`text/event-stream`) | Public (token phiên hoặc Bearer chủ phiên) |
| GET | `/chat/sessions/{id}/messages` | Lịch sử phiên (sắp theo thời gian) | Public (token phiên hoặc Bearer chủ phiên) |
| POST | `/chat/sessions/{id}/handoff` | Chuyển sang nhân viên khi bot không trả lời được (`reason` tùy chọn) | Public (token phiên hoặc Bearer chủ phiên) |
| POST | `/chat/messages/{id}/feedback` | Đánh giá câu trả lời của bot: `{ "feedback": "helpful" \| "unhelpful" }` | Public (token phiên hoặc Bearer chủ phiên) |

**Đã triển khai ở P2 (27/12):**

- Tạo phiên: khách nhận `data.token` (64 ký tự, lưu localStorage phía FE) và gửi kèm header `X-Chat-Token` (hoặc field `guest_token`) cho các request sau; server chỉ lưu hash SHA-256 của token trong `chat_sessions.guest_token`. User đã đăng nhập dùng Bearer Sanctum, phiên gắn `user_id`. Sai token/không phải chủ phiên trả `403`; phiên không tồn tại trả `404`; phiên đã đóng trả `422`. Lịch sử trả tối đa 200 tin nhắn mới nhất (sắp theo thời gian tăng dần).
- `reply.sources[]` gồm `chunk_id`, `document_id`, `title`, `source_type`, `product_id`, `slug`, `base_price`, `score` (cosine).
- Khi thiếu `AI_API_KEY` hoặc AI lỗi/quá tải: API vẫn trả `201` với câu trả lời dự phòng trích từ chunk tìm được và `is_unanswered=true`; không có chunk đạt `min_score` thì trả lời chưa tìm thấy thông tin và không gọi LLM.
- Giới hạn tốc độ: tạo phiên 20/phút, gửi tin 30/phút, đọc lịch sử 60/phút.
- Trang test FE: `/chat-test` (gọi API thật, hiển thị nguồn truy xuất và điểm cosine); widget chatbot ở Storefront dùng cùng API.

**Đã triển khai ở P3 (29/12):**

- Handoff: `POST /chat/sessions/{id}/handoff` (owner check như gửi tin nhắn, throttle 20/phút, body tùy chọn `{ "reason": "..." }` tối đa 255 ký tự). Chỉ cho phép khi phiên đang `bot`; phiên `closed`/đã handoff trả `422` (`errors.session`). Thành công trả `200` kèm `data.status=waiting_staff`, `handoff_reason`, `handoff_at`. Resource phiên bổ sung `user_id`, `assigned_staff_id`, `handoff_reason`, `handoff_at`, `closed_at` (và `messages`/`messages_count` khi được nạp).
- Feedback: `POST /chat/messages/{id}/feedback` (owner check, throttle 30/phút). Chỉ đánh giá được tin `sender_type=bot` (khác trả `422` `errors.message`); lưu `chat_messages.feedback` (`helpful`/`unhelpful`) và trả message resource.
- `is_unanswered` do RAG tự đặt khi fallback/không có chunk; câu trả lời bị đánh giá `unhelpful` cũng được xếp vào danh sách chưa trả lời ở mục 10.3.

**Đã triển khai ở P4 (02/01):**

- Stream SSE: `POST /chat/sessions/{id}/messages/stream` (cùng body `{ "content": "..." }`, owner check như gửi tin, throttle `chat-stream` 30/phút). Response `text/event-stream; charset=UTF-8` (`Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`) với các event:
  - `event: user_message` — `data: { "data": { "user_message": ChatMessageResource } }` gửi ngay khi lưu tin của khách.
  - `event: delta` — `data: { "delta": "..." }` từng phần câu trả lời khi Gemini trả về (`streamGenerate`).
  - `event: done` — `data: { "data": { "reply": ChatMessageResource | null } }` khi hoàn tất (đã lưu tin bot, gồm `sources`, `is_unanswered`).
  - `event: error` — `data: { "message": "..." }` nếu lỗi giữa luồng.
  - Nếu AI lỗi/thiếu key trước khi có nội dung, service fallback câu trả lời trích từ chunk rồi vẫn kết thúc bằng `done`; nếu phiên không còn ở trạng thái `bot`, server chỉ gửi `user_message` rồi `done` với `reply=null`.
- Chống prompt injection (`PromptGuard`): chuẩn hóa zero-width/control, phát hiện mẫu tiếng Việt/Anh (bỏ qua hướng dẫn, đóng vai, tiết lộ system prompt, token đặc biệt `<|system|>`, `[INST]`…). Tin nhắn bị chặn trả `422` với `errors.content` cho cả `/messages` và `/messages/stream`. Prompt hệ thống được siết lại và ngữ cảnh/câu hỏi được bọc thẻ `<ngu_canh>`/`<cau_hoi>`; nội dung nguồn được xem là dữ liệu, không phải chỉ dẫn.
- Tra cứu đơn cho khách đã đăng nhập (`OrderLookupService`): khi tin nhắn có ý định tra cứu đơn (VN/EN) hoặc chứa mã đơn dạng `MB-...`, server trả lời xác định (không gọi LLM) và áp dụng trước RAG cho cả `/messages` lẫn `/messages/stream`:
  - Phiên đã gắn `user_id`: có mã đơn → tìm đúng đơn thuộc `user_id` của phiên (không lộ đơn người khác); không có mã đơn → liệt kê tối đa 3 đơn gần nhất kèm trạng thái đơn, trạng thái thanh toán, tổng tiền VND, thời điểm đặt.
  - Khách vãng lai: nhắc đăng nhập để tra cứu đơn của mình.
  - Tin trả lời tra cứu được lưu như tin bot bình thường với `sources=[]`, `is_unanswered=false`.
- Giới hạn tốc độ: chuyển sang named rate limiters cấu hình trong `config/ai.php` (`rate_limits`, env `CHAT_RATE_LIMIT_*`): tạo phiên `chat-session-create` 20/phút, chuyển nhân viên `chat-handoff` 20/phút, đọc lịch sử/phiên `chat-history` 60/phút, gửi tin `chat-messages` 30/phút, stream `chat-stream` 30/phút, feedback `chat-feedback` 30/phút, reindex `chat-reindex` 20/phút, API nội bộ `chat-internal` 120/phút. Khóa đếm theo `user:<id>` (Bearer), `token:<sha256 X-Chat-Token>` (khách có token) hoặc `ip:<ip>`. Vượt hạn mức trả `429`.
- `GET /chat/sessions/{id}` bổ sung cho widget/khách xem trạng thái phiên hiện tại (owner check bằng token/Bearer).
- Lịch sử nhiều đoạn chat: `GET /chat/sessions` (Bearer Sanctum, throttle `chat-history`) trả phân trang các phiên `user_id` = người gọi có ít nhất một tin nhắn, sắp mới nhất trước, mỗi phiên kèm `last_message` (ChatMessageResource mới nhất) để widget hiển thị bản xem trước; không trả phiên khách vãng lai hay phiên người khác (`401` nếu chưa đăng nhập).
- FE: widget chatbot (Storefront) hiển thị stream dần, nút “Chuyển nhân viên”, banner trạng thái, tự làm mới khi chờ/đang hỗ trợ, gửi đánh giá hữu ích/chưa hữu ích, hiển thị tin nhân viên; lưu danh sách tối đa 20 phiên gần nhất trong `localStorage` (`mbike.chat.sessions`, phiên hiện tại vẫn ở `mbike.chat.session`), nút lịch sử trong header widget cho chọn lại đoạn chat cũ mà không xóa dữ liệu khi bấm tạo cuộc trò chuyện mới; khách đăng nhập còn thấy các phiên cũ của tài khoản từ API; trang test `/chat-test` giữ nguyên.

### 10.2. Chat với nhân viên

Tin nhắn realtime dùng WebSocket (Laravel Reverb hoặc Pusher). Các endpoint dưới đây phục vụ thao tác và lịch sử. Tất cả yêu cầu Bearer Sanctum của tài khoản nội bộ (`internal`); Staff chỉ dùng được queue/accept/messages/close, Manager/Admin dùng được tất cả.

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/chat/sessions` | Danh sách phiên cho console nhân viên, lọc `status`, kèm `messages` (mặc định `waiting_staff` + `with_staff`) | Staff, Manager, Admin |
| GET | `/internal/chat/sessions/{id}` | Chi tiết một phiên kèm `messages` (Staff chỉ xem phiên chờ hoặc phiên mình phụ trách) | Staff, Manager, Admin |
| GET | `/internal/chat/queue` | Hàng chờ phiên cần nhân viên (`status=waiting_staff`, sớm nhất trước, kèm `messages`) | Staff, Manager, Admin |
| POST | `/internal/chat/sessions/{id}/accept` | Nhận phiên chat (chỉ phiên `waiting_staff`) | Staff, Manager, Admin |
| POST | `/internal/chat/sessions/{id}/messages` | Gửi tin cho khách (`sender_type=staff`) | Staff, Manager, Admin |
| POST | `/internal/chat/sessions/{id}/close` | Kết thúc phiên (`status=closed`, `closed_at`) | Staff, Manager, Admin |
| GET | `/internal/chat/logs` | Lịch sử hội thoại (bot và nhân viên) kèm `messages`, lọc `status` | Manager, Admin |

**Đã triển khai ở P3 (29/12):**

- `queue`: phân trang (`per_page` mặc định 20, tối đa 100), nạp toàn bộ `messages` của từng phiên để Staff đọc trước khi nhận.
- `accept`: khóa dòng (`lockForUpdate`), chỉ chuyển `waiting_staff` → `with_staff`, gán `assigned_staff_id` = người nhận; trạng thái khác trả `409`.
- `messages`: phiên phải đang `with_staff` (chưa nhận/đã đóng trả `409`); chỉ nhân viên được gán hoặc Manager/Admin được gửi (người khác `403`); nội dung 1–2000 ký tự; trả `201` message `sender_type=staff`.
- `close`: chỉ áp dụng phiên `waiting_staff`/`with_staff` (phiên `bot`/đã đóng trả `409`); phiên đã gán cho nhân viên khác thì `403` (Manager/Admin đóng được); set `closed_at`.
- `logs`: lọc `?status=bot|waiting_staff|with_staff|closed`, phân trang, phiên mới nhất trước, kèm `messages` sắp theo thời gian.

**Đã triển khai ở P4 (02/01):**

- `GET /internal/chat/sessions`: phân trang (`per_page` ≤100), nạp `messages` sắp theo thời gian. Không truyền `status` → mặc định chỉ trả `waiting_staff` + `with_staff`, sắp phiên `waiting_staff` trước rồi mới nhất trước. Staff chỉ thấy phiên `waiting_staff` và phiên mình đã nhận (`assigned_staff_id`); Manager/Admin thấy tất cả theo bộ lọc.
- `GET /internal/chat/sessions/{id}`: trả chi tiết phiên kèm `messages`. Staff bị `403` nếu phiên không phải `waiting_staff` và không do mình phụ trách; Manager/Admin xem được mọi phiên.
- FE: console Staff tại `/staff/chat` (danh sách phiên + lọc trạng thái, nhận phiên, trả lời, đóng phiên, tự làm mới 5 giây); trang Manager “Chatbot & tri thức” tại `/manager/chat/knowledge` (CRUD tài liệu, reindex toàn bộ/theo nguồn/tài liệu), `/manager/chat/unanswered` (câu hỏi chưa trả lời/feedback chưa hữu ích) và `/manager/chat/logs` (lịch sử hội thoại).

### 10.3. Kho tri thức (Manager)

Yêu cầu Bearer Sanctum + `internal` + `role:manager|admin` (Staff bị `403`).

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/knowledge/documents` | Danh sách tài liệu tri thức (FAQ, chính sách, mô tả) | Manager, Admin |
| POST | `/internal/knowledge/documents` | Thêm tài liệu | Manager, Admin |
| PUT | `/internal/knowledge/documents/{id}` | Sửa tài liệu | Manager, Admin |
| DELETE | `/internal/knowledge/documents/{id}` | Xóa tài liệu | Manager, Admin |
| POST | `/internal/knowledge/reindex` | Tạo lại embedding (toàn bộ hoặc một tài liệu) | Manager, Admin |
| GET | `/internal/knowledge/unanswered` | Câu hỏi bot không trả lời được hoặc bị đánh giá sai | Manager, Admin |

**Đã triển khai ở P3 (29/12):**

- CRUD (`documents`): validate `title` (bắt buộc, ≤255), `source_type` (`product|faq|policy|manual`), `product_id` (bắt buộc khi `source_type=product`, phải tồn tại trong `products`), `content` (bắt buộc), `status` (`active|archived`, mặc định `active`); lưu `created_by`/`updated_by`. Danh sách lọc `?source_type=&status=&q=` (tìm trong title/content), phân trang (`per_page` ≤100), kèm `chunks_count`. PUT thay toàn bộ tài liệu; đổi sang nguồn khác `product` sẽ xóa `product_id`. DELETE xóa cứng tài liệu, chunk bị xóa theo nhờ FK cascade. **Không tự động embedding khi lưu** — gọi `reindex` riêng để tránh phụ thuộc `AI_API_KEY` lúc CRUD.
- Reindex: body tùy chọn `{ "document_id": 1, "source_type": "faq", "force": true }` (`force` mặc định `true`). Chỉ tài liệu `active` (tài liệu archived hoặc `document_id` không tồn tại trả `422`). Trả `data` gồm `documents_matched`, `documents_indexed`, `documents_skipped`, `chunks_created`, `chunks_embedded`. Nếu AI lỗi/thiếu key trả `502` kèm `message`, không ghi chunk dở dang (transaction trong `ChunkIndexer`).
- Unanswered: trả các tin `sender_type=bot` có `is_unanswered=true` hoặc `feedback=unhelpful`, mới nhất trước, phân trang, lọc `?feedback=unhelpful|helpful`; mỗi item gồm `id`, `session_id`, `question` (câu hỏi user gần nhất trước tin bot), `content`, `sources`, `feedback`, `is_unanswered`, `created_at`.

**Pipeline RAG (job nội bộ):** đồng bộ dữ liệu sản phẩm và tài liệu tri thức → chia đoạn (chunking) → tạo embedding → lưu `knowledge_chunks` (pgvector) → khi có câu hỏi: embedding câu hỏi → truy xuất top-k → ghép ngữ cảnh → gọi AI API.

- Lệnh đồng bộ (chạy qua `docker compose exec backend php artisan ...`):
  - `knowledge:sync-pages`: chuẩn hóa trang `pages` (hoặc file dự phòng) thành `knowledge_documents`.
  - `knowledge:sync-products {--force}`: sản phẩm `active` → `knowledge_documents` (`source_type=product`), sản phẩm ẩn/xóa → `archived`; chia đoạn + embedding `RETRIEVAL_DOCUMENT` (1536 chiều).
  - `knowledge:reindex {--source=product|faq|policy|manual} {--force}`: chia đoạn + embedding lại cho tài liệu đang `active`.
- Cấu hình `backend/.env`: `AI_API_KEY`, `AI_CHAT_MODEL=gemini-3.5-flash-lite`, `AI_EMBEDDING_MODEL=gemini-embedding-001`, `AI_EMBEDDING_DIMENSIONS=1536`, `AI_CHAT_TOP_K=5`, `AI_CHAT_MIN_SCORE=0.15`, `AI_CHAT_HISTORY_LIMIT=8`, `AI_EMBEDDING_BATCH_SIZE=12`, `AI_EMBEDDING_BATCH_DELAY_MS=20000` (free tier Gemini giới hạn token/phút nên batch nhỏ và nghỉ giữa các batch để tránh HTTP 429); các giới hạn tốc độ API chat `CHAT_RATE_LIMIT_SESSION_CREATE=20`, `CHAT_RATE_LIMIT_HANDOFF=20`, `CHAT_RATE_LIMIT_HISTORY=60`, `CHAT_RATE_LIMIT_MESSAGES=30`, `CHAT_RATE_LIMIT_STREAM=30`, `CHAT_RATE_LIMIT_FEEDBACK=30`, `CHAT_RATE_LIMIT_REINDEX=20`, `CHAT_RATE_LIMIT_INTERNAL=120`.
- Truy xuất dùng pgvector (`<=>` cosine, index HNSW) trên PostgreSQL; test SQLite dùng fallback cosine trong PHP.

---

## 11. Notification

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/notifications` | Thông báo của tôi | User |
| PATCH | `/notifications/{id}/read` | Đánh dấu đã đọc | User |
| POST | `/notifications/read-all` | Đọc tất cả | User |
| GET | `/internal/notifications` | Thông báo nội bộ: đơn mới, khiếu nại, leo thang, sắp hết hàng | Staff, Manager, Admin |
| PATCH | `/internal/notifications/{id}/read` | Đánh dấu đã đọc | Staff, Manager, Admin |
| POST | `/internal/notifications/read-all` | Đọc tất cả thông báo nội bộ | Staff, Manager, Admin |

**Mail tự động (queue, Mailtrap):** OTP quên mật khẩu, xác thực email, xác nhận đơn, đổi trạng thái đơn, hóa đơn/bill, cập nhật khiếu nại.

---

## 12. Statistics & Export

| Method | Endpoint | Mô tả | Quyền |
|---|---|---|---|
| GET | `/internal/stats/overview` | Tổng quan: Admin xem tài khoản và doanh thu; Manager xem kinh doanh; Staff xem giới hạn | Staff, Manager, Admin |
| GET | `/internal/stats/revenue?from=&to=&group=day\|month` | Doanh thu theo thời gian | Manager, Admin |
| GET | `/internal/stats/orders-by-status` | Số đơn theo trạng thái | Manager |
| GET | `/internal/stats/top-products` | Sản phẩm bán chạy | Manager |
| GET | `/internal/stats/channels` | So sánh doanh thu online và POS | Manager |
| GET | `/internal/stats/users-growth` | Khách hàng mới theo thời gian | Admin |
| GET | `/internal/exports/{type}?format=csv\|xlsx` | Xuất dữ liệu; `type` = orders, products, inventory, revenue (Manager, Admin) hoặc users (Admin) | Manager, Admin |

---

## 13. Tổng hợp quyền theo vai trò

| Vai trò | Module chính |
|---|---|
| **Guest** | Catalog (xem, tìm, lọc, so sánh), Chatbot, Content, giỏ hàng local |
| **User** | Xác thực + hồ sơ, Cart/Wishlist, Order, Payment, Review, Khiếu nại, Chat handoff, Notification |
| **Staff** | Xử lý đơn, POS, Inventory (nhập/xuất), Khiếu nại, Review reply, Chat với khách |
| **Manager** | Tất cả quyền Staff + CRUD sản phẩm/danh mục/thương hiệu, coupon/banner/nội dung, duyệt hoàn tiền/đơn đặc biệt/hủy bill/điều chỉnh kho, quản lý Staff, kho tri thức chatbot, thống kê kinh doanh |
| **Admin** | Quản lý tài khoản (Manager, Staff, khách hàng), báo cáo vi phạm, audit log, thống kê tài khoản và xuất dữ liệu |

---

## 14. Ưu tiên triển khai (hạn 11/01/2027)

**Bắt buộc (MVP)**
- Account: đăng ký/đăng nhập, social login, OTP quên mật khẩu, đăng nhập nội bộ, quản lý tài khoản nội bộ
- Catalog: danh sách, chi tiết, tìm kiếm, lọc; CRUD sản phẩm/danh mục (Manager)
- Cart, Order, Payment (Stripe + COD), xử lý đơn nội bộ
- Notification: mail OTP và xác nhận đơn
- Chatbot RAG cơ bản (hỏi đáp + kho tri thức)

**Nên có**
- Khiếu nại, Review, Wishlist, Coupon
- Inventory (nhập/xuất, duyệt điều chỉnh)
- POS bản cơ bản (chọn sản phẩm, thanh toán, xuất bill, trừ kho)
- Thống kê, xuất dữ liệu, audit log, báo cáo vi phạm

**Để sau nếu còn thời gian**
- Chat realtime với Staff, so sánh sản phẩm
- Hoàn tiền tự động
- POS nâng cao (ca bán, báo cáo cuối ca, in bill nhiệt)

---

## 15. Gợi ý thứ tự làm và phân công

| Giai đoạn | Việc | Ghi chú |
|---|---|---|
| 1 | Khởi tạo project, database, RBAC (Admin/Manager/Staff), Account Service | Mọi module khác phụ thuộc phần này |
| 2 | Catalog + import dữ liệu cào + seed | Dữ liệu này dùng cho cả RAG |
| 3 | Cart, Order, Payment (Stripe webhook) | Chốt luồng trạng thái đơn trước khi code |
| 4 | Xử lý đơn nội bộ, Inventory, Notification (mail) | Kiểm tra quy tắc giữ/trừ/hoàn kho |
| 5 | Chatbot RAG, Review, Khiếu nại | Chatbot có thể làm song song từ giai đoạn 2 |
| 6 | POS, thống kê, xuất dữ liệu, audit log | Tái dùng module Order/Payment/Inventory |
| 7 | Kiểm thử, hoàn thiện báo cáo PDF | Dùng tài liệu này làm phụ lục API |
