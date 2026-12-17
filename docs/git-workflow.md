# Git Workflow: Shop bán xe đạp

Quy trình Git chung cho nhóm 6 người (Long, Khoa, Huy, Khánh, Chính, Hà; Khoa là trưởng nhóm). Dự án dùng monorepo: Laravel (backend) + ReactJS (frontend) + PostgreSQL. Giả định repo đặt trên **GitHub**; nếu dùng GitLab thì đổi "Pull Request" thành "Merge Request", các nguyên tắc giữ nguyên.

> **Tóm tắt 10 dòng**
> 1. Chỉ có 2 nhánh dài hạn: `main` (ổn định, để nộp) và `develop` (tích hợp).
> 2. Mỗi việc một nhánh `feature/<module>-<mô-tả>` tách từ `develop`.
> 3. **Không ai push thẳng** vào `develop` hoặc `main`; mọi thay đổi đi qua Pull Request.
> 4. Mỗi PR cần **ít nhất 1 người duyệt** theo cặp review chéo và **CI xanh**.
> 5. Merge `feature → develop` bằng **Squash and merge**; `develop → main` bằng **Merge commit**.
> 6. Commit theo chuẩn **Conventional Commits**: `feat(order): add cancel order endpoint`.
> 7. PR nhỏ (dưới khoảng 400 dòng thay đổi), mở sớm, sửa nhanh.
> 8. Không bao giờ commit `.env`, khóa API, mật khẩu.
> 9. Migration đã merge thì **không sửa**, chỉ tạo migration mới.
> 10. Code freeze ngày **8/1/2027**, sau đó chỉ sửa lỗi.

---

## 1. Cấu trúc repository

```
bike-shop/
├── backend/                 # Laravel API
│   ├── app/
│   ├── database/
│   │   ├── migrations/
│   │   └── seeders/
│   ├── tests/
│   └── .env.example
├── frontend/                # ReactJS (storefront + portal nội bộ)
│   ├── src/
│   └── .env.example
├── tools/
│   └── scraper/             # script cào dữ liệu (chỉ commit mã nguồn + JSON đã làm sạch)
├── docs/
│   ├── api/                 # bike-shop-api-modules.md, Postman/Swagger
│   ├── erd/                 # bike-shop-erd.md
│   └── design/              # bike-shop-system-design.md
├── .github/
│   ├── workflows/ci.yml
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── CODEOWNERS
├── docker-compose.yml
├── .gitignore
└── README.md
```

**Quy ước:**
- Một repo duy nhất để một PR có thể sửa cả BE và FE của cùng một tính năng.
- Tài liệu thiết kế nằm trong `docs/` và được cập nhật **cùng PR** khi đổi API hoặc ERD.
- Dữ liệu cào: commit mã nguồn scraper và file JSON/CSV đã làm sạch (nhỏ). **Không commit ảnh tải về**; lưu đường dẫn ảnh gốc hoặc để trong `storage/` đã nằm trong `.gitignore`.

---

## 2. Chiến lược nhánh

```
main      ●────────────────●──────────────────────●  (tag v0.1.0, v0.2.0, v1.0.0)
           \              /                      /
develop     ●──●──●──●──●──●──●──●──●──●──●──●──●
              \   /  \    /     \     /
feature/*      ●─●    ●──●       ●───●
```

| Nhánh | Vai trò | Ai được ghi | Ghi chú |
|---|---|---|---|
| `main` | Bản ổn định, dùng để demo và nộp | Chỉ qua PR từ `develop` (hoặc `hotfix/*`), do trưởng nhóm (Khoa) merge | Mỗi lần merge gắn tag phiên bản |
| `develop` | Nhánh tích hợp hằng ngày | Chỉ qua PR từ `feature/*`, `fix/*` | Luôn phải chạy được (build + test xanh) |
| `feature/*` | Một tính năng/việc nhỏ | Người làm việc đó | Tách từ `develop`, xóa sau khi merge |
| `fix/*` | Sửa lỗi trên `develop` | Người sửa | Tách từ `develop` |
| `hotfix/*` | Sửa lỗi khẩn trên `main` | Trưởng nhóm (Khoa) hoặc người được giao | Tách từ `main`, merge về `main` rồi merge ngược vào `develop` |

Với thời gian ~4 tuần, **không dùng** nhánh `release/*`; tag trực tiếp trên `main` là đủ.

### 2.1. Quy tắc đặt tên nhánh

Dạng: `<loại>/<module>-<mô-tả-ngắn-gạch-nối>`, chữ thường, không dấu.

| Loại | Dùng khi |
|---|---|
| `feature` | Tính năng mới |
| `fix` | Sửa lỗi |
| `hotfix` | Sửa lỗi khẩn trên `main` |
| `docs` | Chỉ sửa tài liệu |
| `chore` | Cấu hình, hạ tầng, dọn dẹp |
| `refactor` | Cải tổ code, không đổi hành vi |

**Mã module dùng làm scope và tên nhánh:**

| Mã | Module | Phụ trách chính |
|---|---|---|
| `account` | Auth, tài khoản, phân quyền, audit log | Long |
| `infra` | Docker, CI, cấu hình repo, base FE dùng chung | Chính |
| `catalog` | Sản phẩm, danh mục, thương hiệu | Huy |
| `cart` | Giỏ hàng, yêu thích | Khánh |
| `order` | Đơn hàng (phía khách) | Khánh |
| `payment` | Stripe, hoàn tiền, hóa đơn | Khánh |
| `ops` | Xử lý đơn nội bộ | Chính |
| `inventory` | Kho | Chính |
| `pos` | Bán tại quầy | Chính |
| `chat` | Chatbot, RAG, chat nhân viên, kho tri thức | Khoa |
| `data` | Cào dữ liệu, làm sạch, seed, import | Khoa |
| `promo` | Coupon, banner, trang nội dung | Hà |
| `review` | Đánh giá | Hà |
| `complaint` | Khiếu nại, báo cáo vi phạm | Hà |
| `notify` | Thông báo, mail | Hà |
| `stats` | Thống kê, xuất dữ liệu | Hà |
| `docs` | Tài liệu, báo cáo, Swagger | Hà |

**Ví dụ:**
- `feature/account-staff-login`
- `feature/inventory-reserve-service`
- `feature/payment-stripe-webhook`
- `fix/order-cancel-wrong-status`
- `chore/infra-github-actions`

**Quy tắc sống của nhánh:** mỗi nhánh tồn tại **tối đa 2–3 ngày**. Việc lớn phải chia nhỏ thành nhiều nhánh/PR để tránh xung đột dồn lại.

---

## 3. Quy trình làm việc hằng ngày

### 3.1. Cài đặt lần đầu

```bash
git clone <url-repo> bike-shop
cd bike-shop
git checkout develop

git config user.name  "Họ Tên"
git config user.email "email-gan-voi-github@example.com"
git config pull.rebase true        # pull luôn rebase, tránh merge commit thừa
git config rebase.autoStash true
```

### 3.2. Bắt đầu một việc mới

```bash
git checkout develop
git pull origin develop                      # luôn cập nhật trước khi tách nhánh
git checkout -b feature/cart-merge-guest-cart
```

### 3.3. Trong lúc làm

```bash
git add -p                                   # chọn từng phần để commit gọn
git commit -m "feat(cart): merge guest cart after login"
git push -u origin feature/cart-merge-guest-cart
```

- **Commit sớm, commit nhỏ**, mỗi commit là một thay đổi có nghĩa.
- Mỗi ngày làm việc nên **push ít nhất một lần** để người khác thấy và đề phòng mất máy.

### 3.4. Đồng bộ với `develop` trước khi mở PR

```bash
git fetch origin
git rebase origin/develop                    # đưa nhánh của mình lên đầu develop
# nếu có xung đột: sửa file, git add <file>, git rebase --continue
git push --force-with-lease                  # chỉ dùng cho nhánh feature CỦA RIÊNG MÌNH
```

> Chỉ rebase/force-push trên **nhánh cá nhân**. Không bao giờ force-push `develop` hoặc `main`.

### 3.5. Mở Pull Request

1. Mở PR **từ** `feature/...` **vào** `develop`.
2. Điền template PR (mục 5), gắn nhãn module, liên kết issue (`Closes #12`).
3. Chờ CI xanh, nhờ **người trong cặp review** duyệt.
4. Sửa theo góp ý bằng commit mới trên cùng nhánh.
5. Người **mở PR tự bấm Squash and merge** sau khi được duyệt và CI xanh, rồi xóa nhánh.

### 3.6. Sau khi merge

```bash
git checkout develop
git pull origin develop
git branch -d feature/cart-merge-guest-cart
```

---

## 4. Quy ước commit (Conventional Commits)

Định dạng:

```
<type>(<scope>): <mô tả ngắn, mệnh lệnh, không chấm cuối>

[thân: vì sao và thay đổi gì, tùy chọn]

[footer: Closes #12, BREAKING CHANGE: ...]
```

| Type | Dùng khi |
|---|---|
| `feat` | Thêm tính năng |
| `fix` | Sửa lỗi |
| `docs` | Chỉ đổi tài liệu |
| `refactor` | Cải tổ code, không đổi hành vi |
| `perf` | Tối ưu hiệu năng |
| `test` | Thêm/sửa test |
| `style` | Định dạng, không đổi logic |
| `build` | Thư viện, composer/npm |
| `ci` | Cấu hình CI |
| `chore` | Việc vặt (cấu hình, dọn dẹp) |
| `revert` | Hoàn tác commit |

**Scope** là mã module ở mục 2.1. **Mô tả:** tiếng Anh, thể mệnh lệnh, tối đa 72 ký tự (phần thân có thể viết tiếng Việt).

**Ví dụ tốt:**
```
feat(account): generate staff username by role prefix
fix(inventory): release reserved stock when order is rejected
feat(payment): ignore duplicate stripe webhook events
docs(erd): add pos_shifts table
test(order): cover edit order only when pending
chore(infra): add postgres service to ci
```

**Ví dụ chưa tốt:** `update`, `fix bug`, `done`, `abc`, `Merge branch 'develop' into ...` (do không rebase).

**Thay đổi phá vỡ tương thích** (ví dụ đổi tên cột, đổi hợp đồng API đã có người dùng):
```
refactor(order)!: rename orders.total to grand_total

BREAKING CHANGE: FE phải đổi field total -> grand_total
```

---

## 5. Pull Request

### 5.1. Quy tắc

| Quy tắc | Nội dung |
|---|---|
| Kích thước | Dưới ~400 dòng thay đổi (không tính file sinh tự động, lock file); lớn hơn thì chia nhỏ |
| Phạm vi | Một PR một mục đích |
| Người duyệt | Ít nhất **1 người** trong cặp review (Long↔Khoa, Huy↔Khánh, Chính↔Hà); PR đụng module của người khác phải có thêm **chủ module đó** duyệt; PR đổi hợp đồng API cần thêm chủ service tiêu thụ xem |
| Thời hạn duyệt | Trong vòng **24 giờ** (trong sprint cuối: 12 giờ) |
| CI | Phải xanh mới được merge |
| Cách merge | `feature/fix → develop`: **Squash and merge**. `develop → main`: **Create a merge commit** |
| Tiêu đề PR | Theo Conventional Commits, ví dụ `feat(pos): add pos cart checkout` (trở thành message commit sau khi squash) |
| Draft PR | Mở sớm dạng *Draft* khi cần góp ý giữa chừng |

### 5.2. Mẫu `.github/PULL_REQUEST_TEMPLATE.md`

```markdown
## Mô tả
<!-- Làm gì và vì sao. Liên kết issue: Closes #... -->

## Loại thay đổi
- [ ] feat  - [ ] fix  - [ ] refactor  - [ ] docs  - [ ] chore

## Module ảnh hưởng
<!-- account / catalog / cart / order / payment / ops / inventory / pos / chat / promo / review / complaint / notify / stats -->

## Cách kiểm tra
<!-- Các bước để người duyệt chạy thử, tài khoản/dữ liệu cần dùng -->
1.
2.

## Ảnh chụp màn hình (nếu có thay đổi giao diện)

## Checklist
- [ ] Đã rebase lên `develop` mới nhất, không có xung đột
- [ ] Đã chạy `php artisan migrate:fresh --seed` thành công (nếu có migration)
- [ ] Đã chạy test / lint ở BE và FE
- [ ] Đã kiểm tra phân quyền (đúng vai trò mới gọi được)
- [ ] Đã cập nhật tài liệu `docs/` (API / ERD) nếu đổi hợp đồng
- [ ] Không có `.env`, khóa API, mật khẩu, file lớn trong commit
```

### 5.3. Checklist cho người duyệt

- Có đúng phạm vi, không lẫn việc khác?
- **Phân quyền:** route có middleware vai trò + Policy cấp bậc chưa?
- **Dữ liệu:** validate đầu vào đủ chưa? Dùng transaction cho thao tác nhiều bảng (đơn hàng, kho, thanh toán)?
- **Kho/tiền:** có chống thao tác trùng (khóa dòng, idempotency webhook)?
- **Migration:** đặt tên đúng, có `down()`, không sửa migration cũ?
- **Hiệu năng:** có N+1 query, thiếu index?
- **Bảo mật:** không lộ khóa, không trả về trường nhạy cảm (mật khẩu, token)?
- **FE:** xử lý trạng thái tải/lỗi, route guard theo vai trò?
- Có test cho logic quan trọng?
- Tài liệu API/ERD đã cập nhật?

**Cách góp ý:** nêu rõ mức độ (`blocking:` phải sửa, `nit:` chi tiết nhỏ, `question:` hỏi lại), góp ý vào code chứ không vào người.

---

## 6. Bảo vệ nhánh (Branch protection)

Vào *Settings → Branches* (GitHub), tạo rule cho hai nhánh:

| Thiết lập | `develop` | `main` |
|---|---|---|
| Require a pull request before merging | ✅ | ✅ |
| Required approvals | 1 | 1 (người merge là trưởng nhóm Khoa) |
| Require review from Code Owners | ✅ | ✅ |
| Require status checks to pass (CI) | ✅ | ✅ |
| Require branches to be up to date | ✅ | ✅ |
| Require conversation resolution | ✅ | ✅ |
| Restrict force pushes | ✅ chặn | ✅ chặn |
| Allow deletions | ❌ | ❌ |
| Linear history (chỉ squash/rebase) | ✅ | tắt (để dùng merge commit) |

### `.github/CODEOWNERS` (mẫu)

Thay `@tv-long`...`@tv-ha` bằng tài khoản GitHub thật (`@khoavo1501` là tài khoản trưởng nhóm Khoa). Nếu cấu trúc thư mục khác, đổi đường dẫn tương ứng.

```
# Mặc định: trưởng nhóm (Khoa)
*                                   @khoavo1501

# Backend theo service (chủ service duyệt)
/backend/app/Modules/Account/       @tv-long
/backend/app/Modules/Catalog/       @tv-huy
/backend/app/Modules/Cart/          @tv-khanh
/backend/app/Modules/Order/         @tv-khanh
/backend/app/Modules/Payment/       @tv-khanh
/backend/app/Modules/Ops/           @tv-chinh
/backend/app/Modules/Inventory/     @tv-chinh
/backend/app/Modules/Pos/           @tv-chinh
/backend/app/Modules/Chat/          @khoavo1501
/backend/app/Modules/Promo/         @tv-ha
/backend/app/Modules/Review/        @tv-ha
/backend/app/Modules/Complaint/     @tv-ha
/backend/app/Modules/Notify/        @tv-ha
/backend/app/Modules/Stats/         @tv-ha
/tools/scraper/                     @khoavo1501

# Frontend theo service (chủ service duyệt)
/frontend/src/features/account/     @tv-long
/frontend/src/features/catalog/     @tv-huy
/frontend/src/features/cart/        @tv-khanh
/frontend/src/features/order/       @tv-khanh
/frontend/src/features/payment/     @tv-khanh
/frontend/src/features/ops/         @tv-chinh
/frontend/src/features/inventory/   @tv-chinh
/frontend/src/features/pos/         @tv-chinh
/frontend/src/features/chat/        @khoavo1501
/frontend/src/features/promo/       @tv-ha
/frontend/src/features/review/      @tv-ha
/frontend/src/features/complaint/   @tv-ha
/frontend/src/features/notify/      @tv-ha
/frontend/src/features/stats/       @tv-ha

# Base FE dùng chung: Chính duyệt
/frontend/src/components/           @tv-chinh
/frontend/src/layouts/              @tv-chinh
/frontend/src/api/                  @tv-chinh
/frontend/src/store/                @tv-chinh
/frontend/src/router.jsx            @tv-chinh
/frontend/src/styles/               @tv-chinh

# Dùng chung: cần trưởng nhóm duyệt (infra: Chính duyệt)
/backend/database/migrations/       @khoavo1501
/docker-compose.yml                 @tv-chinh
/.github/                           @khoavo1501
/docs/                              @tv-ha @khoavo1501
```

---

## 7. Quy tắc riêng cho Laravel/React

### 7.1. Migration và Seeder

- Tạo bằng `php artisan make:migration`; **không đặt tay tên hay timestamp**.
- **Đã merge vào `develop` thì không sửa**; muốn đổi thì tạo migration mới (`add_xxx_to_orders_table`).
- Bảng thuộc module của ai thì người đó sở hữu. Nếu cần thêm/sửa cột ở bảng của người khác, **nhắn chủ module trước** và để chủ module duyệt PR.
- Migration luôn có `down()`; kiểm tra bằng `migrate:fresh --seed` trước khi mở PR.
- Seeder phải **chạy lại được nhiều lần** (dùng `updateOrCreate`/`upsert`), không phụ thuộc dữ liệu có sẵn trên máy một người.
- Hai người cùng tạo migration trong một ngày không xung đột (timestamp khác nhau), nhưng **thứ tự phụ thuộc khóa ngoại** phải đúng: xem thứ tự trong `bike-shop-erd.md`.

### 7.2. File lock và file sinh tự động

- `composer.lock`, `package-lock.json` **được commit**. Khi xung đột: lấy bản của `develop`, chạy lại `composer install` / `npm install`, rồi cài lại thư viện mình thêm.
- Không commit `vendor/`, `node_modules/`, `storage/*.key`, `public/build`, file log, file upload.
- Thêm thư viện mới: nêu lý do trong PR, cả nhóm cùng thấy vì ảnh hưởng đến `lock`.

### 7.3. Cấu hình và bí mật

- **Chỉ commit `.env.example`** (liệt kê đủ khóa, để giá trị mẫu rỗng/giả).
- Khóa thật (Stripe, Google/Facebook OAuth, AI API, Mailtrap) chia sẻ **riêng tư** (nhóm chat riêng hoặc trình quản lý mật khẩu), không dán vào issue/PR/commit.
- **Nếu lỡ commit khóa:** thu hồi/đổi khóa ngay lập tức, rồi mới dọn lịch sử. Xóa file ở commit sau là **không đủ** vì khóa vẫn còn trong lịch sử.

### 7.4. Hợp đồng API giữa các module

- Đổi endpoint/field trong `docs/api/` **cùng PR** với code.
- Đổi tên field hoặc xóa field đang được FE/module khác dùng phải báo trong nhóm chat trước và đánh dấu `BREAKING CHANGE`.
- Các service dùng chung (`InventoryService`, `CouponService`, `MailService`): giữ nguyên chữ ký hàm đã công bố; muốn đổi thì thêm hàm mới, bỏ hàm cũ sau khi mọi người đã chuyển sang.

### 7.5. `.gitignore` tối thiểu

```
# Laravel
/backend/vendor/
/backend/.env
/backend/storage/*.key
/backend/storage/logs/
/backend/storage/app/public/*
/backend/public/storage
/backend/public/hot

# React
/frontend/node_modules/
/frontend/dist/
/frontend/.env
/frontend/.env.local

# Dữ liệu cào (ảnh tải về, file tạm)
/tools/scraper/output/images/
/tools/scraper/.cache/

# IDE / hệ điều hành
.idea/
.vscode/*
!.vscode/extensions.json
.DS_Store
Thumbs.db
```

---

## 8. CI (GitHub Actions)

Mỗi PR vào `develop`/`main` phải qua: lint + test backend, lint + build frontend. Mẫu `.github/workflows/ci.yml` (chỉnh phiên bản PHP/Node cho khớp dự án):

```yaml
name: CI

on:
  pull_request:
    branches: [develop, main]
  push:
    branches: [develop, main]

jobs:
  backend:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: backend
    services:
      postgres:
        image: pgvector/pgvector:pg16
        env:
          POSTGRES_DB: bikeshop_test
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U postgres"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    env:
      DB_CONNECTION: pgsql
      DB_HOST: 127.0.0.1
      DB_PORT: 5432
      DB_DATABASE: bikeshop_test
      DB_USERNAME: postgres
      DB_PASSWORD: postgres
    steps:
      - uses: actions/checkout@v4
      - uses: shivammathur/setup-php@v2
        with:
          php-version: "8.3"
          extensions: pdo_pgsql
          coverage: none
      - run: composer install --no-interaction --prefer-dist --no-progress
      - run: cp .env.example .env && php artisan key:generate
      - run: ./vendor/bin/pint --test          # kiểm tra định dạng code
      - run: php artisan migrate --force       # xác nhận migration chạy được
      - run: php artisan test

  frontend:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: frontend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
          cache-dependency-path: frontend/package-lock.json
      - run: npm ci
      - run: npm run lint
      - run: npm run build
```

**Gợi ý thêm (không bắt buộc):** `husky` + `lint-staged` để tự chạy lint trước khi commit; `commitlint` để chặn message sai chuẩn.

---

## 9. Phiên bản, tag và lịch phát hành

Dùng **Semantic Versioning** đơn giản: `vMAJOR.MINOR.PATCH`.

| Ngày | Việc | Tag |
|---|---|---|
| 18/12 | Chốt ERD, repo + Docker chạy được trên máy cả nhóm | — |
| 22/12 | Auth + RBAC, `InventoryService`, `CouponService` đã vào `develop` | — |
| 27/12 | Cuối Sprint 1: demo luồng đặt đơn COD + chatbot cơ bản. Merge `develop → main` | `v0.1.0` |
| 3/1 | Cuối Sprint 2: đủ MVP + phần "nên có". Merge `develop → main` | `v0.2.0` |
| **6/1** | **Feature freeze**: không thêm tính năng mới | — |
| **8/1** | **Code freeze**: chỉ nhận PR `fix/*` (lỗi), không thêm tính năng | — |
| 9–10/1 | Dự phòng, hoàn thiện báo cáo, đóng gói source | `v1.0.0` |
| **11/01/2027** | Hạn nộp | |

**Cách tag:**
```bash
git checkout main
git pull origin main
git merge --no-ff develop -m "chore(release): v0.1.0"   # hoặc dùng PR develop -> main
git tag -a v0.1.0 -m "Sprint 1 demo"
git push origin main --tags
```

**Hotfix trên `main`:**
```bash
git checkout main && git pull
git checkout -b hotfix/payment-webhook-crash
# sửa, commit, mở PR vào main, merge, tag v0.1.1
# sau đó merge ngược vào develop để không mất bản sửa
```

**Sau khi tag `v1.0.0`:** nộp **đúng bản tag** (hoặc file zip tạo từ tag), không nộp nhánh đang thay đổi.

---

## 10. Quản lý công việc kèm Git

Dùng **GitHub Projects** (bảng Kanban) với các cột: `Backlog → To do → In progress → In review → Done`.

- Mỗi đầu việc là một **Issue**, gắn nhãn module (`account`, `order`...), mức ưu tiên (`mvp`, `should`, `later`) và người phụ trách.
- Nhánh và PR liên kết issue bằng `Closes #<số>` để tự đóng khi merge.
- Cuối mỗi sprint: họp 30 phút, rà lại cột *Done*, chuyển việc dang dở sang sprint sau hoặc cắt giảm.
- Sprint cuối (4–8/1): chỉ giữ issue loại `bug` và `mvp`.

---

## 11. Xử lý tình huống thường gặp

| Tình huống | Cách xử lý |
|---|---|
| Commit nhầm vào `develop` ở máy mình (chưa push) | `git branch feature/xxx` giữ lại, rồi `git reset --hard origin/develop` |
| Lỡ commit vào sai nhánh (chưa push) | `git cherry-pick <sha>` sang nhánh đúng, rồi `git reset --hard HEAD~1` ở nhánh sai |
| PR bị xung đột | `git fetch && git rebase origin/develop`, sửa xung đột, `git push --force-with-lease` |
| Muốn hoàn tác một commit đã merge vào `develop` | `git revert <sha>` qua PR mới, không xóa lịch sử |
| Cần lấy tạm thay đổi của người khác | Checkout nhánh của họ (`git fetch && git checkout feature/...`); không sửa trực tiếp, hãy nhắn họ |
| Quên pull trước khi làm, push bị từ chối | `git pull --rebase`, sửa xung đột nếu có, push lại |
| `develop` bị hỏng (CI đỏ) | Người gây lỗi **sửa hoặc revert ngay** (ưu tiên số 1); trong lúc đó không merge PR khác |
| Hai người cùng sửa một file lớn (route, config) | Chia nhỏ PR, merge sớm; với file route/config, mỗi module dùng file riêng nếu có thể |
| Cần chia sẻ code dở dang | Push nhánh và mở **Draft PR**, không gửi file qua chat |

---

## 12. Bảng lệnh nhanh

```bash
# Xem trạng thái / lịch sử
git status
git log --oneline --graph --decorate -20

# Bắt đầu việc mới
git checkout develop && git pull
git checkout -b feature/<module>-<mô-tả>

# Cất tạm thay đổi
git stash push -m "wip"
git stash pop

# Sửa commit gần nhất (CHƯA push)
git commit --amend

# Gộp nhiều commit nhỏ trước khi mở PR (tùy chọn)
git rebase -i origin/develop

# Đồng bộ với develop
git fetch origin && git rebase origin/develop

# Đẩy nhánh sau khi rebase
git push --force-with-lease

# Dọn nhánh đã merge
git fetch -p
git branch --merged develop
git branch -d <ten-nhanh>
```

---

## 13. Những điều **không được làm**

- ❌ Push trực tiếp vào `develop` hoặc `main`.
- ❌ `git push --force` trên nhánh dùng chung (dùng `--force-with-lease` chỉ cho nhánh cá nhân).
- ❌ Commit `.env`, khóa Stripe/OAuth/AI API/Mailtrap, mật khẩu.
- ❌ Commit `vendor/`, `node_modules/`, file log, ảnh/dữ liệu lớn.
- ❌ Sửa migration đã được merge.
- ❌ Merge PR khi CI đỏ hoặc chưa được duyệt.
- ❌ Giữ nhánh sống quá 3 ngày mà không đồng bộ với `develop`.
- ❌ Sửa code của module người khác mà không báo và không nhờ họ duyệt.
- ❌ Thêm tính năng mới sau code freeze (8/1).

---

## 14. Việc cần làm ngay để thiết lập (trưởng nhóm Khoa + Chính, trước 18/12)

- [x] Tạo repo, cấu trúc thư mục mục 1, `README.md` hướng dẫn chạy bằng Docker
- [x] Tạo nhánh `develop` (còn cần đặt làm nhánh mặc định trên GitHub)
- [ ] Mời 5 thành viên (quyền Write), bật Branch protection cho `develop`, `main`
- [x] Thêm `.gitignore`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS`, `.github/workflows/ci.yml` (còn thay `@tv-*` bằng username GitHub thật)
- [ ] Tạo GitHub Project (Kanban) và nhãn module/ưu tiên
- [x] Đưa các file tài liệu (`bike-shop-system-design.md`, `bike-shop-api-modules.md`, `bike-shop-erd.md`) vào `docs/`
- [ ] Cả nhóm chạy thử toàn bộ quy trình bằng một PR "hello" (tạo nhánh, commit đúng chuẩn, PR, review, squash merge)
