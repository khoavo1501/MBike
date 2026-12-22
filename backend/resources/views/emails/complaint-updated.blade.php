<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Cập nhật khiếu nại MBike</title>
</head>
<body style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.6;">
    <h2>Cập nhật khiếu nại {{ $complaintData['code'] ?? '' }}</h2>
    <p>Tiêu đề: <strong>{{ $complaintData['subject'] ?? '' }}</strong></p>
    <p>Trạng thái mới: <strong>{{ $complaintData['status'] ?? '' }}</strong></p>
    @if(!empty($complaintData['resolution']))
        <p>Nội dung phản hồi: {{ $complaintData['resolution'] }}</p>
    @endif
    <hr>
    <p style="font-size: 12px; color: #6b7280;">Đây là email tự động từ hệ thống MBike.</p>
</body>
</html>

