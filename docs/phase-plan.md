# Kế hoạch theo phase: Shop bán xe đạp

Đội hình **3 BE + 3 FE** (BE1 và FE1 là trưởng mỗi mảng). Thời gian: **16/12/2026 → 11/01/2027**. Tài liệu đi kèm: `bike-shop-system-design.md`, `bike-shop-api-modules.md`, `bike-shop-erd.md`, `git-workflow.md`.

> Điền tên thật vào bảng ở mục 1 trước khi phát cho nhóm.

**Ký hiệu ưu tiên:** 🔴 bắt buộc · 🟡 nên có · ⚪ làm nếu còn thời gian

---

## 1. Phạm vi từng người

| Người | Họ tên | Phụ trách (xuyên suốt các phase) |
|---|---|---|
| **BE1** (trưởng BE) | | Nền tảng, Account/RBAC/Audit, Inventory, Notification + mail, Khiếu nại/Báo cáo, Thống kê/Export |
| **BE2** | | Catalog, Cart, Order, Payment (Stripe, hoàn tiền, hóa đơn), POS |
| **BE3** | | Cào dữ liệu + seed, Banner/Trang nội dung, Chatbot RAG, Coupon, Review |
| **FE1** (trưởng FE) | | Khung React + design system, trang đăng nhập/đăng ký, Admin, màn hình xử lý khiếu nại/kiểm duyệt đánh giá, quản lý coupon/banner/trang, kho tri thức chatbot, thống kê |
| **FE2** | | Toàn bộ storefront: duyệt sản phẩm, giỏ, thanh toán, đơn của tôi, hồ sơ, đánh giá/khiếu nại phía khách, widget chat, thông báo |
| **FE3** | | Portal vận hành: quản lý sản phẩm, xử lý đơn, kho, POS, chat console của Staff |

---

## 2. Quy tắc phối hợp BE ↔ FE

- **Hợp đồng trước:** BE công bố endpoint (Swagger) và dữ liệu seed trong **2 ngày đầu** của phase. FE làm trước trên mock (MSW) dựa vào `bike-shop-api-modules.md`.
- **Ngày cuối mỗi phase là ngày tích hợp:** FE chuyển từ mock sang API thật, cả nhóm demo theo "cổng" của phase.
- **Đổi hợp đồng API:** báo nhóm trước, cập nhật `docs/api/` cùng PR, đánh dấu `BREAKING CHANGE` nếu đổi/xóa field đang được dùng.
- **Cặp review trong cùng track:**

| PR của | Người duyệt chính |
|---|---|
| BE1 | BE2 |
| BE2 | BE3 |
| BE3 | BE1 |
| FE1 | FE2 |
| FE2 | FE3 |
| FE3 | FE1 |

- PR đổi hợp đồng API cần thêm **một người ở track bên kia** xem (BE đổi → FE liên quan xem; FE cần field mới → BE liên quan xem).
- **Họp:** 10–15 phút mỗi ngày; cuối mỗi phase họp 30 phút để demo theo cổng.

---

## 3. Lịch các phase

| Phase | Thời gian | Nội dung | Cổng / Tag |
|---|---|---|---|
| **P0** | 16–18/12 | Nền tảng | Chạy được Docker, đăng nhập Admin |
| **P1** | 19–22/12 | Định danh + Danh mục | Đăng nhập, xem/lọc sản phẩm |
| **P2** | 23–27/12 | Mua hàng online (COD) | Demo đặt đơn, tag **`v0.1.0`** (27/12) |
| **P3** | 28–31/12 | Thanh toán + Kho + Coupon | Stripe chạy đủ |
| **P4** | 1–3/1 | POS + Hỗ trợ + Chatbot hoàn chỉnh | Tag **`v0.2.0`** (3/1) |
| **P5** | 4–8/1 | Thống kê, hoàn thiện, kiểm thử | **Feature freeze 6/1**, code freeze 8/1 |
| **P6** | 9–11/1 | Đóng gói, báo cáo, nộp | Tag **`v1.0.0`**, nộp 11/01 |

---

## 4. Chi tiết từng phase

### P0: Nền tảng (16–18/12)

**Track BE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| BE1 | Repo + Docker + CI theo `git-workflow.md`; khung Laravel, Sanctum, spatie; migration lõi (users, roles, staff_profiles, social_accounts, password_otps, addresses, audit_logs); seeder 4 vai trò + Admin `ad001`; chuẩn response/lỗi/phân trang; khung Swagger | 🔴 |
| BE1 | `MailService` (Mailtrap); **interface + bản giả** của `InventoryService`, `CouponService` để BE2 gọi ngay | 🔴 |
| BE2 | Migration Catalog, Cart, Order, Payment theo ERD; chốt thứ tự khóa ngoại | 🔴 |
| BE3 | Chọn nguồn cào + script cào v1; chọn AI API và mô hình embedding, **chốt `vector(N)`**; bật pgvector; migration `knowledge_*`, `chat_*` | 🔴 |

**Track FE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| FE1 | Scaffold React (Vite, router, axios, quản lý state, thư viện UI), ESLint/Prettier, cấu trúc `features/`; auth store, interceptor 401/403, route guard theo vai trò; layout storefront + layout portal (menu theo vai trò); trang 403/404 | 🔴 |
| FE1 | Design system: màu, typography, Button/Input/Select/Table/Modal/Toast/Pagination, form validation | 🔴 |
| FE2 | Dựng mock API (MSW) từ file API; wireframe storefront (home, list, detail, giỏ, checkout) | 🟡 |
| FE3 | Wireframe portal (đơn, kho, POS) + dữ liệu mock cho Staff | 🟡 |

**Cổng P0**
- [ ] Cả nhóm chạy được `docker compose up`
- [ ] Đăng nhập được Admin seed, FE gọi được `/me`
- [ ] ERD đã chốt, `vector(N)` đã chốt
- [ ] Mỗi người đã đi qua một PR đầu tiên theo đúng quy trình Git

---

### P1: Định danh + Danh mục (19–22/12)

**Track BE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| BE1 | Auth khách: đăng ký, xác thực email, đăng nhập/đăng xuất, quên mật khẩu (OTP + đặt lại); Google OAuth | 🔴 |
| BE1 | Đăng nhập nội bộ (username + password, tự sinh username, rate limit, khóa tạm, đổi mật khẩu bắt buộc); middleware vai trò + Policy cấp bậc; `/me`, sổ địa chỉ | 🔴 |
| BE1 | Facebook OAuth | ⚪ |
| BE2 | Catalog công khai: danh sách, lọc, sắp xếp, tìm kiếm, chi tiết, liên quan, danh mục, thương hiệu, gợi ý tìm kiếm | 🔴 |
| BE2 | Catalog nội bộ: CRUD sản phẩm/biến thể/ảnh/danh mục/thương hiệu, ẩn/hiện, import | 🔴 |
| BE3 | Hoàn thiện scraper, làm sạch, **seed 80–100 sản phẩm trước 21/12**; lệnh import | 🔴 |
| BE3 | Banner + trang nội dung (FAQ, bảo hành, đổi trả): API công khai + CRUD | 🟡 |

**Track FE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| FE1 | Trang đăng ký, đăng nhập, xác thực email, quên mật khẩu/OTP/đặt lại; nút đăng nhập Google/Facebook; đăng nhập nội bộ + màn hình bắt buộc đổi mật khẩu | 🔴 |
| FE2 | Trang chủ (banner, nổi bật), danh sách + bộ lọc + tìm kiếm + phân trang, chi tiết sản phẩm (chọn biến thể, thư viện ảnh), điều hướng danh mục | 🔴 |
| FE2 | So sánh sản phẩm | ⚪ |
| FE3 | Portal quản lý sản phẩm: danh sách, form tạo/sửa, biến thể, tải ảnh; CRUD danh mục và thương hiệu | 🔴 |

**Cổng P1 (22/12)**
- [ ] Đăng ký/đăng nhập khách và nội bộ chạy, phân quyền đúng
- [ ] Duyệt/lọc/tìm/xem chi tiết sản phẩm với dữ liệu thật
- [ ] Manager CRUD được sản phẩm
- [ ] Seed ≥ 80 sản phẩm

---

### P2: Mua hàng online, COD (23–27/12)

**Track BE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| BE1 | `InventoryService` thật (giữ/trừ/hoàn kho, khóa dòng, ghi movements) **xong trước 24/12**; API xem tồn kho; seed tồn kho | 🔴 |
| BE1 | Quản lý tài khoản nội bộ (tạo, đặt lại mật khẩu, khóa/mở khóa), quản lý khách hàng (Admin); listener ghi audit log | 🔴 |
| BE2 | Giỏ hàng + yêu thích (gồm gộp giỏ sau đăng nhập); `checkout/quote` | 🔴 |
| BE2 | Tạo đơn (COD, giữ kho), danh sách/chi tiết/timeline, sửa đơn khi chờ xác nhận, hủy đơn; máy trạng thái + lịch sử | 🔴 |
| BE2 | API xử lý đơn nội bộ: danh sách, xác nhận, từ chối, đổi trạng thái, leo thang | 🔴 |
| BE3 | RAG v1: đồng bộ sản phẩm → chia đoạn → embedding → lưu pgvector; truy xuất top-k; prompt hệ thống; API phiên chat + tin nhắn (chưa stream) | 🔴 |

**Track FE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| FE1 | Admin: danh sách tài khoản nội bộ, tạo (hiện username + mật khẩu tạm một lần), đặt lại mật khẩu, khóa/mở khóa; danh sách khách hàng | 🔴 |
| FE1 | Trang nhật ký audit | 🟡 |
| FE2 | Giỏ hàng, yêu thích, checkout (chọn địa chỉ, phương thức, tóm tắt tiền), trang đặt hàng thành công | 🔴 |
| FE2 | Đơn của tôi: danh sách, chi tiết, timeline, sửa, hủy; hồ sơ + sổ địa chỉ | 🔴 |
| FE3 | Màn hình Staff xử lý đơn: danh sách (lọc theo trạng thái), chi tiết, xác nhận/từ chối/đổi trạng thái, leo thang | 🔴 |

**Cổng P2 (27/12, tag `v0.1.0`)**
- [ ] Khách đăng ký → xem sản phẩm → giỏ → đặt COD → Staff xác nhận và đổi trạng thái → khách xem timeline
- [ ] Tồn kho giữ/trừ/hoàn đúng
- [ ] Chatbot trả lời được câu hỏi sản phẩm qua API

---

### P3: Thanh toán, Kho, Coupon (28–31/12)

**Track BE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| BE1 | Kho: phiếu nhập/xuất, điều chỉnh + Manager duyệt, cảnh báo sắp hết, lịch sử biến động | 🔴 |
| BE1 | Notification: sự kiện (`OrderPlaced`, `OrderStatusChanged`) → mail xác nhận đơn/đổi trạng thái + thông báo trong app | 🔴 |
| BE2 | Stripe: tạo phiên thanh toán, webhook chống xử lý trùng, trạng thái thanh toán; hóa đơn PDF | 🔴 |
| BE2 | Hoàn tiền (Manager duyệt, gọi Stripe); duyệt đơn đặc biệt; yêu cầu đổi/trả | 🟡 |
| BE3 | `CouponService` thật (kiểm hạn, điều kiện, lượt dùng, hoàn lượt khi hủy) + CRUD coupon | 🟡 |
| BE3 | Chat: chuyển sang nhân viên (handoff), hàng chờ, nhận/đóng phiên, phản hồi hữu ích/không, đánh dấu câu chưa trả lời; CRUD kho tri thức + reindex | 🔴 |

**Track FE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| FE1 | Quản lý coupon, banner, trang nội dung (Manager) | 🟡 |
| FE2 | Luồng thanh toán Stripe + trang kết quả (thành công/thất bại), tải hóa đơn, ô nhập mã giảm giá, form yêu cầu đổi/trả, chuông thông báo | 🔴 |
| FE3 | Kho: danh sách tồn, sắp hết, lịch sử biến động, phiếu nhập/xuất, điều chỉnh + duyệt | 🔴 |
| FE3 | Màn hình Manager: duyệt hoàn tiền và đơn đặc biệt | 🟡 |

**Cổng P3 (31/12)**
- [ ] Stripe test chạy đủ: thành công, thất bại, webhook gửi lặp
- [ ] Áp được coupon ở checkout
- [ ] Staff nhập/xuất kho được
- [ ] Có hóa đơn PDF
- [ ] Mail xác nhận đơn đến Mailtrap

---

### P4: POS, Hỗ trợ, Chatbot hoàn chỉnh (1–3/1)

**Track BE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| BE1 | Khiếu nại: khách gửi/theo dõi, Staff xử lý, phân công, leo thang Manager, lịch sử xử lý | 🟡 |
| BE2 | POS lõi: tìm sản phẩm, giỏ POS, thanh toán tiền mặt/Stripe, tạo đơn `channel = pos`, trừ kho, xuất bill, yêu cầu + duyệt hủy bill | 🟡 |
| BE3 | Review: chỉ khi đã nhận hàng, tính điểm trung bình, Staff trả lời, Manager ẩn | 🟡 |
| BE3 | Chatbot nâng cao: stream (SSE), chống prompt injection, giới hạn tốc độ; tra cứu đơn qua chatbot cho khách đã đăng nhập | ⚪ |

**Track FE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| FE1 | Màn hình Staff/Manager: xử lý khiếu nại, kiểm duyệt đánh giá; quản lý kho tri thức chatbot (CRUD, reindex, câu hỏi chưa trả lời) | 🟡 |
| FE2 | Widget chat (bot + chuyển nhân viên) | 🔴 |
| FE2 | Form đánh giá; gửi khiếu nại + theo dõi tiến trình | 🟡 |
| FE3 | POS: tìm sản phẩm, giỏ, thanh toán, in bill, lịch sử bill, hủy bill; chat console cho Staff (hàng chờ, nhận, trả lời) | 🟡 |

**Cổng P4 (3/1, tag `v0.2.0`)**
- [ ] Đủ MVP + các phần "nên có" ở mức dùng được
- [ ] Khách chat với bot và chuyển được sang Staff
- [ ] Bán được một đơn tại quầy

---

### P5: Thống kê, hoàn thiện, kiểm thử (4–8/1)

**Track BE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| BE1 | Thống kê + xuất CSV/Excel; báo cáo vi phạm tài khoản (Admin xử lý) | 🟡 |
| BE1 | Rà soát phân quyền toàn hệ thống; kiểm thử rate limit/khóa tài khoản | 🔴 |
| BE2 | Sửa lỗi luồng đơn/thanh toán; kiểm thử webhook lặp; hiệu năng truy vấn (N+1, index) | 🔴 |
| BE2 | POS nâng cao: ca bán, giảm giá có hạn mức | ⚪ |
| BE3 | Đo chất lượng chatbot trên 30–50 câu hỏi mẫu; chỉnh prompt/chunking; chi phí token | 🔴 |

**Track FE**

| Ai | Việc | Ưu tiên |
|---|---|---|
| FE1 | Dashboard thống kê + nút xuất; màn hình báo cáo vi phạm (Admin) | 🟡 |
| FE2 | Responsive, trạng thái tải/lỗi/rỗng | 🔴 |
| FE2 | So sánh sản phẩm (nếu chưa làm) | ⚪ |
| FE3 | Hoàn thiện portal; kiểm thử luồng nhân viên | 🔴 |
| FE3 | POS nâng cao (nếu BE2 xong) | ⚪ |

**Cổng P5**
- [ ] **Feature freeze 6/1:** từ đây không thêm tính năng
- [ ] 7–8/1: chỉ sửa lỗi; mỗi người test luồng của người khác theo kịch bản demo
- [ ] **Code freeze 8/1**

---

### P6: Đóng gói, báo cáo, nộp (9–11/1)

| Track | Việc |
|---|---|
| BE | Sửa lỗi cuối; `migrate:fresh --seed` chạy sạch; README chạy bằng Docker; kiểm tra không lẫn khóa bí mật trong repo |
| FE | Sửa lỗi cuối; build production chạy được; chụp ảnh màn hình cho báo cáo |
| Cả nhóm | Mỗi người viết chương của mình (kiến trúc, ERD, API, ảnh chụp, kiểm thử); BE1 + FE1 tổng hợp PDF; diễn tập demo; tag `v1.0.0`; nộp bản tag |

**Cổng cuối**
- [ ] Source code + file báo cáo PDF đầy đủ
- [ ] Chạy sạch từ máy mới theo README
- [ ] Đã diễn tập demo ít nhất một lần
- [ ] Nộp trước hạn 11/01/2027

---

## 5. Công suất và đường cắt giảm

Ước lượng thô: phần 🔴 mỗi bên (BE, FE) cần khoảng **55–65 người-ngày**, trong khi 3 người trong khoảng 3,5 tuần chỉ có khoảng **60 người-ngày**. Nghĩa là phần 🔴 đã **vừa khít**; phần 🟡 chỉ làm được nếu đúng tiến độ.

**Thứ tự cắt khi trễ:**
1. ⚪ (Facebook, so sánh sản phẩm, POS nâng cao, stream chatbot, tra cứu đơn qua chatbot)
2. Báo cáo vi phạm tài khoản, thống kê nâng cao (giữ lại số liệu cơ bản)
3. Hoàn tiền tự động, duyệt đơn đặc biệt
4. Review, khiếu nại (chỉ giữ gửi + xem trạng thái)

**Đường găng:** `InventoryService` (BE1, trước 24/12) → Order (BE2) → Stripe/POS (BE2). BE2 giữ nhiều việc tuần tự nên là điểm nghẽn; nếu trễ, chuyển POS sang BE1 ở P4.

**Thay đổi nhân sự:** nếu nhóm mạnh BE hơn FE, có thể đổi sang 4 BE + 2 FE (FE2 giữ storefront, FE1 gộp Admin và portal).

---

## 6. Đồng bộ với `git-workflow.md`

Cần sửa nhẹ file Git cho khớp kế hoạch này:
- **Mục 9 (lịch tag):** giữ `v0.1.0` ngày 27/12 và `v0.2.0` ngày 3/1; thêm dòng **feature freeze 6/1**; code freeze vẫn 8/1.
- **Cặp review (mục 5.1):** đổi sang vòng cùng track như mục 2 ở trên (BE1→BE2→BE3→BE1, FE1→FE2→FE3→FE1).
- **`CODEOWNERS`:** theo track thay vì theo module: thư mục `backend/` do BE1 (trưởng BE) duyệt chung, `frontend/` do FE1 (trưởng FE) duyệt chung; `docker-compose.yml` và `.github/` giữ BE1; `docs/` giữ BE1 + FE1.
- **Mã module trong tên nhánh/scope commit:** giữ nguyên; chỉ cột "Phụ trách chính" đổi theo bảng phạm vi ở mục 1.
