<!DOCTYPE html>
<html lang="vi">
<body style="font-family: Arial, sans-serif; color: #222;">
    <h2>Xin chào {{ $fullName }},</h2>
    <p>Cảm ơn bạn đã đăng ký tài khoản tại MBike. Mã xác thực email của bạn là:</p>
    <p style="font-size: 32px; font-weight: bold; letter-spacing: 6px;">{{ $code }}</p>
    <p>Mã có hiệu lực trong {{ $expiresInMinutes }} phút.</p>
    <p>Nếu bạn không thực hiện đăng ký này, vui lòng bỏ qua email.</p>
</body>
</html>
