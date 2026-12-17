# MBike - Shop bán xe đạp

Monorepo cho dự án shop bán xe đạp: **Laravel API** (backend) + **ReactJS** (frontend) + **PostgreSQL 16 + pgvector**, chạy chung bằng Docker Compose.

## Cấu trúc

```
backend/            Laravel 13 API (Sanctum + spatie/laravel-permission)
frontend/           React 19 + Vite (react-router, axios, zustand)
tools/scraper/      Script cào dữ liệu sản phẩm (Khoa - Chatbot + Dữ liệu)
docs/
  design/           bike-shop-system-design.md
  api/              bike-shop-api-modules.md
  erd/              bike-shop-erd.md
  git-workflow.md   Quy trình Git, nhánh, commit, PR
  phase-plan.md     Kế hoạch theo phase P0-P6 và phân công
.github/            CI, PR template, CODEOWNERS
docker-compose.yml  db (pgvector:pg16) + backend (:8000) + frontend (:5173)
```

## Chạy nhanh bằng Docker

Yêu cầu: Docker Desktop đang chạy.

```bash
docker compose up --build
```

- API: http://localhost:8000 (kiểm tra http://localhost:8000/api/v1/health)
- Frontend: http://localhost:5173 (Vite proxy `/api` sang backend)
- PostgreSQL: `localhost:5432`, db/user/pass mặc định `mbike` / `mbike` / `secret`

Lần đầu container backend tự tạo `.env`, sinh `APP_KEY`, cài Composer và chạy migration. Có thể ghi đè biến trong file `.env` ở thư mục gốc (ví dụ `DB_PASSWORD`).

Dừng: `docker compose down` (thêm `-v` nếu muốn xóa dữ liệu DB).

## Chạy không dùng Docker

Cần PHP >= 8.3, Composer, Node >= 22 và PostgreSQL 16 (có extension `vector`).

```bash
# Backend
cd backend
copy .env.example .env        # macOS/Linux: cp .env.example .env
composer install
php artisan key:generate
php artisan migrate
php artisan serve             # http://localhost:8000

# Frontend (terminal khác)
cd frontend
copy .env.example .env
npm install
npm run dev                   # http://localhost:5173
```

## Kiểm tra trước khi mở PR

```bash
# Backend
cd backend
./vendor/bin/pint --test
php artisan test

# Frontend
cd frontend
npm run lint
npm run build
```

## Quy trình Git

Đọc kỹ [docs/git-workflow.md](docs/git-workflow.md). Tóm tắt:

- 2 nhánh dài hạn: `main` (ổn định, gắn tag) và `develop` (tích hợp).
- Mỗi việc một nhánh `feature/<module>-<mô-tả>` (hoặc `fix/`, `docs/`, `chore/`) tách từ `develop`, sống tối đa 2–3 ngày.
- Không push thẳng `develop`/`main`; mở PR, cần ít nhất 1 người duyệt và CI xanh.
- `feature → develop` dùng **Squash and merge**; `develop → main` dùng **Merge commit**, gắn tag `v0.1.0`, `v0.2.0`, `v1.0.0`.
- Commit theo Conventional Commits: `feat(order): add cancel order endpoint`.
- Không commit `.env`, khóa bí mật, `vendor/`, `node_modules/`.

## Phân công theo service (P0: 16–18/12)

Chi tiết ở [docs/phase-plan.md](docs/phase-plan.md). Mỗi người phụ trách **trọn một service (BE + FE của service đó)**, dùng base FE chung do Chính dựng. Nền tảng repo (docs, `.github`, `docker-compose.yml`, Laravel skeleton, React scaffold) đã nằm trên `develop` (squash-merge qua các nhánh `chore/infra-*` và `docs/docs-*`).

| Người | Service | Việc P0 còn lại | Nhánh P0 |
|---|---|---|---|
| **Khoa** (trưởng nhóm) | Chatbot + Dữ liệu | Scraper v1, chốt `vector(N)`, migration `chat_*` + `knowledge_*` | `feature/chat-rag-scraper-schema` |
| **Long** | Account | Migration lõi, seeder 4 vai trò + Admin `ad001`, đăng nhập nội bộ tối thiểu + `/me` | `feature/account-auth-rbac` |
| **Huy** | Catalog | Migration Catalog theo ERD | `feature/catalog-schema` |
| **Khánh** | Mua hàng + Thanh toán | Migration Cart, Order, Payment theo ERD | `feature/order-payment-schema` |
| **Chính** | Vận hành + base FE | Design system, guard/layout hoàn chỉnh, MSW base, wireframe portal, stub `InventoryService` | tiếp tục `feat/Chinh-build-fe-ui` (base FE) |
| **Hà** | Dịch vụ phụ + Tài liệu | `MailService`, stub `CouponService`, Swagger + `docs/api/`, khung báo cáo PDF | `feature/docs-api-report-outline` |

> Các nhánh `feature/catalog-order-payment-schema`, `feature/account-auth-ui`, `feature/catalog-storefront-mock`, `feature/ops-portal-mock` đã push trước khi đổi sang phân công theo service — sẽ được thay/xóa khi chốt nhánh mới. Nhánh `feat/Chinh-build-fe-ui` (FE trong thư mục `FE/`) giữ nguyên, Chính tiếp tục base FE trên đó rồi thống nhất đưa về `frontend/` trước khi tích hợp.

## Biến môi trường

Chỉ commit `.env.example`. Khóa thật (Stripe, Mailtrap, Google/Facebook OAuth, AI API) chia sẻ riêng trong nhóm chat/quản lý mật khẩu.
