# Tài liệu API & Swagger (OpenAPI 3.0)

Thư mục này chứa đặc tả API chính thức của dự án **MBike**:

- [`bike-shop-api-modules.md`](./bike-shop-api-modules.md): Danh sách toàn bộ endpoint, phân quyền và quy ước theo 12 module.
- [`openapi.yaml`](./openapi.yaml): Khung OpenAPI 3.0.3 (Swagger) dùng để xem tài liệu tương tác, sinh mock hoặc import vào Postman/Insomnia.

## Cách xem Swagger UI nhanh

1. **VS Code:** Cài extension *OpenAPI (Swagger) Editor* (42Crunch) rồi mở `docs/api/openapi.yaml` và bấm Preview.
2. **Trực tuyến:** Dán nội dung `docs/api/openapi.yaml` vào https://editor.swagger.io.
3. **Postman / Insomnia:** Chọn *Import* → chọn file `docs/api/openapi.yaml` để tạo sẵn collection.

## Quy tắc cập nhật (theo `docs/phase-plan.md`)

- Chủ service công bố/cập nhật endpoint trong **2 ngày đầu** của mỗi phase.
- Mọi thay đổi hợp đồng API phải cập nhật đồng thời `bike-shop-api-modules.md` và `openapi.yaml` trong **cùng PR**.
- Nếu thay đổi/xóa field đang được frontend hoặc service khác sử dụng, ghi rõ `BREAKING CHANGE` trong mô tả PR và tag người phụ trách service tiêu thụ vào review.
- Đầu mối giữ khung Swagger: **Hà**.

