# Thiết kế hệ thống: Shop bán xe đạp

## 1. Thông tin dự án

| Mục | Nội dung |
|---|---|
| Đề tài | Shop bán xe đạp |
| Nhóm | 5–8 thành viên |
| Hạn nộp | 11/01/2027 |
| Sản phẩm nộp | Source code + file báo cáo (PDF) |
| Backend | Laravel |
| Frontend | ReactJS |
| Cơ sở dữ liệu | PostgreSQL (gợi ý thêm pgvector cho RAG) |
| Chatbot | AI API + RAG (dữ liệu sản phẩm cào về) |
| Thanh toán | Stripe |
| Gửi mail | Mailtrap |
| Đăng nhập mạng xã hội | Facebook, Google (chỉ cho khách hàng) |
| Tài khoản nội bộ | Admin, Manager, Staff đăng nhập bằng username + password |

---

## 2. Phân cấp vai trò

```
Admin (cấp 0)            → quản lý tài khoản + xử lý báo cáo vi phạm
 └─ Manager (cấp 1)      → quản lý nhân viên, sản phẩm, duyệt nghiệp vụ
     └─ Staff (cấp 2)    → đảm nhận toàn bộ công việc của Staff: đơn, hỗ trợ, khiếu nại, chat, POS, kho
User (khách hàng) · Guest (vãng lai)
```

**Quy tắc cốt lõi:** người ở cấp trên chỉ quản lý được người ở cấp dưới trong phạm vi của mình. Không ai tự nâng quyền hoặc sửa tài khoản ngang cấp hay cao hơn.

Hệ thống chỉ có **3 vai trò nội bộ** (Admin, Manager, Staff): không chia phòng ban, không có cấp Junior.

### 2.1. Tài khoản nội bộ: username + password

Admin, Manager, Staff đăng nhập bằng **username + password** (không dùng email/OTP, không dùng đăng nhập mạng xã hội). Khách hàng vẫn đăng ký bằng email hoặc Google/Facebook.

**Mẫu username theo chức vụ:** `<mã chức vụ><số thứ tự 3 chữ số>`, hệ thống tự sinh khi tạo tài khoản.

| Chức vụ | Mã | Ví dụ |
|---|---|---|
| Admin | `ad` | `ad001` |
| Manager | `mg` | `mg001`, `mg002` |
| Staff | `st` | `st001`, `st002`, `st003` |

**Quy trình tạo tài khoản:**
1. Người có quyền nhập họ tên, SĐT (Admin tạo Manager/Staff, Manager tạo Staff); hệ thống tự sinh username theo mẫu.
2. Hệ thống sinh mật khẩu tạm; người tạo bàn giao trực tiếp cho nhân viên.
3. Lần đăng nhập đầu bắt buộc đổi mật khẩu (`must_change_password`).
4. Quên mật khẩu: cấp trên (Manager hoặc Admin) đặt lại mật khẩu tạm.

**Bảo mật** (vì username có quy luật nên dễ đoán):
- Băm mật khẩu (bcrypt/argon2), yêu cầu độ mạnh tối thiểu
- Giới hạn số lần đăng nhập sai (rate limit + khóa tạm)
- Ghi audit log mọi lần đăng nhập, đổi và đặt lại mật khẩu
- Không tái sử dụng username của tài khoản đã xóa

---

## 3. Chức năng theo vai trò

### 3.1. Vãng lai (Guest)
- Xem danh sách và chi tiết sản phẩm
- Tìm kiếm, lọc (loại xe, hãng, giá, kích cỡ khung, màu sắc), sắp xếp
- Chatbot tư vấn
- *(Bổ sung)* Đăng ký tài khoản, so sánh sản phẩm
- *(Bổ sung)* Giỏ hàng tạm (lưu local)
- *(Bổ sung)* Trang FAQ, chính sách, liên hệ

### 3.2. Khách hàng (User)
**Tài khoản**
- Đăng nhập, đăng xuất, đăng ký (email, Google, Facebook)
- Quên mật khẩu (OTP qua mail)
- Cập nhật thông tin cá nhân
- *(Bổ sung)* Xác thực email, sổ địa chỉ giao hàng

**Mua sắm**
- Xem sản phẩm, tìm kiếm, lọc, chatbot
- Thêm yêu thích, thêm giỏ hàng
- Đặt hàng, thanh toán (Stripe hoặc COD)
- *(Bổ sung)* Mã giảm giá (coupon), tính phí vận chuyển

**Đơn hàng**
- Hủy đơn
- Cập nhật đơn hàng (SĐT, địa chỉ, phương thức thanh toán): **chỉ khi đơn ở trạng thái "Chờ xác nhận"**
- *(Bổ sung)* Lịch sử đơn hàng, theo dõi trạng thái
- *(Bổ sung)* Yêu cầu đổi/trả, hoàn tiền

**Tương tác**
- Đánh giá sản phẩm: **chỉ khi đã mua và nhận hàng**
- Khiếu nại
- *(Bổ sung)* Theo dõi tiến trình khiếu nại
- *(Bổ sung)* Nhận thông báo (mail, trong app)
- *(Bổ sung)* Chat với nhân viên (chuyển từ chatbot khi chatbot không trả lời được)

### 3.3. Admin
- Đăng nhập, đăng xuất
- CRUD tài khoản nhân viên và user
- Xem báo cáo thống kê, xuất dữ liệu (CSV/Excel)
- *(Bổ sung)* Khóa/mở khóa tài khoản, gán/thu hồi vai trò
- *(Bổ sung)* Tạo tài khoản Manager/Staff (username + password theo mẫu chức vụ)
- *(Bổ sung)* Xử lý báo cáo vi phạm tài khoản
- *(Bổ sung)* Xem nhật ký hoạt động (audit log)

### 3.4. Manager
- Đăng nhập, đăng xuất
- Xem, duyệt, từ chối đơn hàng (tập trung vào ca đặc biệt: đơn giá trị cao, hủy sau khi xác nhận, hoàn tiền)
- CRUD sản phẩm, CRUD danh mục
- Giám sát nhập/xuất kho, duyệt điều chỉnh tồn kho
- *(Bổ sung)* CRUD thương hiệu, mã giảm giá, banner
- *(Bổ sung)* Quản lý Staff do mình tạo (tạo tài khoản, đặt lại mật khẩu, khóa/mở khóa)
- *(Bổ sung)* Duyệt hoàn tiền, kiểm duyệt đánh giá
- *(Bổ sung)* Quản lý kho tri thức chatbot (RAG)
- *(Bổ sung)* Dashboard kinh doanh

### 3.5. Staff

Staff đảm nhận toàn bộ công việc vận hành hằng ngày, không chia phòng ban.

- Chat với user, hỗ trợ
- Xác nhận/từ chối đơn thường
- *(Bổ sung)* Cập nhật trạng thái đóng gói, giao hàng
- *(Bổ sung)* Xử lý khiếu nại, trả lời đánh giá
- *(Bổ sung)* Giao diện chat tập trung (nhiều khách cùng lúc)
- *(Bổ sung)* Leo thang lên Manager khi vượt quyền
- Bán tại quầy (POS): xem mục 3.6
- Cập nhật tồn kho, nhập/xuất kho

### 3.6. Services: POS bán tại quầy (Staff vận hành)

POS dùng chung các module Catalog, Order, Payment, Inventory; chỉ thêm giao diện riêng (`/pos`) cho Staff.

**Bán hàng**
- Tìm/chọn sản phẩm (theo tên, mã SKU), chọn biến thể (size, màu), số lượng
- Kiểm tra tồn kho theo thời gian thực khi chọn
- Giỏ POS: sửa số lượng, xóa dòng, áp mã giảm giá
- Giảm giá tại quầy trong hạn mức; vượt hạn mức cần Manager duyệt
- Gắn khách bằng SĐT (tùy chọn), hoặc bán cho khách vãng lai

**Thanh toán và hóa đơn**
- Xác nhận thanh toán: tiền mặt (nhập tiền khách đưa, tự tính tiền thừa) hoặc Stripe/thẻ
- Xuất bill/hóa đơn (in hoặc PDF), gửi mail hóa đơn nếu khách có email
- Tự động trừ tồn kho ngay khi xác nhận thanh toán

**Sau bán**
- Hủy/hoàn bill: cần Manager duyệt
- Lịch sử bill, tra cứu bill theo mã/SĐT

**Kho (Staff thực hiện, Manager giám sát)**
- Cập nhật tồn kho, nhập/xuất kho (ghi `inventory_movements`)

**Hệ thống phía sau**
- Gửi mail tự động (OTP, xác nhận đơn, đổi trạng thái)
- Nhận Stripe webhook để cập nhật trạng thái thanh toán

---

## 4. Account Service và phân quyền

### 4.1. Account Management (Admin)
- Xem, tìm kiếm, lọc tài khoản (user + nhân viên)
- Khóa/mở khóa, đặt lại mật khẩu, xóa mềm
- Tạo Manager/Staff (username + password), gán/thu hồi vai trò
- Xem audit log của mọi tài khoản

### 4.2. Quản lý tài khoản nội bộ (Admin, Manager, Staff)
- **Admin:** tạo/khóa Manager, xem và quản lý toàn bộ tài khoản nội bộ
- **Manager:** tạo, đặt lại mật khẩu, khóa/mở khóa Staff do mình tạo
- **Staff:** không quản lý tài khoản; chỉ tự đổi mật khẩu và cập nhật hồ sơ cá nhân
- Hồ sơ nhân viên: username, họ tên, SĐT, vai trò, người tạo/quản lý trực tiếp, trạng thái

### 4.3. RBAC
Gợi ý dùng `spatie/laravel-permission` kết hợp Policy/Gate. Quyền gắn theo vai trò (Admin, Manager, Staff), không chia phòng ban. Middleware kiểm tra thêm: *cấp của người thao tác phải cao hơn cấp của đối tượng*.

### 4.4. Ma trận quyền

| Chức năng | Admin | Manager | Staff |
|---|---|---|---|
| Quản lý tài khoản user (khách hàng) | ✅ | 👁 xem | ❌ |
| Tạo/khóa Manager | ✅ | ❌ | ❌ |
| Tạo/khóa Staff | ✅ | ✅ (Staff do mình tạo) | ❌ |
| Xử lý báo cáo vi phạm tài khoản | ✅ | ❌ | ❌ |
| Xử lý báo cáo nghiệp vụ (đơn, sản phẩm, đánh giá, khiếu nại) | ❌ | ✅ | ✅ |
| CRUD sản phẩm, danh mục, thương hiệu | ❌ | ✅ | 👁 |
| Nhập/xuất kho | ❌ | ✅ (giám sát, duyệt điều chỉnh) | ✅ |
| Đơn hàng thường (xác nhận, đóng gói, giao) | ❌ | ✅ | ✅ |
| Duyệt hoàn tiền, đơn đặc biệt | ❌ | ✅ | ❌ |
| Coupon, banner, nội dung | ❌ | ✅ | ❌ |
| Kho tri thức chatbot (RAG) | ❌ | ✅ | ❌ |
| Chat hỗ trợ khách | ❌ | ✅ | ✅ |
| Bán tại quầy (POS), xuất bill | ❌ | ✅ | ✅ |
| Hủy/hoàn bill POS, giảm giá vượt hạn mức | ❌ | ✅ | ❌ |
| Dashboard thống kê | ✅ (tài khoản, doanh thu) | ✅ (kinh doanh) | giới hạn |

---

## 5. Luồng xử lý báo cáo (giảm tải cho Admin)

1. **Báo cáo nghiệp vụ** (đơn hàng, sản phẩm lỗi, đánh giá spam, chatbot trả lời sai, khiếu nại): gửi → Manager phân công → Staff xử lý → Manager duyệt.
2. **Báo cáo tài khoản** (gian lận, spam, xúc phạm, nhân viên vi phạm): gửi → Admin xử lý (cảnh cáo / khóa / xóa).
3. **Leo thang:** Staff hoặc Manager chuyển báo cáo nghiệp vụ lên Admin nếu liên quan đến vi phạm tài khoản.

Trạng thái báo cáo: `Mới → Đã nhận → Đang xử lý → Đã giải quyết / Từ chối / Đã leo thang`

---

## 6. Kiến trúc hệ thống

Với nhóm 5–8 người và thời gian ngắn, dùng **modular monolith**: một backend Laravel chia module rõ ràng, không cần microservice.

```
React (Storefront)     React (Admin/Manager/Staff portal)
        \                      /
         Laravel API (Sanctum/JWT + RBAC)
   ┌────────┬────────┬─────────┬──────────┬────────────┐
 Account  Catalog   Order    Payment   Inventory   Chatbot/RAG
 Service  Service  Service   Service   Service     Service
   └────────┴────────┴─────────┴──────────┴────────────┘
        PostgreSQL (+ pgvector)   Queue/Mailtrap   Stripe webhook
```

| Module | Trách nhiệm |
|---|---|
| Account | Auth, social login, OTP, phân quyền, audit log |
| Catalog | Sản phẩm, danh mục, thương hiệu, tìm kiếm/lọc |
| Order | Giỏ hàng, đặt hàng, trạng thái, khiếu nại/hoàn tiền |
| Payment + Billing | Stripe, webhook, xuất hóa đơn |
| POS (giao diện `/pos`) | Bán tại quầy cho Staff, dùng chung Catalog/Order/Payment/Inventory |
| Inventory | Tồn kho, nhập/xuất, giữ hàng khi đặt |
| Chatbot/RAG | Embedding dữ liệu cào, truy xuất, gọi AI API, chuyển sang Staff |
| Notification | Mail OTP/đơn hàng, thông báo trong app |

**Giao diện React:** khu vực storefront cho Guest/User, khu vực `/admin`, `/manager`, `/staff` (kèm `/pos`) cho tài khoản nội bộ, menu hiển thị theo quyền.

---

## 7. Luồng đơn hàng và tồn kho

**Trạng thái đơn:**
`Chờ xác nhận → Đã xác nhận → Đang đóng gói → Đang giao → Đã giao → Hoàn tất`

Nhánh phụ: `Từ chối`, `Đã hủy`, `Hoàn tiền`.

**Trạng thái thanh toán (tách riêng):**
`Chưa thanh toán / Đã thanh toán / Thất bại / Đã hoàn`

**Quy tắc tồn kho:**
1. Giữ hàng khi đặt
2. Trừ kho khi xác nhận
3. Hoàn lại kho khi hủy hoặc từ chối

**Luồng bán tại quầy (POS):**
`Chọn sản phẩm → Áp giảm giá/coupon → Xác nhận thanh toán → Xuất bill → Trừ kho → Hoàn tất`

- Đơn POS được lưu cùng bảng `orders` với `channel = pos`, trạng thái đi thẳng đến `Hoàn tất` sau khi thanh toán.
- Hủy/hoàn bill: Staff gửi yêu cầu → Manager duyệt → hoàn kho + ghi `inventory_movements`.

---

## 8. Gợi ý cơ sở dữ liệu

- `users` (`username` duy nhất, `password`, `email` tùy chọn với tài khoản nội bộ, `status`, `must_change_password`), `roles`, `permissions`, `role_has_permissions`, `model_has_roles`
- `staff_profiles` (user_id, họ tên, SĐT, `manager_id` là người tạo/quản lý trực tiếp)
- `addresses`
- `categories`, `brands`, `products`, `product_variants`, `product_images`
- `carts`, `cart_items`, `wishlists`
- `orders` (có cột `channel`: online/pos và `created_by` là nhân viên bán), `order_items`, `payments`, `coupons`
- `invoices` (bill/hóa đơn), `pos_shifts` (ca bán tại quầy, tùy chọn)
- `inventory_movements` (nhập/xuất/điều chỉnh)
- `reviews`
- `complaints`, `reports`, `report_actions`
- `chat_sessions`, `chat_messages`
- `knowledge_documents`, `knowledge_chunks` (vector embedding cho RAG)
- `notifications`, `audit_logs`

---

## 9. Đánh giá các điểm cần sửa/chốt

| # | Vấn đề | Đề xuất |
|---|---|---|
| 1 | Manager và Staff cùng "duyệt/từ chối đơn" | Staff xử lý đơn thường; Manager chỉ duyệt ca đặc biệt |
| 2 | "Services" không phải actor riêng | **Đã chốt:** là POS bán tại quầy do Staff vận hành, dùng chung các module Order/Payment/Inventory |
| 3 | Chatbot không có đường chuyển sang nhân viên | Thêm cơ chế handoff sang Staff |
| 4 | Khiếu nại chưa có nơi xử lý | Staff nhận, Manager duyệt hoàn tiền |
| 5 | Admin thiếu xử lý báo cáo vi phạm và audit log | Bổ sung |
| 6 | Không ai quản lý kho tri thức chatbot | Giao Manager |
| 7 | Nhập/xuất kho chưa rõ ai làm | Staff thực hiện, Manager giám sát và duyệt điều chỉnh |
| 8 | Sửa đơn chưa có điều kiện | Chỉ sửa khi đơn "Chờ xác nhận" |

**Lưu ý chung**
- Mọi thao tác quản trị đều ghi `audit_logs`.
- Dữ liệu cào: nên lấy từ 1–2 nguồn, làm sạch rồi seed vào DB, ghi rõ nguồn trong báo cáo, chỉ dùng cho mục đích học tập.
- Dùng chính dữ liệu sản phẩm đã cào làm nguồn RAG.

---

## 10. Ưu tiên theo thời gian (hạn 11/01/2027)

**Bắt buộc (MVP)**
- Auth + social login + OTP
- Catalog + tìm kiếm/lọc
- Giỏ hàng + đặt hàng + Stripe
- Quản lý đơn, sản phẩm, danh mục
- Phân quyền các vai trò
- Gửi mail
- Chatbot RAG cơ bản

**Nên có**
- Khiếu nại, đánh giá, yêu thích
- Coupon
- Thống kê + xuất dữ liệu
- Audit log
- POS bán tại quầy bản cơ bản (chọn sản phẩm, thanh toán, xuất bill, trừ kho)

**Để sau nếu còn thời gian**
- Chat trực tiếp với Staff
- So sánh sản phẩm
- Hoàn tiền tự động
- POS nâng cao (quét barcode, báo cáo cuối ca, in bill nhiệt)

### Gợi ý chia việc theo module

| Nhóm việc | Nội dung |
|---|---|
| 1 | Account: auth, social login, OTP, phân quyền |
| 2 | Catalog + cào dữ liệu + seed |
| 3 | Giỏ hàng, đặt hàng, đơn hàng |
| 4 | Payment (Stripe) + mail + hóa đơn + POS tại quầy |
| 5 | Kho + báo cáo thống kê |
| 6 | Chatbot/RAG |
| 7 | Frontend storefront |
| 8 | Frontend portal quản trị + báo cáo PDF + test |

---

## 11. Bước tiếp theo đề xuất

- [x] Chốt "Services" là POS bán tại quầy cho Staff
- [ ] Vẽ ERD chi tiết
- [ ] Liệt kê API endpoint theo module
- [ ] Thiết kế pipeline RAG (chunking, embedding, truy xuất)
- [ ] Chốt luồng đơn hàng và quy tắc tồn kho với cả nhóm
- [ ] Chốt mẫu username (ad001 / mg001 / st001) và quy trình cấp mật khẩu tạm
