# Kế hoạch theo phase: Shop bán xe đạp

Đội hình **6 người, mỗi người phụ trách trọn một service (cả BE và FE của service đó)**; Khoa là trưởng nhóm. Thời gian: **16/12/2026 → 11/01/2027**. Tài liệu đi kèm: `bike-shop-system-design.md`, `bike-shop-api-modules.md`, `bike-shop-erd.md`, `git-workflow.md`.

**Ký hiệu ưu tiên:** 🔴 bắt buộc · 🟡 nên có · ⚪ làm nếu còn thời gian

---

## 1. Phạm vi từng người

| Người | Service | Phụ trách (xuyên suốt các phase) |
|---|---|---|
| **Khoa** (trưởng nhóm) | Chatbot + Dữ liệu | Scraper, làm sạch + seed dữ liệu, import dữ liệu, pgvector, RAG, phiên chat, handoff, kho tri thức, widget chat; điều phối chung, merge `develop → main`, gắn tag |
| **Long** | Account | Auth khách (email/OTP/Google/Facebook), tài khoản nội bộ (username + password), RBAC/Policy, audit log, hồ sơ + sổ địa chỉ, quản lý tài khoản/khách hàng |
| **Huy** | Catalog | Sản phẩm, biến thể, ảnh, danh mục, thương hiệu, tìm kiếm/lọc/sắp xếp/so sánh, CRUD nội bộ, import (nhận dữ liệu do Khoa bàn giao) |
| **Khánh** | Mua hàng + Thanh toán | Giỏ hàng, yêu thích, checkout/quote, đơn hàng phía khách, máy trạng thái đơn, Payment Stripe + webhook, hoàn tiền, hóa đơn PDF, yêu cầu đổi/trả |
| **Chính** | Vận hành + base FE | Xử lý đơn nội bộ (ops), kho, POS; base FE: scaffold, design system, router/guard/layout, shared components, auth store/interceptor, trang 403/404 |
| **Hà** | Dịch vụ phụ + Tài liệu | Coupon, banner, trang nội dung, review, khiếu nại/báo cáo, notification + mail, thống kê/xuất dữ liệu, Swagger/tài liệu/báo cáo PDF |

Mỗi người làm **cả API và giao diện** của service mình: BE đặt trong `backend/app/Modules/<TênModule>/`, FE đặt trong `frontend/src/features/<module>/` và dùng base FE của Chính.

---

## 2. Quy tắc phối hợp

- **Service full-stack:** chủ service tự làm BE + FE của service mình. Không sửa base FE dùng chung (`frontend/src/components/`, `layouts/`, `api/`, `store/`, `router.jsx`, `styles/`) mà không báo Chính.
- **Hợp đồng trước:** chủ service công bố endpoint (Swagger do Hà giữ) và dữ liệu seed trong **2 ngày đầu** của phase. Service khác làm trước trên mock (MSW, khung do Chính dựng) dựa vào `bike-shop-api-modules.md` khi API chưa xong.
- **Ngày cuối mỗi phase là ngày tích hợp:** các service chuyển từ mock sang API thật, cả nhóm demo theo "cổng" của phase.
- **Đổi hợp đồng API:** báo nhóm trước, cập nhật `docs/api/` cùng PR, đánh dấu `BREAKING CHANGE` nếu đổi/xóa field đang được dùng.
- **Cặp review:**

| PR của | Người duyệt chính |
|---|---|
| Long | Khoa |
| Khoa | Long |
| Huy | Khánh |
| Khánh | Huy |
| Chính | Hà |
| Hà | Chính |

- PR đổi hợp đồng API cần thêm **chủ service tiêu thụ** xem (ví dụ Khánh đổi order API → Chính và Hà xem; Khoa đổi dữ liệu seed → Huy xem).
- **Họp:** 10–15 phút mỗi ngày; cuối mỗi phase họp 30 phút để demo theo cổng. Khoa điều phối chung, không merge PR khi CI đỏ hoặc chưa đủ duyệt.

---

## 3. Lịch các phase

| Phase | Thời gian | Nội dung | Cổng / Tag |
|---|---|---|---|
| **P0** | 16–18/12 | Nền tảng | Chạy được Docker, đăng nhập Admin, base FE + design system |
| **P1** | 19–22/12 | Định danh + Danh mục | Đăng nhập, xem/lọc sản phẩm, seed ≥ 80 sản phẩm |
| **P2** | 23–27/12 | Mua hàng online (COD) | Demo đặt đơn, tag **`v0.1.0`** (27/12) |
| **P3** | 28–31/12 | Thanh toán + Kho + Coupon | Stripe chạy đủ, nhập/xuất kho, coupon |
| **P4** | 1–3/1 | POS + Hỗ trợ + Chatbot hoàn chỉnh | Tag **`v0.2.0`** (3/1) |
| **P5** | 4–8/1 | Thống kê, hoàn thiện, kiểm thử | **Feature freeze 6/1**, code freeze 8/1 |
| **P6** | 9–11/1 | Đóng gói, báo cáo, nộp | Tag **`v1.0.0`**, nộp 11/01 |

---

## 4. Chi tiết từng phase

### P0: Nền tảng (16–18/12)

| Người | Việc | Ưu tiên |
|---|---|---|
| Long | Migration lõi Account (users, roles, staff_profiles, social_accounts, password_otps, addresses, audit_logs); seeder 4 vai trò + Admin `ad001`; chuẩn response/lỗi/phân trang; khung Sanctum + spatie/laravel-permission; API tối thiểu `/internal/auth/login` + `/internal/me` để qua cổng P0 | 🔴 |
| Huy | Migration Catalog (categories, brands, products, product_variants, product_images) theo ERD; chốt thứ tự khóa ngoại với Khánh | 🔴 |
| Khánh | Migration Cart, Order, Payment (carts, cart_items, wishlists, orders, order_items, order_status_histories, order_requests, payments, refunds, invoices, stripe_webhook_events) theo ERD; chốt thứ tự khóa ngoại với Huy | 🔴 |
| Chính | Rà soát/dựng base FE: scaffold React (Vite, router, axios, state), ESLint/Prettier, cấu trúc `features/`, auth store, interceptor 401/403, route guard theo vai trò, layout storefront + portal, trang 403/404; design system (màu, typography, Button/Input/Select/Table/Modal/Toast/Pagination, form validation); khung MSW dùng chung; wireframe portal (đơn, kho, POS) + mock Staff; interface + bản giả `InventoryService` để Khánh gọi ngay | 🔴 |
| Khoa | Chọn nguồn cào + script cào v1; chọn AI API và mô hình embedding, **chốt `vector(N)`**; bật pgvector; migration `knowledge_*`, `chat_*`; điều phối repo/CI (đã có bootstrap), mở PR mẫu "hello" cho nhóm | 🔴 |
| Hà | `MailService` (Mailtrap) + interface/bản giả `CouponService` để Khánh gọi ngay; khung Swagger + cập nhật `docs/api/`; khung báo cáo PDF và phân công chương | 🔴 |

**Cổng P0**
- [ ] Cả nhóm chạy được `docker compose up`
- [ ] Đăng nhập được Admin seed, FE gọi được `/me`
- [ ] ERD đã chốt, `vector(N)` đã chốt
- [ ] Base FE + design system dùng chung, MSW chạy được
- [ ] Mỗi người đã đi qua một PR đầu tiên theo đúng quy trình Git

---

### P1: Định danh + Danh mục (19–22/12)

| Người | Việc | Ưu tiên |
|---|---|---|
| Long | Auth khách: đăng ký, xác thực email, đăng nhập/đăng xuất, quên mật khẩu (OTP + đặt lại); Google OAuth; đăng nhập nội bộ (username + password, tự sinh username, rate limit, khóa tạm, đổi mật khẩu bắt buộc); middleware vai trò + Policy cấp bậc; `/me`, sổ địa chỉ. UI: trang đăng ký/đăng nhập/xác thực email/quên mật khẩu/OTP/đặt lại, nút Google/Facebook, đăng nhập nội bộ + màn hình buộc đổi mật khẩu, hồ sơ + sổ địa chỉ | 🔴 |
| Long | Facebook OAuth | ⚪ |
| Huy | Catalog công khai: danh sách, lọc, sắp xếp, tìm kiếm, chi tiết, liên quan, danh mục, thương hiệu, gợi ý tìm kiếm; Catalog nội bộ: CRUD sản phẩm/biến thể/ảnh/danh mục/thương hiệu, ẩn/hiện, import. UI: trang chủ (sản phẩm nổi bật; banner lấy từ Hà), danh sách + bộ lọc + tìm kiếm + phân trang, chi tiết sản phẩm (chọn biến thể, thư viện ảnh), điều hướng danh mục; portal quản lý sản phẩm: danh sách, form tạo/sửa, biến thể, tải ảnh; CRUD danh mục và thương hiệu | 🔴 |
| Huy | So sánh sản phẩm | ⚪ |
| Khoa | Hoàn thiện scraper, làm sạch dữ liệu, **seed 80–100 sản phẩm trước 21/12**; lệnh import dữ liệu (phối hợp Huy); chuẩn hóa dữ liệu trang nội dung/policy để nạp kho tri thức (phối hợp Hà); ghi chú quy trình làm sạch dữ liệu vào báo cáo | 🔴 |
| Khánh | Dựng trước Cart + Wishlist (BE + FE) và khung `checkout/quote` + trang checkout mock trên base FE để P2 chạy ngay; thống nhất hợp đồng API Order/Payment với Huy (Catalog) và Chính (Inventory) | 🔴 |
| Chính | Hoàn thiện base FE: design system, form validation, route guard, layout portal theo vai trò, trạng thái loading/error/empty dùng chung, MSW base; wireframe portal vận hành (đơn, kho, POS) + mock Staff; hỗ trợ các service khác cắm UI vào base FE | 🔴 |
| Hà | Banner + trang nội dung (FAQ, bảo hành, đổi trả): API công khai + CRUD; UI quản lý banner/trang nội dung (Manager); cập nhật Swagger/docs/api cùng PR | 🟡 |

**Cổng P1 (22/12)**
- [x] Đăng ký/đăng nhập khách và nội bộ chạy, phân quyền đúng — đạt phần cốt lõi; đã bù nợ Account qua PR #14 (merge `develop` 25/12). Còn nợ: nối Google OAuth FE khi có credentials
- [x] Duyệt/lọc/tìm/xem chi tiết sản phẩm với dữ liệu thật
- [x] Manager CRUD được sản phẩm
- [x] Seed ≥ 80 sản phẩm (95 sản phẩm, 388 biến thể)
- [x] Base FE + design system đã dùng chung, UI các service chạy trên đó

> **Ghi chú P1 (cập nhật 25/12):** 4/5 cổng đạt đầy đủ, cổng 1 đạt phần cốt lõi; P1 trễ 2 ngày so với mốc 22/12. Nợ còn lại chuyển sang P2: nối Google OAuth FE (chờ credentials), bổ sung test Cart/Wishlist/Checkout quote, áp dụng đúng quy trình review + Squash merge cho toàn bộ PR P2.

---

### P2: Mua hàng online, COD (23–27/12)

| Người | Việc | Ưu tiên |
|---|---|---|
| Long | Quản lý tài khoản nội bộ (tạo, đặt lại mật khẩu, khóa/mở khóa), quản lý khách hàng (Admin); listener ghi audit log; UI Admin: danh sách tài khoản nội bộ, tạo (hiện username + mật khẩu tạm một lần), đặt lại mật khẩu, khóa/mở khóa; danh sách khách hàng | 🔴 |
| Long | Trang nhật ký audit | 🟡 |
| Khánh | Giỏ hàng + yêu thích (gồm gộp giỏ sau đăng nhập); `checkout/quote`; tạo đơn (COD, giữ kho), danh sách/chi tiết/timeline, sửa đơn khi chờ xác nhận, hủy đơn; máy trạng thái + lịch sử; UI: giỏ hàng, yêu thích, checkout (chọn địa chỉ, phương thức, tóm tắt tiền), trang đặt hàng thành công, đơn của tôi (danh sách, chi tiết, timeline, sửa, hủy) | 🔴 |
| Chính | `InventoryService` thật (giữ/trừ/hoàn kho, khóa dòng, ghi movements) **xong trước 24/12**; API xem tồn kho; seed tồn kho; API xử lý đơn nội bộ: danh sách, xác nhận, từ chối, đổi trạng thái, leo thang; UI Staff xử lý đơn: danh sách (lọc theo trạng thái), chi tiết, xác nhận/từ chối/đổi trạng thái, leo thang | 🔴 |
| Khoa | RAG v1: đồng bộ sản phẩm → chia đoạn → embedding → lưu pgvector; truy xuất top-k; prompt hệ thống; API phiên chat + tin nhắn (chưa stream); trang test chat cơ bản | 🔴 |
| Hà | Notification sự kiện (`OrderPlaced`, `OrderStatusChanged`) → mail xác nhận đơn/đổi trạng thái + thông báo trong app (làm sớm cho P3); cập nhật docs/api + Swagger cho order/notification; theo dõi checklist báo cáo | 🟡 |

**Cổng P2 (27/12, tag `v0.1.0`)**
- [ ] Khách đăng ký → xem sản phẩm → giỏ → đặt COD → Staff xác nhận và đổi trạng thái → khách xem timeline
- [ ] Tồn kho giữ/trừ/hoàn đúng
- [x] Chatbot trả lời được câu hỏi sản phẩm qua API
- [ ] UI mua hàng và xử lý đơn chạy trên base FE

---

### P3: Thanh toán, Kho, Coupon (28–31/12)

| Người | Việc | Ưu tiên |
|---|---|---|
| Khánh | Stripe: tạo phiên thanh toán, webhook chống xử lý trùng, trạng thái thanh toán; hóa đơn PDF; UI: luồng thanh toán Stripe + trang kết quả (thành công/thất bại), tải hóa đơn, ô nhập mã giảm giá ở checkout | 🔴 |
| Khánh | Hoàn tiền (Manager duyệt, gọi Stripe), duyệt đơn đặc biệt, yêu cầu đổi/trả; UI form yêu cầu đổi/trả | 🟡 |
| Chính | Kho: phiếu nhập/xuất, điều chỉnh + Manager duyệt, cảnh báo sắp hết, lịch sử biến động; UI Kho: danh sách tồn, sắp hết, lịch sử biến động, phiếu nhập/xuất, điều chỉnh + duyệt | 🔴 |
| Chính | UI Manager duyệt hoàn tiền và đơn đặc biệt (dùng API của Khánh) | 🟡 |
| Khoa | Chat: chuyển sang nhân viên (handoff), hàng chờ, nhận/đóng phiên, phản hồi hữu ích/không, đánh dấu câu chưa trả lời; CRUD kho tri thức + reindex (BE) | 🔴 |
| Hà | Notification: sự kiện đơn hàng → mail + thông báo trong app (hoàn thiện); chuông thông báo + danh sách thông báo cho khách | 🔴 |
| Hà | `CouponService` thật (kiểm hạn, điều kiện, lượt dùng, hoàn lượt khi hủy) + CRUD coupon; UI quản lý coupon, banner, trang nội dung (Manager) | 🟡 |
| Long | Hoàn thiện Account: quản lý phiên/token, audit log đầy đủ; rà soát RBAC/Policy toàn hệ thống (làm sớm từ P5); test rate limit/khóa tài khoản; hỗ trợ tích hợp | 🔴 |
| Long | Facebook OAuth (nếu chưa làm) | ⚪ |

**Cổng P3 (31/12)**
- [ ] Stripe test chạy đủ: thành công, thất bại, webhook gửi lặp
- [ ] Áp được coupon ở checkout
- [ ] Staff nhập/xuất kho được
- [ ] Có hóa đơn PDF
- [ ] Mail xác nhận đơn đến Mailtrap

---

### P4: POS, Hỗ trợ, Chatbot hoàn chỉnh (1–3/1)

| Người | Việc | Ưu tiên |
|---|---|---|
| Chính | POS lõi: tìm sản phẩm, giỏ POS, thanh toán tiền mặt/Stripe (phối hợp Khánh), tạo đơn `channel = pos`, trừ kho, xuất bill, yêu cầu + duyệt hủy bill; UI POS: tìm sản phẩm, giỏ, thanh toán, in bill, lịch sử bill, hủy bill | 🟡 |
| Hà | Khiếu nại: khách gửi/theo dõi, Staff xử lý, phân công, leo thang Manager, lịch sử xử lý; Review: chỉ khi đã nhận hàng, tính điểm trung bình, Staff trả lời, Manager ẩn; UI: màn hình Staff/Manager xử lý khiếu nại, kiểm duyệt đánh giá; form đánh giá; gửi khiếu nại + theo dõi tiến trình | 🟡 |
| Khoa | Chatbot nâng cao: stream (SSE), chống prompt injection, giới hạn tốc độ; UI widget chat (bot + chuyển nhân viên) | 🔴 |
| Khoa | Chat console cho Staff (hàng chờ, nhận, trả lời); UI quản lý kho tri thức chatbot (CRUD, reindex, câu hỏi chưa trả lời) | 🟡 |
| Khoa | Tra cứu đơn qua chatbot cho khách đã đăng nhập | ⚪ |
| Khánh | Hỗ trợ POS: thanh toán Stripe/thẻ, bill PDF, gửi mail bill (phối hợp Chính + Hà); hoàn thiện hoàn tiền/đổi trả/duyệt đơn đặc biệt; test webhook lặp | 🔴 |
| Long | Rà soát bảo mật toàn hệ thống (rate limit, khóa tài khoản, token, trường nhạy cảm không trả về); hỗ trợ Policy khi service khác đổi quyền; xử lý lỗi tồn đọng Account | 🔴 |

**Cổng P4 (3/1, tag `v0.2.0`)**
- [ ] Đủ MVP + các phần "nên có" ở mức dùng được
- [ ] Khách chat với bot và chuyển được sang Staff
- [ ] Bán được một đơn tại quầy

---

### P5: Thống kê, hoàn thiện, kiểm thử (4–8/1)

| Người | Việc | Ưu tiên |
|---|---|---|
| Hà | Thống kê + xuất CSV/Excel; báo cáo vi phạm tài khoản (Admin xử lý); UI dashboard thống kê + nút xuất, màn hình báo cáo vi phạm (Admin); chủ trì rà soát tài liệu/báo cáo, chuẩn bị tổng hợp PDF | 🟡 |
| Long | Rà soát phân quyền toàn hệ thống; kiểm thử rate limit/khóa tài khoản; sửa lỗi Account | 🔴 |
| Huy | Hoàn thiện Catalog: responsive, trạng thái tải/lỗi/rỗng; tối ưu tìm kiếm/lọc/index; kiểm tra dữ liệu seed cuối với Khoa | 🔴 |
| Huy | So sánh sản phẩm (nếu chưa làm) | ⚪ |
| Khánh | Sửa lỗi luồng đơn/thanh toán; kiểm thử webhook lặp; hiệu năng truy vấn (N+1, index); hoàn thiện responsive/loading/error/empty cho giỏ/checkout/đơn | 🔴 |
| Chính | Hoàn thiện portal vận hành/POS; kiểm thử luồng nhân viên; responsive/loading/error/empty cho base FE + portal; build production FE | 🔴 |
| Chính | POS nâng cao: ca bán, giảm giá có hạn mức | ⚪ |
| Khoa | Đo chất lượng chatbot trên 30–50 câu hỏi mẫu; chỉnh prompt/chunking; chi phí token; hoàn thiện dữ liệu/RAG + reindex cuối; điều phối kiểm thử chéo và demo | 🔴 |

**Cổng P5**
- [ ] **Feature freeze 6/1:** từ đây không thêm tính năng
- [ ] 7–8/1: chỉ sửa lỗi; mỗi người test luồng của người khác theo kịch bản demo
- [ ] **Code freeze 8/1**

---

### P6: Đóng gói, báo cáo, nộp (9–11/1)

| Việc | Ai |
|---|---|
| Sửa lỗi cuối; `migrate:fresh --seed` chạy sạch; README chạy bằng Docker; kiểm tra không lẫn khóa bí mật trong repo | Long + Khánh + Chính rà soát, cả nhóm sửa phần mình |
| Build production FE chạy được; chụp ảnh màn hình cho báo cáo | Chính build; từng chủ service chụp màn hình service mình |
| Mỗi người viết chương của mình (kiến trúc service, ERD phần mình, API, ảnh chụp, kiểm thử); tổng hợp PDF | Cả nhóm; Hà chủ trì tổng hợp |
| Diễn tập demo; tag `v1.0.0`; nộp bản tag | Khoa (trưởng nhóm) điều phối; cả nhóm; nộp trước hạn 11/01/2027 |

**Cổng cuối**
- [ ] Source code + file báo cáo PDF đầy đủ
- [ ] Chạy sạch từ máy mới theo README
- [ ] Đã diễn tập demo ít nhất một lần
- [ ] Nộp trước hạn 11/01/2027

---

## 5. Công suất và đường cắt giảm

Ước lượng thô: khối lượng 🔴 toàn hệ thống (gộp BE + FE) khoảng **115–130 người-ngày**, trong khi 6 người × khoảng 20 ngày làm việc ≈ **120 người-ngày**. Nghĩa là phần 🔴 đã **vừa khít**; phần 🟡 chỉ làm được nếu đúng tiến độ. Mỗi người phụ trách trọn service nên ai xong sớm hỗ trợ service quá tải theo điều phối của trưởng nhóm.

**Thứ tự cắt khi trễ:**
1. ⚪ (Facebook, so sánh sản phẩm, POS nâng cao, stream chatbot, tra cứu đơn qua chatbot)
2. Báo cáo vi phạm tài khoản, thống kê nâng cao (giữ lại số liệu cơ bản)
3. Hoàn tiền tự động, duyệt đơn đặc biệt
4. Review, khiếu nại (chỉ giữ gửi + xem trạng thái)

**Đường găng:** `Dữ liệu seed (Khoa, trước 21/12)` → `Catalog (Huy)` → `Order (Khánh)` → `InventoryService (Chính, trước 24/12)` → `Stripe/POS (Khánh + Chính)`. Hai điểm dễ nghẽn: **Khánh** (Mua hàng + Thanh toán) và **Chính** (Vận hành + base FE). Nếu trễ, ưu tiên cắt ⚪/🟡 và điều phối Long/Hà/Khoa hỗ trợ phần UI hoặc API của service quá tải; POS nâng cao có thể bỏ.

---

## 6. Đồng bộ với `git-workflow.md`

Đã cập nhật `git-workflow.md` cho khớp kế hoạch này:
- **Mã module + phụ trách chính:** theo bảng service ở mục 1, thêm mã `data` (Khoa).
- **Cặp review:** Long↔Khoa, Huy↔Khánh, Chính↔Hà; PR đổi hợp đồng API cần thêm chủ service tiêu thụ xem.
- **Duyệt PR:** không dùng `CODEOWNERS`; người mở PR tự gán reviewer theo cặp review ở mục 2 và ghi rõ người duyệt trong mô tả PR. PR đụng base FE dùng chung (`components/`, `layouts/`, `api/`, `store/`, `router.jsx`, `styles/`) nhờ Chính xem; đụng `docs/` nhờ Hà xem; đụng migrations dùng chung nhờ Khoa xem.
- **Lịch tag:** `v0.1.0` ngày 27/12, `v0.2.0` ngày 3/1, thêm **feature freeze 6/1**, code freeze 8/1, `v1.0.0` 9–10/1.
- **Trưởng nhóm:** Khoa merge `develop → main` và gắn tag.
- **Mã module trong tên nhánh/scope commit:** giữ nguyên quy tắc `<loại>/<module>-<mô-tả>`; base FE dùng scope `infra`.
