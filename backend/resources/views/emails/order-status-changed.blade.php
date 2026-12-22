<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Cập nhật đơn hàng MBike</title>
</head>
<body style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.6;">
    <h2>Xin chào {{ $orderData['customer_name'] ?? 'Quý khách' }},</h2>
    <p>Đơn hàng <strong>{{ $orderData['code'] ?? 'N/A' }}</strong> đã được cập nhật trạng thái:</p>
    <p>
        Từ: <strong>{{ $fromStatus }}</strong> &rarr; Sang: <strong style="color: #0f766e;">{{ $toStatus }}</strong>
    </p>
    <hr>
    <p style="font-size: 12px; color: #6b7280;">Đây là email tự động từ hệ thống MBike.</p>
</body>
</html>

