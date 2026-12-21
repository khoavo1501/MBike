# Feature modules

Đặt code mới theo domain trong `src/features/<domain>/`. Không tạo bản sao của page/component/service đang tồn tại.

## Quy ước

- `pages/`: màn hình và composition theo route của domain.
- `components/`: UI chỉ dùng trong domain; UI dùng chung đặt ở `src/components/`.
- `services/` hoặc file `*Service.js`: gọi API, điều phối dữ liệu; không chứa markup.
- `mock/`: adapter/dữ liệu mock phục vụ MSW hoặc test cục bộ; UI không đọc/ghi `localStorage` trực tiếp.
- Domain khác chỉ import public service/component đã được domain cung cấp; tránh import file nội bộ sâu nếu có entry point.
- Thêm endpoint mock tương ứng vào `src/mocks/handlers.js` và giữ request/response gần API contract Backend.

## Domain hiện có

- `auth/`: xác thực storefront và nội bộ.
- `chatbot/`: trợ lý khách hàng.
- `inventory/`: tồn kho, giữ, nhả và điều chỉnh hàng.
