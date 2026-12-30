# ERD: Shop bán xe đạp

Tài liệu đi kèm `bike-shop-system-design.md` và `bike-shop-api-modules.md`. CSDL: PostgreSQL (+ pgvector cho RAG), backend Laravel.

> **Cách xem sơ đồ:** các sơ đồ viết bằng Mermaid `erDiagram`. Xem được trên GitHub/GitLab, VS Code (extension Markdown Preview Mermaid Support), hoặc dán từng khối vào [mermaid.live](https://mermaid.live).

---

## 1. Quy ước chung

| Mục | Quy ước |
|---|---|
| Tên bảng/cột | `snake_case`, tên bảng số nhiều (`orders`, `order_items`) |
| Khóa chính | `id bigint` (auto increment), trừ bảng ghi chú riêng |
| Tiền tệ | Lưu bằng **`bigint` theo đơn vị đồng** (VND không có số lẻ), không dùng float |
| Thời gian | `timestamp` (lưu UTC), cột `created_at`, `updated_at` ở hầu hết bảng |
| Xóa mềm | Cột `deleted_at` cho `users`, `products`, `product_variants`, `categories`, `brands` |
| Trạng thái | `varchar` + CHECK constraint (hoặc enum của ứng dụng), xem mục 4 |
| Ảnh chụp dữ liệu (snapshot) | Đơn hàng lưu lại tên, SKU, giá tại thời điểm mua để không bị ảnh hưởng khi sản phẩm đổi giá |
| Kiểu `jsonb` | Dùng cho dữ liệu linh hoạt: thông số kỹ thuật, payload webhook, nguồn trích dẫn của chatbot |
| Phân quyền | Dùng `spatie/laravel-permission` (bảng `roles`, `permissions`, `model_has_roles`, `role_has_permissions`) |
| Token đăng nhập | Bảng `personal_access_tokens` của Laravel Sanctum (không vẽ trong sơ đồ) |

**Vai trò (`roles.name`):** `admin`, `manager`, `staff`, `customer`. Mỗi người dùng có **đúng một** vai trò (ứng dụng kiểm soát).

---

## 2. Sơ đồ tổng quan (chỉ quan hệ giữa các bảng chính)

```mermaid
erDiagram
  users ||--o{ addresses : "có"
  users ||--o| carts : "có giỏ"
  users ||--o{ orders : "đặt hàng"
  users ||--o{ reviews : "viết"
  users ||--o{ complaints : "gửi"
  users ||--o{ chat_sessions : "chat"
  users ||--o{ notifications : "nhận"
  users ||--o{ pos_shifts : "mở ca (Staff)"
  categories ||--o{ products : "chứa"
  brands ||--o{ products : "của hãng"
  products ||--o{ product_variants : "có biến thể"
  product_variants ||--|| inventories : "tồn kho"
  product_variants ||--o{ inventory_movements : "biến động kho"
  product_variants ||--o{ cart_items : "trong giỏ"
  product_variants ||--o{ order_items : "được bán"
  carts ||--o{ cart_items : "gồm"
  orders ||--o{ order_items : "gồm"
  orders ||--o{ payments : "thanh toán"
  payments ||--o{ refunds : "hoàn tiền"
  orders ||--o| invoices : "xuất hóa đơn"
  orders ||--o{ order_requests : "yêu cầu hủy/trả"
  coupons |o--o{ orders : "áp dụng"
  order_items ||--o| reviews : "đánh giá"
  orders ||--o{ complaints : "khiếu nại"
  pos_shifts ||--o{ pos_carts : "gồm"
  pos_carts |o--o| orders : "chốt thành đơn"
  chat_sessions ||--o{ chat_messages : "gồm"
  knowledge_documents ||--o{ knowledge_chunks : "chia đoạn"
```

---

## 3. ERD chi tiết theo module

### 3.1. Account Service

```mermaid
erDiagram
  users ||--o| staff_profiles : "hồ sơ nhân viên"
  users |o--o{ staff_profiles : "quản lý trực tiếp"
  users ||--o{ social_accounts : "liên kết MXH"
  users ||--o{ password_otps : "OTP quên mật khẩu"
  users ||--o{ addresses : "sổ địa chỉ"
  users ||--o{ audit_logs : "thực hiện"
  users ||--o{ model_has_roles : "được gán"
  roles ||--o{ model_has_roles : "gán cho"
  roles ||--o{ role_has_permissions : "có quyền"
  permissions ||--o{ role_has_permissions : "thuộc vai trò"

  users {
    bigint id PK
    varchar username UK "chỉ tài khoản nội bộ: ad001, mg001, st001"
    varchar email UK "khách hàng; có thể null với tài khoản nội bộ"
    varchar password "băm bcrypt hoặc argon2; null nếu chỉ dùng MXH"
    varchar full_name
    varchar phone
    varchar avatar_url
    varchar status "active, locked, pending_verification"
    boolean must_change_password "bắt buộc đổi ở lần đăng nhập đầu"
    smallint failed_login_count
    timestamp locked_until
    timestamp email_verified_at
    timestamp last_login_at
    timestamp deleted_at "xóa mềm"
    timestamp created_at
    timestamp updated_at
  }
  staff_profiles {
    bigint user_id PK, FK "trùng users.id"
    bigint manager_id FK "Manager quản lý trực tiếp; null với Manager"
    bigint created_by FK "người tạo tài khoản"
    timestamp created_at
  }
  social_accounts {
    bigint id PK
    bigint user_id FK
    varchar provider "google, facebook"
    varchar provider_user_id UK "unique cùng provider"
    timestamp created_at
  }
  password_otps {
    bigint id PK
    bigint user_id FK
    varchar otp_hash "không lưu OTP dạng thô"
    smallint attempts
    timestamp expires_at
    timestamp used_at
    timestamp created_at
  }
  addresses {
    bigint id PK
    bigint user_id FK
    varchar receiver_name
    varchar receiver_phone
    varchar province
    varchar district
    varchar ward
    varchar street
    boolean is_default
    timestamp created_at
  }
  audit_logs {
    bigint id PK
    bigint actor_id FK "người thao tác"
    varchar action "login, create_staff, reset_password, lock_user..."
    varchar target_type
    bigint target_id
    jsonb old_values
    jsonb new_values
    varchar ip_address
    varchar user_agent
    timestamp created_at
  }
  roles {
    bigint id PK
    varchar name UK "admin, manager, staff, customer"
    varchar guard_name
  }
  permissions {
    bigint id PK
    varchar name UK
    varchar guard_name
  }
  role_has_permissions {
    bigint role_id PK, FK
    bigint permission_id PK, FK
  }
  model_has_roles {
    bigint role_id PK, FK
    varchar model_type PK
    bigint model_id PK, FK "users.id"
  }
```

**Ràng buộc và ghi chú**
- `users.username` và `users.email`: **unique có điều kiện** (partial unique index, chỉ khi khác null).
- Tài khoản nội bộ bắt buộc có `username`; khách hàng bắt buộc có `email` hoặc ít nhất một dòng `social_accounts`.
- `social_accounts`: unique `(provider, provider_user_id)`.
- `staff_profiles.manager_id` chỉ trỏ tới user có vai trò `manager`; Manager (và Admin) có `manager_id = null`.
- Quy tắc cấp bậc (người thao tác phải cao hơn đối tượng) kiểm soát bằng Policy/middleware, không bằng ràng buộc CSDL.
- Không tái sử dụng `username` của tài khoản đã xóa mềm (giữ nguyên dòng, giữ unique).
- `audit_logs` chỉ ghi thêm (append-only), không cho sửa/xóa.

---

### 3.2. Catalog

```mermaid
erDiagram
  categories |o--o{ categories : "danh mục cha"
  categories ||--o{ products : "chứa"
  brands ||--o{ products : "của hãng"
  products ||--o{ product_variants : "có biến thể"
  products ||--o{ product_images : "ảnh"
  product_variants |o--o{ product_images : "ảnh riêng biến thể"

  categories {
    bigint id PK
    bigint parent_id FK "null nếu là danh mục gốc"
    varchar name
    varchar slug UK
    text description
    varchar image_url
    int sort_order
    boolean is_active
    timestamp deleted_at
    timestamp created_at
    timestamp updated_at
  }
  brands {
    bigint id PK
    varchar name UK
    varchar slug UK
    varchar logo_url
    text description
    timestamp deleted_at
    timestamp created_at
    timestamp updated_at
  }
  products {
    bigint id PK
    bigint category_id FK
    bigint brand_id FK
    varchar name
    varchar slug UK
    text description
    jsonb specs "thông số: khung, bộ truyền động, phanh, trọng lượng..."
    varchar bike_type "road, mtb, touring, folding, kids..."
    bigint base_price "giá hiển thị tối thiểu"
    varchar status "active, hidden"
    boolean is_featured
    numeric avg_rating "cập nhật khi có đánh giá"
    int review_count
    varchar source_url "nguồn dữ liệu cào"
    bigint created_by FK
    timestamp deleted_at
    timestamp created_at
    timestamp updated_at
  }
  product_variants {
    bigint id PK
    bigint product_id FK
    varchar sku UK
    varchar frame_size "S, M, L, XL"
    varchar color
    bigint price
    bigint sale_price "null nếu không giảm"
    boolean is_active
    timestamp deleted_at
    timestamp created_at
    timestamp updated_at
  }
  product_images {
    bigint id PK
    bigint product_id FK
    bigint variant_id FK "null nếu là ảnh chung"
    varchar url
    boolean is_primary
    int sort_order
  }
```

**Ràng buộc và ghi chú**
- `products.slug`, `product_variants.sku`, `categories.slug`: unique.
- CHECK: `price >= 0`, `sale_price IS NULL OR sale_price <= price`.
- Không cho xóa danh mục/thương hiệu còn sản phẩm (FK `RESTRICT`).
- `product_images` xóa theo sản phẩm (`ON DELETE CASCADE`).
- Tìm kiếm: index `GIN` trên `to_tsvector` hoặc `pg_trgm` cho `products.name`; index `GIN` cho `products.specs` nếu lọc theo thông số.

---

### 3.3. Cart & Wishlist

```mermaid
erDiagram
  users ||--o| carts : "có giỏ"
  carts ||--o{ cart_items : "gồm"
  product_variants ||--o{ cart_items : "trong giỏ"
  coupons |o--o{ carts : "mã đang áp"
  users ||--o{ wishlists : "yêu thích"
  products ||--o{ wishlists : "được thích"

  carts {
    bigint id PK
    bigint user_id FK, UK "mỗi khách một giỏ"
    bigint coupon_id FK
    timestamp created_at
    timestamp updated_at
  }
  cart_items {
    bigint id PK
    bigint cart_id FK
    bigint variant_id FK
    int quantity
    timestamp created_at
    timestamp updated_at
  }
  wishlists {
    bigint user_id PK, FK
    bigint product_id PK, FK
    timestamp created_at
  }
```

**Ràng buộc và ghi chú**
- `cart_items`: unique `(cart_id, variant_id)`, CHECK `quantity > 0`.
- Giỏ của khách vãng lai lưu ở frontend; khi đăng nhập gọi `/cart/merge` để gộp vào `cart_items`.
- Đơn giá **không lưu** trong giỏ; luôn lấy giá hiện hành từ `product_variants` khi tính tiền.

---

### 3.4. Order, Payment & Billing

```mermaid
erDiagram
  users |o--o{ orders : "khách đặt"
  users |o--o{ orders : "nhân viên bán POS"
  coupons |o--o{ orders : "áp dụng"
  orders ||--o{ order_items : "gồm"
  product_variants ||--o{ order_items : "được bán"
  orders ||--o{ order_status_histories : "lịch sử trạng thái"
  orders ||--o{ order_requests : "yêu cầu hủy, trả, void"
  orders ||--o{ payments : "thanh toán"
  payments ||--o{ refunds : "hoàn tiền"
  orders ||--o| invoices : "hóa đơn"

  orders {
    bigint id PK
    varchar order_code UK "mã hiển thị cho khách"
    varchar channel "online, pos"
    bigint user_id FK "null với khách vãng lai ở POS"
    bigint created_by FK "nhân viên tạo đơn POS"
    varchar status "xem mục 4"
    varchar payment_status "unpaid, paid, failed, refunded"
    varchar payment_method "cod, stripe, cash"
    varchar receiver_name
    varchar receiver_phone
    text shipping_address "snapshot địa chỉ giao"
    bigint subtotal
    bigint shipping_fee
    bigint discount_total
    bigint grand_total
    bigint coupon_id FK
    varchar coupon_code "snapshot"
    varchar carrier
    varchar tracking_code
    text note
    bigint confirmed_by FK
    timestamp confirmed_at
    text cancel_reason
    bigint escalated_to FK "Manager khi Staff leo thang"
    timestamp created_at
    timestamp updated_at
  }
  order_items {
    bigint id PK
    bigint order_id FK
    bigint variant_id FK
    varchar product_name "snapshot"
    varchar variant_label "snapshot: size, màu"
    varchar sku "snapshot"
    bigint unit_price "snapshot"
    int quantity
    bigint line_total
  }
  order_status_histories {
    bigint id PK
    bigint order_id FK
    varchar from_status
    varchar to_status
    bigint actor_id FK "người chuyển trạng thái"
    text note
    timestamp created_at
  }
  order_requests {
    bigint id PK
    bigint order_id FK
    bigint requested_by FK
    varchar type "cancel, return, refund, pos_void"
    text reason
    varchar status "pending, approved, rejected"
    bigint decided_by FK "Manager duyệt"
    text decision_note
    timestamp decided_at
    timestamp created_at
  }
  payments {
    bigint id PK
    bigint order_id FK
    varchar method "cod, stripe, cash"
    varchar provider "stripe; null với tiền mặt/COD"
    varchar provider_ref "payment_intent_id"
    bigint amount
    varchar currency "VND"
    varchar status "pending, succeeded, failed, refunded, partially_refunded"
    timestamp paid_at
    jsonb raw_payload
    timestamp created_at
  }
  refunds {
    bigint id PK
    bigint payment_id FK
    bigint order_id FK
    bigint amount
    text reason
    varchar status "pending, processing, succeeded, failed"
    varchar provider_ref
    text error_message "thông tin lỗi Stripe đã rút gọn"
    timestamp first_attempt_at "lần gọi Stripe đầu; kiểm tra cửa sổ idempotency 24 giờ"
    boolean stripe_metadata_enabled "metadata refund_id tồn tại trên Stripe"
    bigint requested_by FK
    bigint approved_by FK "Manager"
    timestamp created_at
    timestamp processed_at
  }
  invoices {
    bigint id PK
    varchar invoice_no UK
    bigint order_id FK, UK "mỗi đơn một hóa đơn"
    bigint issued_by FK
    bigint total
    varchar pdf_path
    timestamp issued_at
  }
  stripe_webhook_events {
    bigint id PK
    varchar event_id UK "chống xử lý trùng"
    varchar type
    jsonb payload
    timestamp processed_at
    timestamp created_at
  }
```

> `stripe_webhook_events` không có quan hệ FK; dùng để idempotency khi Stripe gửi lại sự kiện.

**Ràng buộc và ghi chú**
- `orders.order_code` unique. CHECK: `grand_total = subtotal + shipping_fee - discount_total`.
- CHECK: `channel IN ('online','pos')`. Đơn `online` bắt buộc có `user_id`; đơn `pos` bắt buộc có `created_by`.
- `order_items` lưu **snapshot** tên, SKU, đơn giá; không join lại giá hiện tại khi xem đơn cũ.
- `payments`: unique `(provider, provider_ref)` khi `provider` khác null. Một đơn có thể có nhiều dòng `payments` (thanh toán lại sau khi thất bại).
- `order_requests.type = 'pos_void'` dùng cho hủy/hoàn bill POS, Manager duyệt.
- Sửa đơn (SĐT, địa chỉ, phương thức thanh toán) chỉ cho phép khi `status = 'pending'`; kiểm soát ở tầng ứng dụng.
- Mọi lần đổi `status` ghi một dòng `order_status_histories` trong cùng transaction.
- FK từ `orders`/`payments`/`invoices` dùng `ON DELETE RESTRICT`; không xóa cứng dữ liệu giao dịch.

---

### 3.5. POS (bán tại quầy)

```mermaid
erDiagram
  users ||--o{ pos_shifts : "Staff mở ca"
  pos_shifts ||--o{ pos_carts : "gồm"
  users ||--o{ pos_carts : "Staff bán"
  users |o--o{ pos_carts : "khách (nếu có)"
  coupons |o--o{ pos_carts : "mã áp dụng"
  pos_carts ||--o{ pos_cart_items : "gồm"
  product_variants ||--o{ pos_cart_items : "được chọn"
  pos_carts |o--o| orders : "chốt thành đơn"

  pos_shifts {
    bigint id PK
    bigint staff_id FK
    timestamp opened_at
    timestamp closed_at
    bigint opening_cash
    bigint closing_cash
    bigint expected_cash "tính từ các bill tiền mặt"
    varchar status "open, closed"
  }
  pos_carts {
    bigint id PK
    bigint staff_id FK
    bigint shift_id FK "tùy chọn"
    bigint customer_id FK "null nếu khách vãng lai"
    varchar customer_phone
    bigint coupon_id FK
    bigint discount_amount "giảm giá tại quầy"
    bigint discount_approved_by FK "Manager nếu vượt hạn mức"
    varchar status "open, paid, cancelled"
    bigint order_id FK, UK "có khi đã thanh toán"
    timestamp created_at
    timestamp updated_at
  }
  pos_cart_items {
    bigint id PK
    bigint pos_cart_id FK
    bigint variant_id FK
    bigint unit_price
    int quantity
  }
```

**Ràng buộc và ghi chú**
- Giỏ POS tách khỏi `carts` của khách vì chủ giỏ là Staff và có vòng đời ngắn (mở, chốt hoặc hủy).
- Khi `checkout`: tạo `orders` (`channel = 'pos'`, trạng thái đi thẳng đến `completed`), `order_items`, `payments`, `invoices`, trừ kho trong **một transaction**, rồi gán `pos_carts.order_id`.
- `pos_cart_items`: unique `(pos_cart_id, variant_id)`, CHECK `quantity > 0`.
- Hạn mức giảm giá cấu hình ở tầng ứng dụng; vượt hạn mức phải có `discount_approved_by`.
- `pos_shifts` và `pos_carts.shift_id` là phần nâng cao; có thể bỏ qua ở bản MVP.

---

### 3.6. Inventory

```mermaid
erDiagram
  product_variants ||--|| inventories : "tồn kho hiện tại"
  product_variants ||--o{ inventory_movements : "biến động"
  product_variants ||--o{ stock_document_items : "trong phiếu"
  product_variants ||--o{ inventory_adjustments : "điều chỉnh"
  stock_documents ||--o{ stock_document_items : "gồm"
  users ||--o{ stock_documents : "Staff lập phiếu"
  users ||--o{ inventory_adjustments : "Staff yêu cầu"

  inventories {
    bigint variant_id PK, FK
    int quantity_on_hand "tồn thực tế"
    int quantity_reserved "đang giữ cho đơn chưa xác nhận"
    int reorder_level "ngưỡng cảnh báo sắp hết"
    timestamp updated_at
  }
  inventory_movements {
    bigint id PK
    bigint variant_id FK
    varchar type "receipt, issue, adjustment, reserve, release, sale, return"
    int quantity_change "âm hoặc dương"
    int quantity_before
    int quantity_after
    varchar reference_type "orders, stock_documents, inventory_adjustments"
    bigint reference_id
    text note
    bigint created_by FK
    timestamp created_at
  }
  stock_documents {
    bigint id PK
    varchar doc_no UK
    varchar type "receipt, issue"
    varchar partner_or_reason "nhà cung cấp hoặc lý do xuất"
    text note
    bigint created_by FK
    timestamp created_at
  }
  stock_document_items {
    bigint id PK
    bigint document_id FK
    bigint variant_id FK
    int quantity
    bigint unit_cost
  }
  inventory_adjustments {
    bigint id PK
    bigint variant_id FK
    int quantity_change
    text reason "kiểm kê, hao hụt, hư hỏng"
    varchar status "pending, approved, rejected"
    bigint requested_by FK "Staff"
    bigint approved_by FK "Manager"
    timestamp decided_at
    timestamp created_at
  }
```

**Ràng buộc và ghi chú**
- `inventories`: CHECK `quantity_on_hand >= 0`, `quantity_reserved >= 0`, `quantity_reserved <= quantity_on_hand`. Số lượng có thể bán = `on_hand - reserved`.
- **Quy tắc kho:** đặt đơn → tăng `reserved` (movement `reserve`); xác nhận → giảm `on_hand` và `reserved` (`sale`); hủy/từ chối → giảm `reserved` (`release`); trả hàng → tăng `on_hand` (`return`).
- Mọi thay đổi `inventories` phải ghi một dòng `inventory_movements` trong cùng transaction, dùng `SELECT ... FOR UPDATE` trên dòng `inventories` để tránh bán trùng.
- `inventory_adjustments`: Staff tạo `pending`; chỉ khi Manager duyệt mới áp dụng vào `inventories` và ghi movement `adjustment`.
- `inventory_movements` chỉ ghi thêm (append-only).

---

### 3.7. Review, Khiếu nại & Báo cáo vi phạm

```mermaid
erDiagram
  users ||--o{ reviews : "viết"
  products ||--o{ reviews : "được đánh giá"
  order_items ||--o| reviews : "một lần mua một đánh giá"
  reviews ||--o{ review_replies : "phản hồi"
  users ||--o{ review_replies : "Staff trả lời"
  users ||--o{ complaints : "gửi"
  orders ||--o{ complaints : "liên quan"
  complaints ||--o{ complaint_messages : "trao đổi"
  complaints ||--o{ complaint_actions : "lịch sử xử lý"
  users ||--o{ reports : "người báo cáo"
  users |o--o{ reports : "đối tượng bị báo cáo"
  reports ||--o{ report_actions : "lịch sử xử lý"

  reviews {
    bigint id PK
    bigint product_id FK
    bigint user_id FK
    bigint order_item_id FK, UK "chứng minh đã mua"
    smallint rating "1 đến 5"
    text comment
    boolean is_visible
    bigint hidden_by FK "Manager"
    timestamp created_at
    timestamp updated_at
  }
  review_replies {
    bigint id PK
    bigint review_id FK
    bigint staff_id FK
    text content
    timestamp created_at
  }
  complaints {
    bigint id PK
    varchar code UK
    bigint user_id FK
    bigint order_id FK
    varchar subject
    text description
    jsonb attachments "đường dẫn ảnh minh chứng"
    varchar status "new, received, processing, resolved, rejected, escalated"
    bigint assigned_to FK "Staff"
    bigint escalated_to FK "Manager"
    text resolution
    bigint resolved_by FK
    timestamp resolved_at
    timestamp created_at
    timestamp updated_at
  }
  complaint_messages {
    bigint id PK
    bigint complaint_id FK
    bigint sender_id FK
    text content
    jsonb attachments
    timestamp created_at
  }
  complaint_actions {
    bigint id PK
    bigint complaint_id FK
    bigint actor_id FK
    varchar action "assign, status_change, escalate, resolve"
    varchar from_status
    varchar to_status
    text note
    timestamp created_at
  }
  reports {
    bigint id PK
    bigint reporter_id FK
    bigint target_user_id FK "tài khoản bị báo cáo"
    varchar target_type "user, review, chat_message, staff"
    bigint target_id
    varchar reason "gian lận, spam, xúc phạm, vi phạm nội quy"
    text description
    varchar status "new, received, processing, resolved, rejected"
    bigint assigned_to FK "Admin"
    bigint resolved_by FK
    text resolution "cảnh cáo, khóa, xóa, từ chối"
    timestamp resolved_at
    timestamp created_at
  }
  report_actions {
    bigint id PK
    bigint report_id FK
    bigint actor_id FK
    varchar action
    varchar from_status
    varchar to_status
    text note
    timestamp created_at
  }
```

**Ràng buộc và ghi chú**
- `reviews`: CHECK `rating BETWEEN 1 AND 5`; unique `order_item_id`; chỉ cho tạo khi đơn tương ứng ở `delivered` hoặc `completed` (kiểm tra ở tầng ứng dụng).
- Khi thêm/sửa/ẩn đánh giá, cập nhật lại `products.avg_rating` và `products.review_count`.
- **Phân biệt:** `complaints` là khiếu nại nghiệp vụ (đơn hàng, hoàn tiền) do Staff/Manager xử lý; `reports` là báo cáo vi phạm tài khoản do Admin xử lý.
- **Leo thang:** Staff → Manager ghi `complaints.escalated_to` và một dòng `complaint_actions`; Manager chuyển vụ việc vi phạm tài khoản lên Admin bằng cách tạo `reports`.
- `complaint_actions`, `report_actions`: chỉ ghi thêm.

---

### 3.8. Promotion & Content

```mermaid
erDiagram
  coupons ||--o{ coupon_usages : "được dùng"
  users ||--o{ coupon_usages : "người dùng"
  orders ||--o| coupon_usages : "đơn áp mã"

  coupons {
    bigint id PK
    varchar code UK
    varchar type "percent, fixed"
    bigint value "phần trăm hoặc số tiền"
    bigint min_order_value
    bigint max_discount "trần giảm khi type = percent"
    int usage_limit "tổng lượt, null nếu không giới hạn"
    int per_user_limit
    int used_count
    timestamp starts_at
    timestamp ends_at
    boolean is_active
    bigint created_by FK "Manager"
    timestamp created_at
    timestamp updated_at
  }
  coupon_usages {
    bigint id PK
    bigint coupon_id FK
    bigint user_id FK
    bigint order_id FK, UK
    bigint discount_amount
    timestamp used_at
  }
  banners {
    bigint id PK
    varchar title
    varchar image_url
    varchar link_url
    varchar position "home_hero, home_mid..."
    int sort_order
    timestamp starts_at
    timestamp ends_at
    boolean is_active
  }
  pages {
    bigint id PK
    varchar slug UK "faq, warranty, return-policy, about"
    varchar title
    text content
    boolean is_published
    bigint updated_by FK
    timestamp updated_at
  }
  contact_messages {
    bigint id PK
    varchar name
    varchar email
    varchar phone
    text message
    varchar status "new, handled"
    timestamp created_at
  }
```

**Ràng buộc và ghi chú**
- `coupons.code` unique (không phân biệt hoa thường: lưu chữ hoa hoặc dùng `citext`).
- CHECK: `type IN ('percent','fixed')`; với `percent` thì `value BETWEEN 1 AND 100`; `ends_at > starts_at`.
- Kiểm tra mã khi áp: còn hạn, đủ `min_order_value`, `used_count < usage_limit`, số lần user đã dùng `< per_user_limit`.
- Khi đơn bị hủy/từ chối, hoàn lại lượt dùng (xóa dòng `coupon_usages`, giảm `used_count`).
- `pages` chứa nội dung chính sách/FAQ; nên đồng bộ vào kho tri thức chatbot (`knowledge_documents`).

---

### 3.9. Chatbot / RAG & Notification

```mermaid
erDiagram
  users |o--o{ chat_sessions : "khách chat"
  users |o--o{ chat_sessions : "Staff tiếp nhận"
  chat_sessions ||--o{ chat_messages : "gồm"
  users |o--o{ chat_messages : "người gửi"
  products |o--o{ knowledge_documents : "nguồn sản phẩm"
  knowledge_documents ||--o{ knowledge_chunks : "chia đoạn"
  users ||--o{ notifications : "nhận"

  chat_sessions {
    bigint id PK
    bigint user_id FK "null nếu khách vãng lai"
    varchar guest_token UK "định danh phiên vãng lai"
    varchar status "bot, waiting_staff, with_staff, closed"
    bigint assigned_staff_id FK
    varchar handoff_reason
    timestamp handoff_at
    timestamp closed_at
    timestamp created_at
  }
  chat_messages {
    bigint id PK
    bigint session_id FK
    varchar sender_type "user, bot, staff"
    bigint sender_id FK "null nếu là bot hoặc khách vãng lai"
    text content
    jsonb sources "danh sách chunk_id đã dùng để trả lời"
    varchar feedback "helpful, unhelpful"
    boolean is_unanswered "bot không trả lời được"
    timestamp created_at
  }
  knowledge_documents {
    bigint id PK
    varchar title
    varchar source_type "product, faq, policy, manual"
    bigint product_id FK "khi source_type = product"
    text content
    varchar status "active, archived"
    bigint created_by FK
    bigint updated_by FK
    timestamp created_at
    timestamp updated_at
  }
  knowledge_chunks {
    bigint id PK
    bigint document_id FK
    int chunk_index
    text content
    int token_count
    vector embedding "vector(1536): gemini-embedding-001, output_dimensionality=1536"
    jsonb metadata "tên sản phẩm, giá, danh mục..."
    timestamp created_at
  }
  notifications {
    uuid id PK
    bigint user_id FK
    varchar type "order_status, complaint_update, escalation, low_stock..."
    varchar title
    text body
    jsonb data "id đơn, id khiếu nại để điều hướng"
    timestamp read_at
    timestamp created_at
  }
```

**Ràng buộc và ghi chú**
- `knowledge_chunks.embedding`: kiểu `vector(1536)` của extension **pgvector** (`CREATE EXTENSION vector`). **Đã chốt:** dùng Gemini API (Google AI Studio, free tier) với model `gemini-embedding-001`, đặt `outputDimensionality=1536` — hỗ trợ 128–3072, khuyến nghị 768/1536/3072. `N` phải khớp số chiều của mô hình embedding đang dùng (đổi mô hình thì phải re-embed toàn bộ).
- Index tìm kiếm tương tự: `CREATE INDEX ... USING hnsw (embedding vector_cosine_ops)`.
- Khi sản phẩm hoặc nội dung chính sách thay đổi: cập nhật `knowledge_documents`, xóa và tạo lại các `knowledge_chunks` của tài liệu đó (reindex).
- `chat_messages.sources` là danh sách `knowledge_chunks.id`, không phải FK, để giữ được lịch sử dù chunk bị tạo lại.
- `chat_messages.is_unanswered = true` là nguồn dữ liệu cho màn hình "câu hỏi bot chưa trả lời được" của Manager.
- Bảng `notifications` dùng chung cấu trúc thông báo của Laravel; có thể thay bằng `Notifiable` mặc định (`notifications` với `notifiable_type`, `notifiable_id`).

---

## 4. Từ điển trạng thái (enum)

| Bảng.cột | Giá trị |
|---|---|
| `users.status` | `active`, `locked`, `pending_verification` |
| `products.status` | `active`, `hidden` |
| `orders.channel` | `online`, `pos` |
| `orders.status` | `pending` (chờ xác nhận), `confirmed`, `packing`, `shipping`, `delivered`, `completed`, `rejected`, `cancelled`, `returned` |
| `orders.payment_status` | `unpaid`, `paid`, `failed`, `refunded` |
| `orders.payment_method` / `payments.method` | `cod`, `stripe`, `cash` |
| `payments.status` | `pending`, `succeeded`, `failed`, `refunded`, `partially_refunded` |
| `refunds.status` | `pending`, `processing`, `succeeded`, `failed` |
| `order_requests.type` | `cancel`, `return`, `refund`, `pos_void` |
| `order_requests.status`, `inventory_adjustments.status` | `pending`, `approved`, `rejected` |
| `complaints.status` | `new`, `received`, `processing`, `resolved`, `rejected`, `escalated` |
| `reports.status` | `new`, `received`, `processing`, `resolved`, `rejected` |
| `inventory_movements.type` | `receipt`, `issue`, `adjustment`, `reserve`, `release`, `sale`, `return` |
| `stock_documents.type` | `receipt`, `issue` |
| `coupons.type` | `percent`, `fixed` |
| `pos_shifts.status` | `open`, `closed` |
| `pos_carts.status` | `open`, `paid`, `cancelled` |
| `chat_sessions.status` | `bot`, `waiting_staff`, `with_staff`, `closed` |
| `chat_messages.sender_type` | `user`, `bot`, `staff` |
| `knowledge_documents.source_type` | `product`, `faq`, `policy`, `manual` |

**Luồng trạng thái đơn:**
`pending → confirmed → packing → shipping → delivered → completed`
Nhánh phụ: `pending → rejected`, `pending|confirmed → cancelled`, `delivered|completed → returned` (Manager duyệt yêu cầu trả hàng). Đơn POS đi thẳng `completed` sau khi thanh toán.

---

## 5. Index và ràng buộc đề xuất

| Bảng | Index / ràng buộc | Mục đích |
|---|---|---|
| `users` | Partial unique `username WHERE username IS NOT NULL`; partial unique `email WHERE email IS NOT NULL` | Hai kiểu đăng nhập cùng tồn tại |
| `products` | `(category_id, brand_id, status)`; GIN `to_tsvector` / `pg_trgm` trên `name` | Lọc và tìm kiếm |
| `product_variants` | `(product_id)`; unique `sku` | Tra biến thể |
| `orders` | `(user_id, created_at DESC)`; `(status, created_at)`; `(channel, created_at)` | Lịch sử đơn, hàng chờ xử lý, báo cáo theo kênh |
| `order_items` | `(order_id)`; `(variant_id)` | Chi tiết đơn, thống kê bán chạy |
| `payments` | Unique `(provider, provider_ref)` | Chống trùng giao dịch Stripe |
| `stripe_webhook_events` | Unique `event_id` | Idempotency webhook |
| `inventory_movements` | `(variant_id, created_at DESC)` | Xem lịch sử kho |
| `reviews` | Unique `(order_item_id)`; `(product_id, is_visible, created_at)` | Một lần mua một đánh giá |
| `complaints` | `(status, assigned_to)`; `(user_id)` | Hàng chờ xử lý |
| `chat_messages` | `(session_id, created_at)`; partial `WHERE is_unanswered` | Lịch sử và câu hỏi chưa trả lời |
| `knowledge_chunks` | HNSW `embedding vector_cosine_ops`; `(document_id)` | Truy xuất RAG |
| `notifications` | `(user_id, read_at)` | Đếm chưa đọc |
| `audit_logs` | `(actor_id, created_at DESC)`; `(target_type, target_id)` | Tra cứu nhật ký |

**Chính sách khóa ngoại:** dữ liệu giao dịch (`orders`, `payments`, `invoices`, `refunds`) dùng `RESTRICT`; dữ liệu phụ thuộc thuần túy (`cart_items`, `product_images`, `knowledge_chunks`, `pos_cart_items`) dùng `CASCADE`.

---

## 6. Ánh xạ module API → bảng

| Module (file API) | Bảng chính |
|---|---|
| Account Service | `users`, `staff_profiles`, `social_accounts`, `password_otps`, `addresses`, `roles`, `permissions`, `role_has_permissions`, `model_has_roles`, `audit_logs` |
| Catalog | `categories`, `brands`, `products`, `product_variants`, `product_images` |
| Cart & Wishlist | `carts`, `cart_items`, `wishlists` |
| Order | `orders`, `order_items`, `order_status_histories`, `order_requests` |
| Payment & Billing | `payments`, `refunds`, `invoices`, `stripe_webhook_events` |
| POS | `pos_shifts`, `pos_carts`, `pos_cart_items` (+ `orders`, `payments`, `invoices`) |
| Inventory | `inventories`, `inventory_movements`, `stock_documents`, `stock_document_items`, `inventory_adjustments` |
| Review, Khiếu nại & Báo cáo | `reviews`, `review_replies`, `complaints`, `complaint_messages`, `complaint_actions`, `reports`, `report_actions` |
| Promotion & Content | `coupons`, `coupon_usages`, `banners`, `pages`, `contact_messages` |
| Chatbot / RAG | `chat_sessions`, `chat_messages`, `knowledge_documents`, `knowledge_chunks` |
| Notification | `notifications` |
| Statistics & Export | Không có bảng riêng; truy vấn tổng hợp từ `orders`, `order_items`, `payments`, `users`, `inventory_movements` (có thể thêm materialized view khi cần) |

---

## 7. Thứ tự tạo migration

Tạo theo thứ tự phụ thuộc để tránh lỗi khóa ngoại:

1. Extension: `vector`, `pg_trgm` (tùy chọn `citext`)
2. `roles`, `permissions`, `role_has_permissions`, `users`, `model_has_roles`, `staff_profiles`, `social_accounts`, `password_otps`, `addresses`, `audit_logs`, `personal_access_tokens`
3. `categories`, `brands`, `products`, `product_variants`, `product_images`
4. `coupons`
5. `inventories`, `stock_documents`, `stock_document_items`, `inventory_movements`, `inventory_adjustments`
6. `carts`, `cart_items`, `wishlists`
7. `orders`, `order_items`, `order_status_histories`, `order_requests`, `coupon_usages`
8. `payments`, `refunds`, `invoices`, `stripe_webhook_events`
9. `pos_shifts`, `pos_carts`, `pos_cart_items`
10. `reviews`, `review_replies`, `complaints`, `complaint_messages`, `complaint_actions`, `reports`, `report_actions`
11. `banners`, `pages`, `contact_messages`
12. `chat_sessions`, `chat_messages`, `knowledge_documents`, `knowledge_chunks`, `notifications`

**Seeder cần có:** 4 vai trò + quyền cơ bản; 1 tài khoản Admin đầu tiên (`ad001`, `must_change_password = true`); danh mục/thương hiệu/sản phẩm từ dữ liệu đã cào; trang nội dung chính sách để nạp vào kho tri thức chatbot.

---

## 8. Việc nên làm tiếp

- [ ] Cả nhóm rà soát và chốt tên bảng/cột trước khi viết migration
- [x] Chốt mô hình embedding để cố định số chiều `vector(N)`: Gemini `gemini-embedding-001`, `vector(1536)`
- [ ] Chốt hạn mức giảm giá tại quầy (Staff) và ngưỡng "đơn đặc biệt" cần Manager duyệt
- [ ] Viết migration và seeder theo thứ tự ở mục 7
- [ ] Bổ sung sơ đồ ERD vào phụ lục báo cáo PDF (xuất ảnh từ mermaid.live)
