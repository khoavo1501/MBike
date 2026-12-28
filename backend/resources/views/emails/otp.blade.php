<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Mã OTP MBike</title>
</head>
<body style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.6;">
    <h2>Xin chào,</h2>
    <p>Mã xác thực (OTP) của bạn tại <strong>MBike</strong> là:</p>
    <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px; color: #0f766e;">
        {{ $otpCode }}
    </p>
    <p>Mã này có hiệu lực trong vòng <strong>{{ $expiresInMinutes }} phút</strong>. Vui lòng không chia sẻ mã với bất kỳ ai.</p>
    <hr>
    <p style="font-size: 12px; color: #6b7280;">Đây là email tự động từ hệ thống MBike.</p>
</body>
</html>

