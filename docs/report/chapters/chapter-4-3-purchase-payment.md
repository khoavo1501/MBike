# 4.3. Mua hàng và thanh toán

## 4.3.1. Phạm vi

Phân hệ mua hàng gồm Cart, Order và Payment. Luồng mua hàng bắt đầu khi khách chọn biến thể sản phẩm, tiếp tục qua giỏ hàng và bước báo giá checkout, sau đó mới tạo đơn. P1 triển khai nền tảng Cart, Wishlist và Checkout/Quote; các phần xử lý đơn, Stripe, hoàn tiền và hóa đơn được mô tả theo thiết kế API và cần được hoàn thiện ở các phase tiếp theo.

## 4.3.2. Giỏ hàng và Wishlist

Với khách chưa đăng nhập, giao diện giữ giỏ hàng trong local storage thông qua mock repository. Sau khi đăng nhập, frontend gọi `POST /api/v1/cart/merge` để gộp các dòng khách thành giỏ gắn với tài khoản. Với customer đã đăng nhập, frontend đọc và cập nhật giỏ qua API Cart. Dòng giỏ chỉ lưu `variant_id` và `quantity`; đơn giá luôn lấy từ `product_variants` khi tính báo giá, tránh dùng giá cũ do trình duyệt gửi lên.

Khi thêm hoặc thay đổi số lượng, backend cần kiểm tra số lượng hợp lệ và tồn khả dụng `on_hand - reserved`. Cart không lưu bản sao giá. Quote tải biến thể cùng sản phẩm, tính tiền hàng từ giá hiện tại, áp dụng phí giao hàng và mã giảm giá ở phía server.

Wishlist dùng `GET /api/v1/wishlist`, `POST /api/v1/wishlist/{productId}` và `DELETE /api/v1/wishlist/{productId}`. Cơ sở dữ liệu đặt khóa chính ghép `(user_id, product_id)` để một customer không lưu trùng sản phẩm. Chức năng yêu thích yêu cầu đăng nhập; khách chưa đăng nhập bấm yêu thích sẽ được chuyển đến trang đăng nhập.

## 4.3.3. Checkout và báo giá

Checkout hiển thị địa chỉ giao hàng, sản phẩm trong giỏ, mã giảm giá, phương thức COD/Stripe và bảng tổng tiền. Người mua có thể chọn địa chỉ Nhà riêng/Cơ quan, thêm địa chỉ mới hoặc mở form sửa địa chỉ. Trong P1, danh sách địa chỉ checkout là dữ liệu giao diện; chưa lưu vào API địa chỉ.

Frontend gọi `POST /api/v1/checkout/quote` để nhận `subtotal`, `shipping_fee`, `discount_total` và `grand_total`. Khi áp mã giảm giá, frontend áp mã vào Cart rồi yêu cầu quote mới; khi gỡ mã cũng tải lại quote. Nếu là guest, giao diện tính tạm theo dữ liệu local. Nút đặt hàng trong P1 chỉ thông báo đã ghi nhận thao tác thử; chưa tạo đơn thật.

## 4.3.4. Luồng dữ liệu dự kiến khi đặt hàng

```mermaid
sequenceDiagram
    actor Customer
    participant FE as Storefront
    participant Cart as Cart API
    participant Quote as Checkout Quote API
    participant Order as Order API
    participant Inventory as InventoryService

    Customer->>FE: Chọn biến thể và số lượng
    FE->>Cart: POST /cart/items
    Cart->>Cart: Kiểm tra biến thể và tồn khả dụng
    FE->>Quote: POST /checkout/quote
    Quote->>Quote: Đọc giá hiện hành và tính giảm giá
    Quote-->>FE: subtotal, shipping_fee, discount_total, grand_total
    Customer->>FE: Xác nhận đặt hàng
    FE->>Order: Tạo order và order_items
    Order->>Inventory: Reserve tồn kho
    Order-->>FE: order_code, status
```

Theo thiết kế Order, khi tạo đơn cần ghi snapshot tên sản phẩm, biến thể, SKU và đơn giá vào `order_items`. Mọi lần đổi trạng thái được ghi vào `order_status_histories` trong cùng transaction. Luồng trạng thái chính là `pending → confirmed → packing → shipping → delivered → completed`; đơn `pending` có thể bị từ chối hoặc hủy, và đơn `confirmed` có thể hủy theo quy tắc nghiệp vụ đã thống nhất. Tạo đơn phải giữ tồn; xác nhận đơn chuyển lượng giữ sang lượng bán. Hủy đơn phải giải phóng tồn và hoàn usage coupon theo chính sách.

## 4.3.5. Thanh toán, webhook và hoàn tiền

Với Stripe, backend dự kiến tạo PaymentIntent khi checkout và lưu bản ghi payment gắn với order. Webhook xác minh chữ ký, lưu `event_id` duy nhất trong `stripe_webhook_events`, rồi cập nhật `payments.status` và `orders.payment_status`. Unique `event_id` giúp webhook xử lý idempotent khi Stripe gửi lại cùng sự kiện.

Hoàn tiền được lưu trong `refunds` với trạng thái `pending`, `processing`, `succeeded` hoặc `failed`. Manager duyệt yêu cầu trước khi backend gọi Stripe refund và cập nhật kết quả. Hóa đơn gắn một-một với order; `invoice_no` và `order_id` là duy nhất, còn `pdf_path` lưu vị trí tệp PDF đã xuất.

## 4.3.6. API thuộc phạm vi

| Method        | Endpoint                       | Mục đích                         |
| ------------- | ------------------------------ | -------------------------------- |
| GET           | `/api/v1/cart`                 | Xem giỏ hiện tại                 |
| POST          | `/api/v1/cart/items`           | Thêm biến thể vào giỏ            |
| PUT           | `/api/v1/cart/items/{id}`      | Cập nhật số lượng                |
| DELETE        | `/api/v1/cart/items/{id}`      | Xóa dòng giỏ                     |
| POST          | `/api/v1/cart/merge`           | Gộp giỏ guest sau đăng nhập      |
| POST / DELETE | `/api/v1/cart/coupon`          | Áp hoặc gỡ mã giảm giá           |
| POST          | `/api/v1/checkout/quote`       | Tính báo giá checkout hiện hành  |
| GET           | `/api/v1/wishlist`             | Xem danh sách yêu thích          |
| POST / DELETE | `/api/v1/wishlist/{productId}` | Thêm hoặc xóa sản phẩm yêu thích |

