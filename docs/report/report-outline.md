# Khung Báo Cáo Đồ Án (PDF): Shop Bán Xe Đạp MBike

- **Hạn nộp:** 11/01/2027 (bản hoàn chỉnh PDF + source code tag `v1.0.0`)
- **Đầu mối tổng hợp & định dạng PDF:** **Hà**
- **Mốc thời gian báo cáo:**
  - **P0 (16–18/12):** Chốt khung báo cáo & phân công chương.
  - **P1–P4 (19/12–03/01):** Từng thành viên ghi chú phần thiết kế, quy trình dữ liệu, ảnh chụp API/UI của service mình.
  - **P5 (04–08/01):** Rà soát nội dung từng chương, chụp ảnh màn hình sau feature freeze (06/01).
  - **P6 (09–10/01):** Nộp chương hoàn chỉnh cho Hà tổng hợp, xuất PDF và kiểm tra trước khi nộp.

---

## 1. Cấu trúc tổng thể báo cáo

1. **Trang bìa** (Tên đề tài, môn học, giảng viên hướng dẫn, danh sách 6 thành viên & MSSV, thời gian)
2. **Lời cảm ơn & Bảng phân công công việc**
3. **Mục lục, Danh mục hình ảnh, Danh mục bảng biểu**
4. **Chương 1: Tổng quan đề tài**
5. **Chương 2: Phân tích & Thiết kế hệ thống**
6. **Chương 3: Kiến trúc & Công nghệ triển khai**
7. **Chương 4: Chi tiết triển khai các phân hệ (Services)**
8. **Chương 5: Kiểm thử & Đánh giá kết quả**
9. **Chương 6: Kết luận & Hướng phát triển**
10. **Phụ lục** (Sơ đồ ERD chi tiết, Danh sách API / Swagger, Hướng dẫn cài đặt Docker)

---

## 2. Phân công viết chi tiết theo thành viên

| Chương / Mục | Nội dung chính | Người phụ trách | Ghi chú / Nguồn tham chiếu |
|---|---|---|---|
| **Trang bìa, Mục lục, Tổng hợp PDF** | Ghép file, đánh số trang, kiểm tra đồng bộ hình/bảng, xuất PDF | **Hà** | Đầu mối tổng hợp |
| **Chương 1: Tổng quan** | Bài toán shop bán xe đạp, mục tiêu, phạm vi, đối tượng sử dụng (Guest, User, Staff, Manager, Admin), bảng phân công | **Khoa** + **Hà** | Tham chiếu `bike-shop-system-design.md` |
| **Chương 2: Phân tích & Thiết kế** | Phân cấp vai trò & ma trận phân quyền, luồng nghiệp vụ chính (đặt hàng, tồn kho, POS, khiếu nại/leo thang), ERD tổng quan & chi tiết | **Long** (phân quyền) + **Khánh** (luồng đơn) + **Hà** (ERD tổng hợp) | Xuất ảnh ERD từ `docs/erd/bike-shop-erd.md` |
| **Chương 3: Kiến trúc & Hạ tầng** | Kiến trúc Modular Monolith (Laravel 13 + React 19 + PostgreSQL 16/pgvector), Docker Compose, CI/CD GitHub Actions, quy trình Git, Base FE & Design System | **Chính** (Base FE, Docker) + **Khoa** (Kiến trúc, Git/CI) | Tham chiếu `README.md`, `git-workflow.md` |
| **Chương 4.1: Account Service** | Auth khách (email/OTP/Google/Facebook), tài khoản nội bộ (`ad001`/`mg001`/`st001`), RBAC/Policy cấp bậc, Audit log, ảnh UI | **Long** | `feature/account-*` |
| **Chương 4.2: Catalog & Dữ liệu** | Nguồn cào, quy trình làm sạch & seed ≥ 80 sản phẩm, CRUD sản phẩm/biến thể/danh mục/thương hiệu, tìm kiếm/lọc, ảnh UI | **Huy** (Catalog) + **Khoa** (Scraper & Seed) | `tools/scraper/`, Catalog module |
| **Chương 4.3: Mua hàng & Thanh toán** | Giỏ hàng (gộp giỏ), Wishlist, Checkout/Quote, máy trạng thái đơn, Stripe PaymentIntent + Webhook idempotency, hoàn tiền, hóa đơn PDF | **Khánh** | Cart, Order, Payment modules |
| **Chương 4.4: Vận hành, Kho & POS** | Xử lý đơn nội bộ, `InventoryService` (giữ/trừ/hoàn kho, phiếu nhập/xuất, điều chỉnh), POS bán tại quầy & in bill | **Chính** | Ops, Inventory, POS modules |
| **Chương 4.5: Chatbot & RAG** | Pipeline RAG (pgvector `vector(N)`, HNSW, chunking, embedding), truy xuất top-k, handoff sang Staff, kho tri thức Manager, đánh giá 30–50 câu hỏi mẫu | **Khoa** | Chat & Knowledge modules |
| **Chương 4.6: Dịch vụ phụ & Thống kê** | `MailService` (Mailtrap), `CouponService`, Banner & Trang nội dung, Notification (app + mail), Review, Khiếu nại, Báo cáo vi phạm, Thống kê & Xuất CSV/Excel | **Hà** | Notify, Promo, Review, Complaint, Stats |
| **Chương 5: Kiểm thử & Kết quả** | Kịch bản kiểm thử chéo (P5), kết quả unit/feature test (`php artisan test`, CI), kiểm thử webhook/tồn kho/phân quyền, ảnh chụp demo | **Cả nhóm** (mỗi người test luồng chéo), **Hà** tổng hợp | Tham chiếu cổng P0–P6 |
| **Chương 6: Kết luận** | Kết quả đạt được so với mục tiêu, hạn chế tồn tại, hướng phát triển tiếp theo | **Khoa** + **Hà** | — |
| **Phụ lục** | Phụ lục A: ERD; Phụ lục B: API (`openapi.yaml` / `bike-shop-api-modules.md`); Phụ lục C: Hướng dẫn chạy Docker | **Hà** | — |

---

## 3. Quy chuẩn trình bày cho các thành viên khi gửi bài

- **Định dạng nộp nháp:** Markdown (`.md`) trong `docs/report/chapters/` hoặc Google Docs chuyển sang trước ngày **09/01/2027**.
- **Ảnh chụp màn hình:** Độ phân giải rõ nét (tối thiểu 1280px chiều rộng), đặt tên file theo chuẩn `<module>-<man-hinh>.png` (ví dụ `promo-coupon-manager.png`).
- **Sơ đồ:** Dùng Mermaid hoặc xuất PNG/SVG từ `mermaid.live` nền sáng.
- **Thuật ngữ:** Thống nhất tiếng Việt cho mô tả nghiệp vụ; giữ nguyên tiếng Anh cho tên bảng, cột, endpoint, trạng thái hệ thống (kèm giải thích).

