<!DOCTYPE html>
<html lang="vi">
<body style="font-family: Arial, sans-serif; color: #222;">
    <h2>Xin chào {{ $fullName }},</h2>
    <p>Bạn vừa yêu cầu đặt lại mật khẩu tài khoản MBike. Mã OTP của bạn là:</p>
    <p style="font-size: 32px; font-weight: bold; letter-spacing: 6px;">{{ $otp }}</p>
    <p>Mã có hiệu lực trong {{ $expiresInMinutes }} phút. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.</p>
    <p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>
</body>
</html>
