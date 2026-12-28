# Chương 4.2: Catalog & Dữ liệu — phần Scraper, Seed & Kho tri thức (Khoa)

> Phần này ghi lại quy trình thu thập, làm sạch dữ liệu, seed 80–100 sản phẩm vào Catalog và chuẩn hóa trang nội dung/chính sách vào kho tri thức. Phần CRUD Catalog do **Huy** viết; ghép chung vào Chương 4.2 khi Hà tổng hợp báo cáo.

## 1. Nguồn dữ liệu và nguyên tắc thu thập

| Hạng mục | Giá trị |
|---|---|
| Website nguồn | `https://xedap.vn` — cửa hàng xe đạp thể thao tại Việt Nam, trang công khai |
| `robots.txt` | `User-agent: *` / `Allow: /`, có sitemap → được phép thu thập |
| Danh mục | `xe-dap-dia-hinh`, `xe-dap-dua`, `xe-dap-nu`, `xe-dap-the-thao-duong-pho`, `xe-dap-tre-em` (không thu thập phụ kiện) |
| Phạm vi | Không đăng nhập, không tải ảnh về (chỉ lưu URL gốc), throttle 0,8–1,2 giây/request, có retry |
| Mục đích | Chỉ dùng cho mục đích học tập — đồ án MBike |

Trang nguồn là ứng dụng Next.js App Router nên dữ liệu sản phẩm nằm trong payload RSC (`self.__next_f.push`), không cần trình duyệt/selenium hay thư viện cào HTML ngoài. Scraper chạy bằng **Node.js ESM thuần** (`fetch` có sẵn của Node ≥ 20), đọc payload RSC → chuẩn hóa → ghi JSON.

Cấu trúc mã nguồn (`tools/scraper/`):

```text
src/
├── scrape.mjs              # CLI: gom URL, cào có throttle/retry, validate, ghi JSON + báo cáo
├── rsc.mjs                 # giải mã payload RSC Next.js → object sản phẩm / danh sách
├── normalize.mjs           # chuẩn hóa + validate + làm sạch dữ liệu
├── text.mjs                # decode entity, strip HTML, parse bảng thông số
└── sources/xedap.mjs       # cấu hình nguồn xedap.vn
tests/
├── normalize.test.mjs      # unit test các hàm chuẩn hóa
└── dataset.test.mjs        # kiểm tra chất lượng dataset đã sinh + đồng bộ bản seed
```

## 2. Quy trình làm sạch dữ liệu

1. **Giá:** `price`/`sale_price` là số nguyên VND ≥ 0. Trường khuyến mãi (`dealPrice`/`sellPrice`) chỉ được nhận làm `sale_price` khi `> 0` và `< price`, ngược lại đặt `null`. `base_price` của sản phẩm là giá thấp nhất sau khuyến mãi của các biến thể hợp lệ.
2. **Biến thể (SKU):** bỏ SKU rỗng hoặc `"0"` (nguồn dùng `"0"` cho hàng hết/placeholder); khử trùng theo SKU, giữ bản có nhãn thuộc tính đầy đủ hơn.
3. **Ảnh:** khử trùng theo URL; ảnh đầu tiên gắn `is_primary: true`; mỗi sản phẩm phải có ít nhất 1 ảnh.
4. **Mô tả & thông số:** `description` bỏ thẻ HTML, giải mã HTML entity, bỏ placeholder dạng `$27`, tối đa ~800 ký tự; nếu nguồn không có mô tả thì ghép câu mô tả từ tên, hãng, nhóm và nhãn biến thể. `specs` bóc từ bảng "Thông tin nhãn phụ" (key → value, bỏ hàng tiêu đề).
5. **Định danh & validate:** `slug` chỉ cho phép `[a-z0-9-]`, unique toàn bộ; SKU unique toàn cục; bản ghi lỗi hoặc thiếu dữ liệu bắt buộc không ghi vào `products` mà chuyển sang mảng `failed` kèm lý do (ví dụ URL cũ chuyển hướng về trang danh mục).

Lần cào ngày 17/12/2026 với `--limit 100 --delay 800` cho kết quả (`tools/scraper/output/products.json`, ~430 KB, bản sao đồng bộ tại `backend/database/seeders/data/products.json`):

| Chỉ số | Giá trị |
|---|---|
| Sản phẩm hợp lệ | **95** (mục tiêu P1: 80–100) |
| Biến thể (SKU) | **388** (unique 100%, không rỗng) |
| Ảnh | **1.445** (95 ảnh primary) |
| Trang lỗi/bỏ qua | 5 (trang sản phẩm cũ chuyển hướng về danh mục, nằm trong `failed`) |
| Thương hiệu | 11: RAPTOR 38, GIANT 26, Java 15, VINBIKE 3, LIV 3, MAX BIKE 3, Totem 2, MOSER 2, MOMENTUM 1, HYPER 1, MEREC 1 |
| Danh mục | Địa hình 43, Đua 37, Nữ 12, Thể thao đường phố 3, Trẻ em 0 |
| Loại xe (`bike_type`) | `mtb` 43, `road` 37, `touring` 15 |
| Thiếu `specs` | 46 sản phẩm nguồn không có bảng thông số |
| Mô tả dự phòng | 43 sản phẩm nguồn không có mô tả, được ghép từ dữ liệu cấu trúc |

> **Hạn chế cần ghi nhận:** `--limit 100` lấy tuần tự theo thứ tự danh mục (địa hình → đua → nữ → thể thao đường phố → trẻ em) nên 100 sản phẩm đầu chỉ rơi vào 4 danh mục đầu, danh mục `xe-dap-tre-em` được tạo nhưng chưa có sản phẩm. Chạy lại không giới hạn (`node src/scrape.mjs`) sẽ bổ sung nhóm trẻ em và các dòng còn lại mà không phải sửa pipeline.

## 3. Import dữ liệu đã làm sạch vào Catalog

Dữ liệu seed nằm trong `backend/database/seeders/data/products.json` (bản sao của `tools/scraper/output/products.json`; container backend chỉ mount thư mục `backend/` nên không đọc trực tiếp được `tools/`). Test tự động so khớp SHA-256 giữa hai file để tránh lệch nhau.

### 3.1. Thành phần

- **`CatalogImporter`** (`app/Modules/Catalog/Services/CatalogImporter.php`): nạp JSON vào các bảng `categories`, `brands`, `products`, `product_variants`, `product_images`.
- **Lệnh Artisan `catalog:import`** (`app/Modules/Catalog/Console/Commands/ImportCatalogCommand.php`), đăng ký trong `CatalogServiceProvider`:
  - `php artisan catalog:import` — đọc file seed mặc định;
  - `php artisan catalog:import --path=<file.json>` — đọc file khác (ví dụ output cào mới);
  - `php artisan catalog:import --dry-run` — chạy toàn bộ trong transaction rồi rollback, chỉ in bảng thống kê/cảnh báo để kiểm tra trước khi ghi.
- **`CatalogSeeder`** (`database/seeders/CatalogSeeder.php`): gọi importer với file seed mặc định; đã thêm vào `DatabaseSeeder` cùng `KnowledgeSeeder`.

### 3.2. Quy tắc import

1. **Danh mục & thương hiệu:** tạo theo `meta.categories` + sản phẩm (giữ tên tiếng Việt đúng chuẩn từ JSON), brand theo slug tên (`Str::slug`); khôi phục bản ghi soft-deleted nếu trùng slug.
2. **Idempotent:** khóa theo `slug` sản phẩm, `sku` biến thể, `(product_id, url)` ảnh. Chạy lại chỉ cập nhật, không nhân bản.
3. **Không ghi đè trạng thái quản lý:** sản phẩm đã tồn tại chỉ cập nhật nội dung (tên, giá, mô tả, specs, …), giữ nguyên `status` và `is_featured`; biến thể giữ nguyên `is_active` để không vô tình bật lại biến thể quản lý đã tắt.
4. **Kiểm tra dữ liệu trước khi ghi:** slug `[a-z0-9-]` và không trùng trong file; có tên, danh mục, thương hiệu, giá hợp lệ; biến thể bắt buộc có SKU (không rỗng/`"0"`, ≤ 100 ký tự, không trùng trong file hoặc thuộc sản phẩm khác) và giá hợp lệ; `sale_price` không hợp lệ bị bỏ thành `null` kèm cảnh báo. Sản phẩm không còn biến thể hợp lệ bị bỏ qua và ghi vào bảng thống kê "Bỏ qua".
5. **`base_price`:** luôn tính lại bằng `min(sale_price ?? price)` của các biến thể hợp lệ.
6. **Ảnh:** ảnh trong gallery gắn `variant_id` khi URL chỉ thuộc đúng 1 biến thể; ảnh riêng của biến thể không có trong gallery được thêm vào cuối với `variant_id` tương ứng; ảnh đầu tiên giữ `is_primary` theo dữ liệu nguồn.
7. **Trường `stock`:** bảng Catalog không có cột tồn kho (thuộc `InventoryService` — P2), nên importer bỏ qua và báo cáo số biến thể bị bỏ qua trường này (388).

Kết quả chạy thực tế trên PostgreSQL (Docker):

| Tình huống | Kết quả |
|---|---|
| `php artisan migrate:fresh --seed` | 5 danh mục, 11 thương hiệu, 95 sản phẩm `active`, 388 biến thể, 1.445 ảnh, 4 tài liệu kho tri thức |
| Chạy lại `php artisan catalog:import` | 0 tạo mới · 95 sản phẩm cập nhật · 388 biến thể cập nhật · 1.445 ảnh cập nhật (không nhân bản) |
| `php artisan catalog:import --dry-run` | In bảng thống kê, CSDL không thay đổi |
| API công khai | `GET /api/v1/products` trả `total = 95`; chi tiết sản phẩm, `/categories`, `/brands` trả đúng dữ liệu; `base_price` khớp giá thấp nhất của biến thể ở cả 95 sản phẩm |

## 4. Chuẩn hóa trang nội dung/chính sách vào kho tri thức

Các trang nội dung (giới thiệu, FAQ, chính sách bảo hành, chính sách đổi trả, …) do **Hà** quản lý ở bảng `pages` (`PromoSeeder`). Để chatbot RAG có thể chia đoạn và embedding ở P2, nhóm chuẩn hóa các trang này thành tài liệu `knowledge_documents`:

- **`PageKnowledgeNormalizer`** (`app/Modules/Chat/Services/PageKnowledgeNormalizer.php`): bỏ thẻ HTML, giải mã entity (`&nbsp;`, `&amp;`, …), chuyển `<br>`/đoạn thành xuống dòng, gom khoảng trắng thừa, giữ tối đa 1 dòng trống giữa các đoạn; ánh xạ `source_type` theo ERD: `faq` → `faq`; `warranty`, `return-policy`, `shipping-policy`, `payment-policy`, `privacy-policy` (và slug chứa `chinh-sach`/`bao-hanh`/`doi-tra`/…) → `policy`; còn lại → `manual`.
- **`PageKnowledgeSynchronizer`** (`app/Modules/Chat/Services/PageKnowledgeSynchronizer.php`): đọc các trang `is_published = true` trong bảng `pages`, khóa idempotent theo `(title, source_type)` — chưa có thì tạo, có rồi thì cập nhật `content`/`status = active`. Nếu bảng `pages` trống (chưa có `PromoSeeder`), dùng bản dự phòng `database/seeders/data/knowledge-pages.json` với cùng nội dung để nhánh phát triển chạy độc lập; khi PR trang nội dung của Hà được merge, lần chạy sau tự chuyển sang đọc bảng `pages`.
- **Lệnh `knowledge:sync-pages`** (`php artisan knowledge:sync-pages [--no-fallback]`) và **`KnowledgeSeeder`** (đã thêm vào `DatabaseSeeder`).

Kết quả seed: 4 tài liệu (`Về MBike Cycle Studio` — `manual`, `Câu hỏi thường gặp (FAQ)` — `faq`, `Chính sách bảo hành` — `policy`, `Chính sách đổi trả` — `policy`); chạy lại `knowledge:sync-pages` báo 0 tạo mới / 4 cập nhật.

## 5. Kiểm thử

| Bộ kiểm thử | Nội dung | Kết quả |
|---|---|---|
| `tools/scraper/tests/` (`node --test tests/`) | Hàm chuẩn hóa/validate, bỏ SKU rỗng/trùng, mô tả dự phòng, 4 test dataset (80–100 sản phẩm, slug/SKU unique, giá–ảnh hợp lệ, bản seed giống output) | 11 pass / 0 fail |
| `backend/tests/Feature/Modules/CatalogImportTest.php` | Import fixture (SKU trùng, sản phẩm lỗi, ảnh biến thể), idempotent, dry-run, file thiếu, seed 95 sản phẩm/388 biến thể/1.445 ảnh, so hash với output scraper, `base_price` khớp giá biến thể, API `total = 95` | Pass |
| `backend/tests/Feature/Chat/KnowledgeSeederTest.php` | Normalizer HTML/entity + ánh xạ `source_type`, ưu tiên bảng `pages` (bỏ trang nháp), idempotent, cập nhật nội dung, fallback khi `pages` trống, `--no-fallback` | Pass |
| Toàn bộ backend suite + `pint --test` | `php artisan test` trên PostgreSQL, chuẩn code | 66 passed / 2 skipped (511 assertions); pint PASS |

## 6. Hạn chế và hướng phát triển

- **Danh mục trẻ em trống** do lần cào dùng `--limit 100`; chạy lại scraper không giới hạn rồi `catalog:import` để bổ sung (importer tự xử lý idempotent).
- **46 sản phẩm thiếu `specs`, 43 sản phẩm mô tả dự phòng:** giới hạn từ nguồn, có thể bổ sung thủ công qua trang quản trị Catalog của Huy.
- **Tồn kho (`stock`)** chưa import vào Catalog vì thuộc module Inventory (P2 — Chính); khi Inventory sẵn sàng cần lệnh/phiếu nhập ban đầu riêng.
- **Ảnh chỉ lưu URL gốc** (không tải ảnh về) để tôn trọng nguồn và giữ repo nhẹ; khi triển khai thật nên tải về/CDN riêng.
- **Phụ thuộc `pages` của Promo:** khi PR nội dung của Hà merge, nên chạy `knowledge:sync-pages` để kho tri thức lấy trực tiếp nội dung quản trị thay vì file dự phòng; kiểm tra mapping slug mới nếu thêm trang chính sách.
- **Phối hợp:** Huy (Catalog) xem lại schema/rule import và `DatabaseSeeder` (PR của Hà cũng sửa `DatabaseSeeder` để thêm `PromoSeeder`, sẽ xung đột 1 dòng khi merge — giữ cả hai seeder); Hà xem lại nội dung/chuẩn hóa trang và phần báo cáo này.
