# MBike - Shop bán xe đạp

Monorepo cho dự án shop bán xe đạp: **Laravel API** (backend) + **ReactJS** (frontend) + **PostgreSQL 16 + pgvector**, chạy chung bằng Docker Compose.

## Cấu trúc

```
backend/            Laravel 13 API (Sanctum + spatie/laravel-permission)
frontend/           React 19 + Vite (react-router, axios, zustand)
tools/scraper/      Script cào dữ liệu sản phẩm (BE3)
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

## Phân công P0 (16–18/12)

Chi tiết ở [docs/phase-plan.md](docs/phase-plan.md). Nền tảng repo (docs, `.github`, `docker-compose.yml`, Laravel skeleton, React scaffold) đã nằm trên `develop` (đã squash-merge qua các nhánh `chore/infra-*` và `docs/docs-*`).

Nhánh `feature/*` đã tạo sẵn cho từng người trong P0 (tách từ `develop`):

| Người | Việc P0 còn lại | Nhánh |
|---|---|---|
| BE1 | Account/RBAC, migration lõi, seeder Admin `ad001`, MailService, interface InventoryService/CouponService | `feature/account-auth-rbac` |
| BE2 | Migration Catalog, Cart, Order, Payment theo ERD | `feature/catalog-order-payment-schema` |
| BE3 | Scraper v1, chốt `vector(N)`, migration Chatbot/RAG | `feature/chat-rag-scraper-schema` |
| FE1 | Auth store nối API, route guard hoàn chỉnh, design system, trang 403/404 | `feature/account-auth-ui` |
| FE2 | Mock API (MSW) + wireframe storefront | `feature/catalog-storefront-mock` |
| FE3 | Wireframe portal + mock dữ liệu Staff | `feature/ops-portal-mock` |

> Lưu ý: nhánh remote `feat/Chinh-build-fe-ui` đang dựng FE trong thư mục `FE/`, chưa merge. Cần thống nhất đưa về `frontend/` theo `git-workflow.md` trước khi tích hợp.

## Biến môi trường

Chỉ commit `.env.example`. Khóa thật (Stripe, Mailtrap, Google/Facebook OAuth, AI API) chia sẻ riêng trong nhóm chat/quản lý mật khẩu.
