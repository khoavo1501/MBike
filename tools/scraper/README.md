# Scraper dữ liệu sản phẩm

Script cào dữ liệu sản phẩm (BE3 phụ trách), làm sạch rồi xuất JSON/CSV để seed vào CSDL.

- Chỉ commit mã nguồn và file JSON/CSV đã làm sạch.
- Không commit ảnh tải về (`output/images/`) hay file tạm (`.cache/`) — đã nằm trong `.gitignore`.
- Ghi rõ nguồn dữ liệu trong báo cáo; chỉ dùng cho mục đích học tập.

## Nguồn dữ liệu

| Mục | Giá trị |
|---|---|
| Website | `https://xedap.vn` (cửa hàng xe đạp tại Việt Nam, trang công khai) |
| `robots.txt` | Cho phép toàn bộ (`User-agent: *` / `Allow: /`), có sitemap |
| Danh mục cào | `xe-dap-dia-hinh`, `xe-dap-dua`, `xe-dap-nu`, `xe-dap-the-thao-duong-pho`, `xe-dap-tre-em` (không cào phụ kiện) |
| Cách lấy dữ liệu | Giải mã payload RSC của Next.js (`self.__next_f.push`) trên trang danh mục/sản phẩm, không cần trình duyệt |
| Phạm vi | Không cần đăng nhập, không tải ảnh về (chỉ lưu URL gốc), throttle giữa các request |
| Mục đích | Học tập — đồ án MBike |

Một số URL sản phẩm cũ trong sitemap/danh mục bị chuyển hướng về trang danh mục (đã ngừng bán); scraper ghi vào `failed` và bỏ qua.

## Cách chạy

Yêu cầu Node.js ≥ 20 (máy hiện có Node 26). Không cần cài thêm thư viện ngoài.

```bash
cd tools/scraper

# Cào mặc định: toàn bộ danh mục xe đạp (196 sản phẩm), ra output/products.json
node src/scrape.mjs

# Cào 100 sản phẩm đầu (đạt 95 sản phẩm hợp lệ), throttle 0.8 giây/request
node src/scrape.mjs --limit 100 --delay 800 --out output/products.json

# Chỉ cào một vài danh mục, giới hạn trang
node src/scrape.mjs --categories xe-dap-dia-hinh,xe-dap-tre-em --max-pages 2 --limit 20

# Chạy unit test
node --test tests/
# hoặc: npm test
```

Trên Windows PowerShell, `npm` có thể bị chặn bởi ExecutionPolicy — chạy trực tiếp `node` như trên là được.

### Tham số

| Tham số | Mặc định | Ý nghĩa |
|---|---|---|
| `--limit N` | `0` (không giới hạn) | Chỉ cào N sản phẩm đầu tiên trong danh sách gom được |
| `--max-pages N` | `0` | Giới hạn số trang mỗi danh mục |
| `--delay ms` | `1200` | Khoảng nghỉ giữa 2 request (ms) |
| `--categories a,b` | tất cả | Lọc danh mục theo slug |
| `--out file` | `output/products.json` | Đường dẫn file kết quả |
| `--help`, `-h` | | In hướng dẫn |

## Kết quả hiện tại

Lần cào ngày 17/12/2026 (`--limit 100 --delay 800`), file `output/products.json` (~430 KB):

| Chỉ số | Giá trị |
|---|---|
| Sản phẩm hợp lệ | **95** |
| Biến thể (SKU) | **388** (duy nhất 100%, không rỗng) |
| Ảnh | **1.445** (95 ảnh primary) |
| Bị bỏ qua | 5 (trang sản phẩm cũ redirect về danh mục) |
| Thương hiệu | RAPTOR 38, GIANT 26, Java 15, VINBIKE 3, LIV 3, MAX BIKE 3, Totem 2, MOSER 2, MOMENTUM 1, HYPER 1, MEREC 1 |
| Danh mục | Địa hình 43, Đua 37, Nữ 12, Thể thao đường phố 3, Trẻ em 0 |
| Loại xe | `mtb` 43, `road` 37, `touring` 15 |
| Thiếu `specs` | 46 sản phẩm nguồn không có bảng thông số |
| Mô tả dự phòng | 43 sản phẩm nguồn không có mô tả, được ghép từ tên + hãng + nhóm + nhãn biến thể |

> Lưu ý: `--limit 100` lấy tuần tự theo thứ tự danh mục (địa hình → đua → nữ → thể thao đường phố → trẻ em) nên 100 sản phẩm đầu chỉ rơi vào 4 danh mục đầu, danh mục `xe-dap-tre-em` chưa có sản phẩm. Chạy không giới hạn sẽ lấy đủ 5 loại.

### Nạp vào Catalog backend

Khi đổi `output/products.json`, chép sang bản seed mà container backend đọc được (backend chỉ mount `./backend`):

```powershell
Copy-Item tools\scraper\output\products.json backend\database\seeders\data\products.json -Force
```

Sau đó import (importer idempotent theo slug sản phẩm / SKU / URL ảnh, không ghi đè `status`, `is_featured`, `is_active` do quản lý đặt; trường `stock` được bỏ qua vì thuộc Inventory — P2):

```powershell
docker compose exec backend php artisan catalog:import --dry-run   # xem thống kê, không ghi CSDL
docker compose exec backend php artisan catalog:import             # nạp/cập nhật dữ liệu
docker compose exec backend php artisan migrate:fresh --seed       # seed toàn bộ (gồm CatalogSeeder)
```

Hai file JSON phải giống nhau — `tests/dataset.test.mjs` (node) và `CatalogImportTest` (backend) đều kiểm tra điều này.

## Cấu trúc thư mục

```text
tools/scraper/
├── package.json
├── README.md
├── src/
│   ├── scrape.mjs              # CLI: gom URL, cào, validate, ghi JSON + báo cáo
│   ├── rsc.mjs                 # giải mã payload RSC Next.js -> object sản phẩm/danh sách
│   ├── normalize.mjs           # chuẩn hóa + validate + làm sạch dữ liệu
│   ├── text.mjs                # decode HTML entity, strip HTML, parse bảng thông số
│   └── sources/xedap.mjs       # cấu hình nguồn xedap.vn
├── tests/
│   ├── normalize.test.mjs      # unit test các hàm chuẩn hóa
│   └── dataset.test.mjs        # kiểm tra chất lượng dataset + đồng bộ bản seed
└── output/products.json        # dữ liệu đã làm sạch (được commit)
```

## Schema JSON đầu ra

```jsonc
{
  "meta": {
    "source": "xedap.vn",
    "source_home": "https://xedap.vn",
    "scraped_at": "2026-12-17T08:05:02.353Z",
    "purpose": "Chỉ dùng cho mục đích học tập (đồ án MBike).",
    "categories": ["xe-dap-dia-hinh", "..."],
    "total_products": 95,
    "total_variants": 388,
    "failed_count": 5
  },
  "products": [
    {
      "name": "Xe Đạp Địa Hình MTB RAPTOR Titan 3 - Phanh Đĩa, Bánh 27.5 Inch",
      "slug": "xe-dap-dia-hinh-mtb-raptor-titan-3-phanh-dia-banh-27-5-inch",
      "brand": "RAPTOR",
      "category": "Xe đạp địa hình",
      "category_slug": "xe-dap-dia-hinh",
      "bike_type": "mtb",                  // mtb | road | touring | folding | kids | city
      "base_price": 4990000,               // VND, số nguyên >= 0, lấy giá bán thấp nhất có khuyến mãi
      "description": "Thông tin nhãn phụ ...", // đã strip HTML, tối đa 800 ký tự
      "specs": { "Nhà sản xuất": "...", "Năm sản xuất": "2026" },
      "source_url": "https://xedap.vn/shop/<slug>/",
      "source": "xedap.vn",
      "images": [{ "url": "https://api.xedap.vn/products/...", "is_primary": true }],
      "variants": [
        {
          "sku": "6918068021605",
          "frame_size": "M",               // null nếu "One size"
          "color": "Black/Red",
          "label": "Black/Red / M",
          "price": 6990000,                // VND
          "sale_price": 4990000,           // null nếu không giảm giá
          "stock": 3,
          "images": ["https://api.xedap.vn/products/..."]
        }
      ]
    }
  ],
  "failed": [
    { "slug": "...", "category": "...", "reason": "không tìm thấy dữ liệu sản phẩm trong trang" }
  ]
}
```

Trường `category_slug` và `source` được thêm ở bước cào (`scrape.mjs`), các trường còn lại do `normalizeProduct` tạo.

## Quy tắc làm sạch

- Giá là số nguyên VND; `dealPrice`/`sellPrice` chỉ được nhận là `sale_price` khi `> 0` và `< price`; nếu không thì `sale_price = null`. `base_price` = giá thấp nhất sau khuyến mãi của các biến thể.
- Bỏ biến thể có SKU rỗng hoặc `"0"` (nguồn dùng `"0"` cho hàng hết/placeholder).
- Khử trùng biến thể theo SKU: giữ bản có nhãn thuộc tính đầy đủ hơn (ưu tiên bản còn hàng nếu ngang nhau).
- Khử trùng ảnh theo URL; ảnh đầu tiên là `is_primary: true`.
- `description` bỏ placeholder dạng `$27`; nếu nguồn không có mô tả thì ghép câu mô tả từ tên, hãng, nhóm và nhãn biến thể.
- `specs` bóc từ bảng "Thông tin nhãn phụ" (key → value, bỏ hàng tiêu đề).
- `slug` chỉ cho phép `[a-z0-9-]`; SKU unique toàn cục và trong từng sản phẩm; mỗi sản phẩm phải có ít nhất 1 biến thể, giá hợp lệ.
- Bản ghi lỗi không ghi vào `products` mà nằm trong `failed` kèm lý do; cuối lần chạy in báo cáo số sản phẩm/biến thể/lỗi.
