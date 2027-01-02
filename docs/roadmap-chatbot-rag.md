# Lộ trình Chatbot + Dữ liệu (Khoa) — từ P0 đến P6

Tài liệu riêng cho service **Chatbot + Dữ liệu** (mã module `chat`, `data`). Đọc kèm `docs/phase-plan.md`, `docs/erd/bike-shop-erd.md` (mục 3.9), `docs/api/bike-shop-api-modules.md` (mục 10) và `docs/git-workflow.md`.

- **Người phụ trách:** Khoa (trưởng nhóm) — BE + FE của service Chatbot, scraper, dữ liệu seed, RAG.
- **Nhánh P0:** `feature/chat-rag-scraper-schema` (tách từ `develop`).
- **Cặp review:** Long ↔ Khoa (PR của Khoa do Long duyệt; PR đụng `docs/` nhờ Hà xem; PR đụng dữ liệu seed nhờ Huy xem).

---

## 1. Quyết định đã chốt (P0)

| Hạng mục | Quyết định | Ghi chú |
|---|---|---|
| Nhà cung cấp AI | **Gemini API (Google AI Studio, free tier)** | Khóa lưu trong `backend/.env`, không commit |
| Model embedding | **`gemini-embedding-001`** | Hỗ trợ output 128–3072 chiều, khuyến nghị 768/1536/3072 |
| Số chiều vector | **`vector(1536)`** — đặt `outputDimensionality=1536` | Cân bằng chất lượng/dung lượng; phải giữ cố định |
| Model chat | `gemini-3.5-flash-lite` (cấu hình qua `AI_CHAT_MODEL`) | Kiểm tra lại trong AI Studio model nào key của bạn gọi được; đổi `.env` nếu khác |
| Biến môi trường | `AI_API_KEY=`, `AI_CHAT_MODEL`, `AI_EMBEDDING_MODEL`, `AI_EMBEDDING_DIMENSIONS=1536` | Đã cập nhật trong `backend/.env.example` |
| Lưu trữ vector | pgvector: `knowledge_chunks.embedding vector(1536)` + index HNSW `vector_cosine_ops` | `CREATE EXTENSION IF NOT EXISTS vector` |

**Lưu ý về gói Google AI Plus:** gói subscription chỉ nâng hạn mức dùng trong giao diện AI Studio, **không tăng quota Gemini API** cho ứng dụng Laravel. Quota API free tier tính theo project, xem tại AI Studio → Rate limits; muốn tăng thì cần bật billing/credit API. Ước lượng free tier cho embedding khoảng 100 RPM / 1.000 RPD (kiểm tra lại theo project thực tế) — đủ cho 80–100 sản phẩm. Dữ liệu free tier có thể được dùng để cải thiện sản phẩm của Google; ghi rõ điều này trong báo cáo.

**Reserved cho giai đoạn sau:** khi gọi Gemini cần truyền `taskType` phù hợp (`RETRIEVAL_DOCUMENT` khi embed tài liệu, `RETRIEVAL_QUERY` khi embed câu hỏi) và `outputDimensionality=1536` ở **cả hai** phía; đổi model embedding bắt buộc re-embed toàn bộ.

---

## 2. P0 — Nền tảng (16–18/12/2026)

### 2.1. Mục tiêu và kết quả phải có

| # | Việc | Kết quả bàn giao | Ưu tiên |
|---|---|---|---|
| 1 | Chốt AI API, model embedding, `vector(1536)` | ERD + `.env.example` đã cập nhật, thông báo nhóm | 🔴 |
| 2 | Bật pgvector + migration `chat_*`, `knowledge_*` | `migrate:fresh` chạy sạch, có test kiểm tra bảng/cột/extension | 🔴 |
| 3 | Scraper v1 | Script chạy ra JSON sản phẩm mẫu đã làm sạch | 🔴 |
| 4 | Điều phối repo/CI + PR mẫu "hello" | Mời quyền Write, bảo vệ nhánh, Project + issue, PR mẫu đã merge | 🔴 |
| 5 | Duyệt PR đầu tiên của Long, hỗ trợ cổng P0 | Cả nhóm đạt cổng P0 ngày 18/12 | 🔴 |

### 2.2. Cách thực hiện

#### Bước 1 — Kiểm chứng API key (30 phút)

1. Tạo API key tại Google AI Studio, điền `AI_API_KEY=...` vào `backend/.env` (không commit).
2. Gọi thử `models/gemini-embedding-001:embedContent` với `outputDimensionality: 1536`, `taskType: RETRIEVAL_DOCUMENT`; xác nhận vector trả về đủ 1536 chiều.
3. Gọi thử `generateContent` với `AI_CHAT_MODEL` đã đặt; nếu 404/429 thì đổi model khác còn trong free tier.

```bash
# Ví dụ kiểm tra nhanh (điền key từ backend/.env)
curl -X POST "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent" \
  -H "x-goog-api-key: $AI_API_KEY" -H "Content-Type: application/json" \
  -d '{"model":"models/gemini-embedding-001","content":{"parts":[{"text":"Xe đạp địa hình"}]},"taskType":"RETRIEVAL_DOCUMENT","outputDimensionality":1536}'
```

#### Bước 2 — Migration `chat_*`, `knowledge_*` (1.5–2 giờ)

```powershell
git checkout feature/chat-rag-scraper-schema
git fetch origin
git pull --rebase origin develop
docker compose up -d db backend
docker compose exec backend php artisan make:migration enable_pgvector_extension
docker compose exec backend php artisan make:migration create_chat_sessions_table
docker compose exec backend php artisan make:migration create_chat_messages_table
docker compose exec backend php artisan make:migration create_knowledge_documents_table
docker compose exec backend php artisan make:migration create_knowledge_chunks_table
```

Tạo bảng theo ERD mục 3.9:

- **`chat_sessions`**: `id`, `user_id` (nullable, FK `users` — chờ migration Account của Long), `guest_token` unique, `status` (`bot`, `waiting_staff`, `with_staff`, `closed`, mặc định `bot`), `assigned_staff_id` (nullable), `handoff_reason`, `handoff_at`, `closed_at`, `created_at`; index `(status)`.
- **`chat_messages`**: `id`, `session_id` FK → `chat_sessions` (`CASCADE`), `sender_type` (`user`, `bot`, `staff`), `sender_id` (nullable), `content` text, `sources` jsonb, `feedback` (`helpful`, `unhelpful`, nullable), `is_unanswered` boolean default false, `created_at`; index `(session_id, created_at)` và index một phần `WHERE is_unanswered`.
- **`knowledge_documents`**: `id`, `title`, `source_type` (`product`, `faq`, `policy`, `manual`), `product_id` (nullable, index — **chưa đặt FK** tới `products`), `content` text, `status` (`active`, `archived`, mặc định `active`), `created_by`, `updated_by`, timestamps.
- **`knowledge_chunks`**: `id`, `document_id` FK → `knowledge_documents` (`CASCADE`), `chunk_index`, `content` text, `token_count`, `embedding` (vector 1536), `metadata` jsonb, `created_at`; index `(document_id)`.

Cột vector, extension và index HNSW viết bằng raw SQL:

```php
DB::statement('CREATE EXTENSION IF NOT EXISTS vector');
// trong migration create_knowledge_chunks_table:
DB::statement('ALTER TABLE knowledge_chunks ADD COLUMN embedding vector(1536)');
DB::statement('CREATE INDEX knowledge_chunks_embedding_hnsw ON knowledge_chunks USING hnsw (embedding vector_cosine_ops)');
// down(): DROP INDEX ..., DROP COLUMN embedding (chỉ khi bảng còn)
```

**Thứ tự khóa ngoại cần nhớ:** branch chưa có `users`/`products` theo ERD mới. Với `chat_sessions.user_id`, nếu chưa chờ được Long thì tạo cột `unsignedBigInteger` nullable có index và bổ sung FK bằng migration mới sau khi Account/Catalog merge vào `develop`. Không tạo FK chéo khi bảng đích chưa tồn tại, nếu không `migrate:fresh` của cả nhóm sẽ đỏ lúc ghép nhánh.

Viết ít nhất 1 test (ví dụ `tests/Feature/ChatSchemaTest.php`): sau `migrate` kiểm tra extension `vector` tồn tại, 4 bảng tồn tại, kiểu cột `knowledge_chunks.embedding` là `vector(1536)` và index HNSW có mặt. Mọi migration phải có `down()`.

#### Bước 3 — Scraper v1 (chiều 17/12)

1. **Chọn 1–2 nguồn** site bán xe đạp tiếng Việt có HTML server-render hoặc JSON-LD, `robots.txt` cho phép, không cần đăng nhập; ghi rõ nguồn và mục đích học tập trong `tools/scraper/README.md`.
2. **Viết script Node.js ESM** trong `tools/scraper/` (máy đã có Node, chạy độc lập): `src/scrape.mjs` → `src/normalize.mjs` → `output/products.json`. Dùng `fetch` có sẵn của Node, không cần thư viện ngoài (trang nguồn là Next.js App Router nên dữ liệu lấy từ payload RSC thay vì `cheerio`); throttle 0.8–2 giây/request, có retry; **không tải ảnh về** (chỉ lưu URL gốc, `output/images/` đã gitignore).
3. **Schema JSON đầu ra** khớp Catalog + RAG: `name`, `slug`, `brand`, `category`, `bike_type`, `base_price`, `description`, `specs` (object), `source_url`, `images[]`, `variants[]` (`frame_size`, `color`, `price`, `sale_price`, `sku`).
4. **Làm sạch:** giá là số nguyên VND ≥ 0, `sale_price <= price`, slug/SKU unique, dedupe theo `source_url`, bỏ bản ghi thiếu tên/giá; in báo cáo số bản ghi thành công/lỗi/bỏ qua.
5. Cập nhật `tools/scraper/README.md`: nguồn, ngày cào, cách chạy, schema JSON.

P0 chỉ cần script v1 + vài sản phẩm mẫu chạy thông. **Đủ 80–100 sản phẩm đã làm sạch là mục tiêu P1 trước 21/12.**

#### Bước 4 — Git, PR và việc trưởng nhóm (tối 17/12)

```powershell
# Đã xong và push:
#   02aa58a docs(chat): pin gemini embedding model and chat rag roadmap
#   456a922 feat(chat): add chat and knowledge schema with pgvector
# Còn lại: commit scraper v1 (không đưa backend/composer.lock do container sinh ra)
git add tools/scraper docs/roadmap-chatbot-rag.md
git commit -m "feat(data): add scraper v1 and chat rag roadmap"
git push
```

- Mở **Draft PR sớm** vào `develop`, gán reviewer **Long**; nhờ **Hà** xem vì đụng `docs/` (ERD). Chia 2–3 PR nhỏ dưới ~400 dòng thay đổi.
- Các việc trưởng nhóm (trước 18/12): mời 5 thành viên quyền Write; bật branch protection cho `develop`/`main` theo `git-workflow.md` mục 6; tạo GitHub Project Kanban + nhãn module/ưu tiên + issue P0 từng người; tạo một PR "hello" mẫu (nhánh `docs/docs-hello-pr`, nhờ Long duyệt, Squash and merge, xóa nhánh).

#### Bước 5 — Hoàn thiện và cổng P0 (18/12)

- Chạy kiểm tra trong container trước khi nhờ duyệt:

```powershell
docker compose exec backend ./vendor/bin/pint --test
docker compose exec backend php artisan test
docker compose exec backend php artisan migrate:fresh --seed
```

- Sửa theo review, merge PR (Squash and merge, xóa nhánh), kéo `develop` mới về.
- Chiều 18/12: rà cổng P0 cùng nhóm, kiểm tra thứ tự khóa ngoại giữa các migration (Account → Catalog → Coupon → Inventory → Cart → Order → Payment → Chat), kiểm tra không ai commit `.env`/khóa bí mật, họp demo cổng P0 30 phút.

### 2.3. Cổng P0 (phần của Khoa)

- [x] AI API + model embedding chốt, `vector(1536)` ghi trong ERD và `.env.example` (key đã kiểm chứng: `gemini-embedding-001` trả về 1536 chiều)
- [x] Extension `vector` bật, 4 bảng `chat_sessions`, `chat_messages`, `knowledge_documents`, `knowledge_chunks` migrate sạch + có test (`ChatSchemaTest`, 3 test pass trên PostgreSQL)
- [x] Scraper v1 chạy ra JSON mẫu đã làm sạch (`tools/scraper/output/products.json`: 95 sản phẩm / 388 biến thể, 5 URL cũ bỏ qua; unit test 7/7 pass)
- [ ] Repo: quyền thành viên, branch protection, GitHub Project + issue, PR "hello" mẫu đã merge
- [ ] PR đầu tiên của Khoa đã duyệt và merge; PR của Long được Khoa duyệt
- [ ] Cả nhóm đạt cổng P0: `docker compose up`, đăng nhập Admin + FE gọi `/me`, ERD + `vector(1536)` chốt, base FE + MSW, mỗi người đã qua một PR

---

## 3. Các phase tiếp theo của service Chatbot + Dữ liệu

### P1 — Định danh + Danh mục (19–22/12) — nhánh `feature/data-catalog-seed`

- [x] Hoàn thiện scraper, làm sạch dữ liệu, **seed 80–100 sản phẩm trước 21/12**: dataset 95 sản phẩm / 388 biến thể / 1.445 ảnh, bản sao seed tại `backend/database/seeders/data/products.json`, test chất lượng `tools/scraper/tests/dataset.test.mjs` (node 11/11 pass).
- [x] Lệnh import dữ liệu phối hợp Huy: `catalog:import {--path=} {--dry-run}` + `CatalogImporter` + `CatalogSeeder` (idempotent theo slug/SKU/URL ảnh, không ghi đè `status`/`is_featured`/`is_active`, bỏ qua `stock` — thuộc Inventory P2); `migrate:fresh --seed` ra 95 sản phẩm active, API `/products` total=95.
- [x] Chuẩn hóa trang nội dung/policy để nạp kho tri thức, phối hợp Hà: `PageKnowledgeNormalizer`, `PageKnowledgeSynchronizer`, `knowledge:sync-pages`, `KnowledgeSeeder` (ưu tiên `pages` published; fallback `knowledge-pages.json` cùng nội dung `PromoSeeder` khi `pages` trống → 4 tài liệu: 1 faq, 2 policy, 1 manual).
- [x] Ghi chú quy trình làm sạch dữ liệu vào báo cáo: `docs/report/chapters/chapter-4-2-data-scraper.md`.
- [ ] Mở PR `feature/data-catalog-seed` → `develop`, nhờ Huy xem seed/import, Hà xem docs/knowledge, Long duyệt.
- [ ] Sau khi PR nội dung của Hà merge: chạy lại `knowledge:sync-pages` để kho tri thức đọc trực tiếp bảng `pages` (thay file dự phòng).
- Ghi chú: `--limit 100` khiến danh mục `xe-dap-tre-em` chưa có sản phẩm; chạy lại scraper không giới hạn rồi `catalog:import` khi còn thời gian.

### P2 — Mua hàng online COD (23–27/12) — RAG v1

- [x] Đồng bộ sản phẩm → chia đoạn (chunking) → gọi Gemini embedding (`RETRIEVAL_DOCUMENT`, 1536 chiều) → lưu `knowledge_chunks` (pgvector): `knowledge:sync-products {--force}`, `knowledge:reindex {--source=} {--force}`, `ProductKnowledgeSynchronizer`, `ProductKnowledgeNormalizer`, `TextChunker`, `ChunkIndexer`, `EmbeddingService`.
- [x] Truy xuất top-k theo cosine (`KnowledgeRetriever`, pgvector khi PostgreSQL + fallback PHP cho test SQLite); prompt hệ thống + lịch sử hội thoại (`RagChatService`, `GeminiChatClient`); gọi `AI_CHAT_MODEL`, fallback trả lời trích từ chunk khi AI lỗi/thiếu key.
- [x] API: `POST /chat/sessions`, `POST /chat/sessions/{id}/messages` (chưa stream), `GET /chat/sessions/{id}/messages` (theo token phiên hoặc Bearer chủ phiên); throttle 20/30/60 request mỗi phút.
- [x] Trang test chat cơ bản `/chat-test` (`ChatTestPage`) + nối `ChatbotWidget` sang API thật (`chatbotService`, lưu phiên localStorage, hiển thị nguồn, tự tạo phiên mới khi 403/404).
- [x] Cổng P2 (27/12, tag `v0.1.0`): chatbot trả lời được câu hỏi sản phẩm qua API.
- Kết quả kiểm chứng (27/12): `php artisan test tests/Feature/Chat` 16 test pass (51 assertion, dùng `Http::fake`); chạy thật `knowledge:sync-products` + `knowledge:reindex` ra 95 sản phẩm/97 chunk + 4 trang/4 chunk = 101 chunk `vector(1536)`; gọi thật `POST /chat/sessions` → `POST /messages` câu hỏi địa hình dưới 6 triệu trả lời có nguồn sản phẩm, câu hỏi bảo hành ra top-1 `Chính sách bảo hành` (score 0.82); `GET` lịch sử trả đủ 2 tin. FE `npm run lint` (0 lỗi) + `npm run build` pass.
- Ghi chú vận hành: free tier Gemini giới hạn token/phút nên mặc định `AI_EMBEDDING_BATCH_SIZE=12` và nghỉ `AI_EMBEDDING_BATCH_DELAY_MS=20000` giữa các batch embedding; thêm `.env.example` nếu cần chỉnh. Chưa làm: stream SSE, handoff, CRUD kho tri thức (P3–P4).

### P3 — Thanh toán, Kho, Coupon (28–31/12)

- [x] Handoff: `POST /chat/sessions/{id}/handoff` (chủ phiên/khách có token, chỉ phiên `bot`), hàng chờ `GET /internal/chat/queue`, nhận/đóng phiên (`/accept`, `/close`), nhân viên gửi tin (`/messages`), Manager xem lịch sử (`/internal/chat/logs`) — nhánh `feature/chat-handoff-knowledge`.
- [x] Feedback hữu ích/không hữu ích: `POST /chat/messages/{id}/feedback` (chỉ tin bot); đánh dấu `is_unanswered` tự động trong RAG (fallback/không có chunk).
- [x] CRUD kho tri thức (`/internal/knowledge/documents`) + `POST /internal/knowledge/reindex` (toàn bộ/theo `source_type`/một tài liệu, `force` mặc định `true`) + `GET /internal/knowledge/unanswered` (`is_unanswered` hoặc `feedback=unhelpful`, kèm câu hỏi user gần nhất).
- Kết quả kiểm chứng (29/12): `php artisan test` 153 passed, 2 skipped (1211 assertions), gồm `ChatHandoffFeedbackTest` (5 test) và `KnowledgeAdminTest` (3 test) dùng `Http::fake` cho embedding + test RBAC/409/422/502; `pint --test` pass 322 files; `yaml-lint docs/api/openapi.yaml` pass; FE `npm run lint` 0 lỗi (51 warning có sẵn), `npm run build` pass. Cập nhật `docs/api/bike-shop-api-modules.md` mục 10.1–10.3 và `docs/api/openapi.yaml`.
- Chưa làm (để P4 theo kế hoạch): UI chat console Staff (hàng chờ/nhận/đóng/gửi tin), UI quản lý kho tri thức (CRUD/reindex/unanswered), WebSocket realtime; hiện các API trên trả dữ liệu đồng bộ qua HTTP.

### P4 — POS, Hỗ trợ, Chatbot hoàn chỉnh (1–3/1, tag `v0.2.0`)

- [x] Stream SSE, chống prompt injection, giới hạn tốc độ — `48dbe2f` `feat(chat): stream RAG responses over SSE`, `8a396ad` `feat(chat): guard chat input against prompt injection`, `7dd44c7` `feat(chat): add dedicated rate limiters for chat endpoints`. Stream qua `POST /chat/sessions/{id}/messages/stream` (event `user_message`/`delta`/`done`/`error`); `PromptGuard` chặn prompt injection VN/EN trả `422 errors.content`; named rate limiters `chat-session-create`/`chat-handoff`/`chat-history`/`chat-messages`/`chat-stream`/`chat-feedback`/`chat-reindex`/`chat-internal` cấu hình trong `config/ai.php`.
- [x] UI widget chat (bot + chuyển nhân viên) — `7fc9d18` `feat(chat): add streaming, handoff and order lookup to chat widget`: `ChatbotWidget` hiển thị stream dần, nút chuyển nhân viên kèm lý do, banner trạng thái, tự làm mới khi chờ/đang hỗ trợ, feedback hữu ích/chưa hữu ích, hiển thị tin nhân viên.
- [x] Chat console cho Staff; UI quản lý kho tri thức (CRUD, reindex, câu hỏi chưa trả lời) — API nội bộ `f827484` `feat(chat): add internal session APIs for staff console` (`GET /chat/sessions/{id}`, `GET /internal/chat/sessions`, `GET /internal/chat/sessions/{id}`); UI Staff `3210e7c` `feat(chat): add staff chat console UI` (`/staff/chat`); UI Manager `88318b9` `feat(chat): add knowledge management UI` (`/manager/chat/knowledge`, `/manager/chat/unanswered`, `/manager/chat/logs`).
- [x] Tra cứu đơn qua chatbot cho khách đã đăng nhập — `a176ade` `feat(chat): support order lookup for signed-in customers`: nhận diện ý định tra cứu đơn/mã `MB-...`, trả lời xác định không gọi LLM, chỉ lộ đơn thuộc `user_id` của phiên, khách vãng lai được nhắc đăng nhập.
- Kết quả kiểm chứng (02/01, nhánh `feature/chat-p4-advanced`): `php artisan test --filter=Chat` 40 passed, 2 skipped (567 assertions) gồm `ChatStreamTest`, `ChatPromptGuardTest`, `ChatRateLimitTest`, `ChatOrderLookupTest`, `ChatStaffConsoleApiTest`; FE `npm run lint` 0 lỗi, `npm run build` pass; cập nhật `docs/api/bike-shop-api-modules.md` mục 10 và `docs/api/openapi.yaml`. Chưa làm: WebSocket realtime (console Staff và widget tự làm mới bằng polling 5 giây), trace chi tiết lỗi SSE phía FE.

### P5–P6 — Hoàn thiện, đóng gói (4–11/1)

- Đo chất lượng chatbot trên 30–50 câu hỏi mẫu; chỉnh prompt/chunking; theo dõi chi phí token; reindex cuối.
- Điều phối kiểm thử chéo và demo; feature freeze 6/1, code freeze 8/1; điều phối `develop → main`, gắn tag `v1.0.0`, nộp trước 11/01/2027.

---

## 4. Ghi chú kỹ thuật & rủi ro

- **Không commit khóa AI API**; nếu lỡ commit phải thu hồi/đổi khóa ngay (xóa file ở commit sau là không đủ).
- **Không sửa migration đã merge**; thay đổi cấu trúc thì tạo migration mới.
- **Không push thẳng** `develop`/`main`; nhánh sống tối đa 2–3 ngày; rebase lên `origin/develop` trước khi mở PR.
- Máy không có PHP local: mọi lệnh artisan chạy qua `docker compose exec backend ...`.
- Nếu đổi model embedding hoặc số chiều: phải tạo migration đổi cột `vector(1536)` và re-embed toàn bộ chunk.
- Giới hạn free tier có thể thay đổi: kiểm tra Rate limits trong AI Studio trước khi import/embedding hàng loạt; thiết kế job reindex có throttle/retry để không bị 429.
