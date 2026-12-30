<!doctype html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <style>
        @page { margin: 32px 38px; }
        body { font-family: "DejaVu Sans", sans-serif; color: #172033; font-size: 10px; }
        h1 { font-size: 20px; margin: 0 0 4px; }
        h2 { font-size: 13px; margin: 22px 0 8px; }
        .muted { color: #64748b; }
        .header { border-bottom: 2px solid #1d4ed8; padding-bottom: 14px; }
        .details { margin-top: 16px; line-height: 1.7; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; }
        thead { display: table-header-group; }
        th, td { border: 1px solid #cbd5e1; padding: 6px; vertical-align: top; }
        th { background: #eff6ff; text-align: left; }
        .number { text-align: right; white-space: nowrap; }
        .totals { width: 55%; margin-left: auto; }
        .grand-total { font-weight: bold; font-size: 12px; }
        .wrap { overflow-wrap: break-word; }
    </style>
</head>
<body>
    <div class="header">
        <h1>MBIKE – CỬA HÀNG XE ĐẠP</h1>
        <div>HÓA ĐƠN BÁN HÀNG</div>
    </div>

    <div class="details">
        <strong>Số hóa đơn:</strong> {{ $invoice->invoice_no }}<br>
        <strong>Ngày lập:</strong> {{ \Illuminate\Support\Carbon::parse($invoice->issued_at)->format('d/m/Y H:i') }}<br>
        <strong>Mã đơn:</strong> {{ $order->order_code }}<br>
        <strong>Người nhận:</strong> {{ $order->receiver_name }}<br>
        <strong>Điện thoại:</strong> {{ $order->receiver_phone }}<br>
        <strong>Địa chỉ:</strong> <span class="wrap">{{ $order->shipping_address }}</span>
    </div>

    <h2>Sản phẩm</h2>
    <table>
        <thead>
        <tr>
            <th>Tên sản phẩm</th>
            <th>Biến thể</th>
            <th>SKU</th>
            <th class="number">SL</th>
            <th class="number">Đơn giá (VND)</th>
            <th class="number">Thành tiền (VND)</th>
        </tr>
        </thead>
        <tbody>
        @foreach ($items as $item)
            <tr>
                <td class="wrap">{{ $item->product_name }}</td>
                <td>{{ $item->variant_label ?: '—' }}</td>
                <td>{{ $item->sku ?: '—' }}</td>
                <td class="number">{{ $item->quantity }}</td>
                <td class="number">{{ number_format((int) $item->unit_price) }}</td>
                <td class="number">{{ number_format((int) $item->line_total) }}</td>
            </tr>
        @endforeach
        </tbody>
    </table>

    <table class="totals">
        <tbody>
        <tr><td>Tạm tính</td><td class="number">{{ number_format((int) $order->subtotal) }} VND</td></tr>
        <tr><td>Phí vận chuyển</td><td class="number">{{ number_format((int) $order->shipping_fee) }} VND</td></tr>
        <tr><td>Giảm giá</td><td class="number">{{ number_format((int) $order->discount_total) }} VND</td></tr>
        <tr class="grand-total"><td>Tổng cộng</td><td class="number">{{ number_format((int) $order->grand_total) }} VND</td></tr>
        </tbody>
    </table>

    <div class="details">
        <strong>Phương thức thanh toán:</strong> {{ strtoupper((string) $order->payment_method) }}<br>
        <strong>Trạng thái thanh toán:</strong> {{ strtoupper((string) $order->payment_status) }}<br>
        <strong>Thời điểm thanh toán:</strong>
        {{ $payment?->paid_at ? \Illuminate\Support\Carbon::parse($payment->paid_at)->format('d/m/Y H:i') : 'Chưa thanh toán' }}
    </div>
</body>
</html>
