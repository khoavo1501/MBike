<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Xác thực email MBike</title>
</head>
<body style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.6;">
    <h2>Xin chào {{ $userName }},</h2>
    <p>Cảm ơn bạn đã đăng ký tài khoản tại <strong>MBike</strong>.</p>
    <p>Vui lòng sử dụng liên kết hoặc mã sau để xác thực địa chỉ email của bạn:</p>
    <p style="padding: 12px; background: #f3f4f6; border-radius: 6px; word-break: break-all;">
        {{ $verificationUrlOrToken }}
    </p>
    <hr>
    <p style="font-size: 12px; color: #6b7280;">Đây là email tự động từ hệ thống MBike.</p>
</body>
</html>

