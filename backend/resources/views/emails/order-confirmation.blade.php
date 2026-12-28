<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Xác nhận đơn hàng MBike</title>
</head>
<body style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.6;">
    <h2>Cảm ơn {{ $orderData['customer_name'] ?? 'Quý khách' }} đã đặt hàng tại MBike!</h2>
    <p>Mã đơn hàng: <strong>{{ $orderData['code'] ?? 'N/A' }}</strong></p>
    <p>Phương thức thanh toán: <strong>{{ $orderData['payment_method'] ?? 'COD' }}</strong></p>
    <p>Tổng thanh toán: <strong>{{ number_format((int) ($orderData['total'] ?? 0), 0, ',', '.') }} đ</strong></p>
    @if(!empty($orderData['items']) && is_array($orderData['items']))
        <h3>Chi tiết sản phẩm</h3>
        <ul>
            @foreach($orderData['items'] as $item)
                <li>
                    {{ $item['name'] ?? 'Sản phẩm' }}
                    × {{ $item['quantity'] ?? 1 }}
                    — {{ number_format((int) ($item['subtotal'] ?? 0), 0, ',', '.') }} đ
                </li>
            @endforeach
        </ul>
    @endif
    <p>Chúng tôi sẽ thông báo khi đơn hàng được xác nhận và giao cho đơn vị vận chuyển.</p>
    <hr>
    <p style="font-size: 12px; color: #6b7280;">Đây là email tự động từ hệ thống MBike.</p>
</body>
</html>

