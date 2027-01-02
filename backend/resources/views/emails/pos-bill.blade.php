<!doctype html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Bill {{ $invoiceNo }}</title>
</head>
<body style="margin:0;background:#f3f6f5;color:#172033;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f6f5;padding:24px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="width:100%;max-width:640px;background:#fff;border:1px solid #dce5e1;border-radius:12px;">
                    <tr>
                        <td style="padding:28px 32px 12px;">
                            <h1 style="margin:0;color:#173b32;font-size:24px;">MBike cảm ơn quý khách</h1>
                            <p style="margin:12px 0 0;color:#52615d;line-height:1.5;">Bill chi tiết được đính kèm trong email này.</p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:12px 32px 28px;">
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;line-height:1.6;">
                                <tr>
                                    <td style="padding:4px 0;color:#64716d;">Số bill</td>
                                    <td align="right" style="padding:4px 0;font-weight:bold;">{{ $invoiceNo }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:4px 0;color:#64716d;">Mã đơn hàng</td>
                                    <td align="right" style="padding:4px 0;font-weight:bold;">{{ $orderDetails['order_code'] ?? '—' }}</td>
                                </tr>
                                @if (!empty($orderDetails['ordered_at']))
                                    <tr>
                                        <td style="padding:4px 0;color:#64716d;">Ngày mua</td>
                                        <td align="right" style="padding:4px 0;">{{ $orderDetails['ordered_at'] }}</td>
                                    </tr>
                                @endif
                            </table>

                            @if (!empty($orderDetails['items']))
                                <h2 style="margin:24px 0 10px;font-size:16px;">Sản phẩm trong đơn</h2>
                                <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13px;">
                                    <thead>
                                        <tr style="background:#edf4f1;">
                                            <th align="left" style="padding:9px 7px;border:1px solid #dce5e1;">Sản phẩm</th>
                                            <th align="center" style="padding:9px 7px;border:1px solid #dce5e1;">SL</th>
                                            <th align="right" style="padding:9px 7px;border:1px solid #dce5e1;">Thành tiền</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        @foreach ($orderDetails['items'] as $item)
                                            <tr>
                                                <td style="padding:9px 7px;border:1px solid #dce5e1;">
                                                    <strong>{{ $item['product_name'] }}</strong>
                                                    @if (!empty($item['variant_label']))
                                                        <br><span style="color:#64716d;">{{ $item['variant_label'] }}</span>
                                                    @endif
                                                    @if (!empty($item['sku']))
                                                        <br><span style="color:#64716d;">SKU: {{ $item['sku'] }}</span>
                                                    @endif
                                                </td>
                                                <td align="center" style="padding:9px 7px;border:1px solid #dce5e1;">{{ $item['quantity'] }}</td>
                                                <td align="right" style="padding:9px 7px;border:1px solid #dce5e1;white-space:nowrap;">{{ number_format($item['line_total']) }} đ</td>
                                            </tr>
                                        @endforeach
                                    </tbody>
                                </table>
                            @endif

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:18px;font-size:14px;line-height:1.7;">
                                <tr>
                                    <td style="color:#64716d;">Tạm tính</td>
                                    <td align="right">{{ number_format((int) ($orderDetails['subtotal'] ?? 0)) }} đ</td>
                                </tr>
                                @if (!empty($orderDetails['coupon_code']))
                                    <tr>
                                        <td style="color:#64716d;">Mã giảm giá</td>
                                        <td align="right">{{ $orderDetails['coupon_code'] }}</td>
                                    </tr>
                                @endif
                                <tr>
                                    <td style="color:#64716d;">Giảm giá</td>
                                    <td align="right">−{{ number_format((int) ($orderDetails['discount_total'] ?? 0)) }} đ</td>
                                </tr>
                                <tr>
                                    <td style="color:#64716d;">Phí vận chuyển</td>
                                    <td align="right">{{ number_format((int) ($orderDetails['shipping_fee'] ?? 0)) }} đ</td>
                                </tr>
                                <tr>
                                    <td style="padding-top:8px;border-top:1px solid #dce5e1;font-size:16px;font-weight:bold;">Tổng thanh toán</td>
                                    <td align="right" style="padding-top:8px;border-top:1px solid #dce5e1;color:#17634d;font-size:16px;font-weight:bold;">{{ number_format((int) ($orderDetails['grand_total'] ?? 0)) }} đ</td>
                                </tr>
                            </table>

                            <p style="margin:20px 0 0;color:#52615d;font-size:13px;line-height:1.6;">
                                Phương thức thanh toán: <strong>{{ strtoupper((string) ($orderDetails['payment_method'] ?? '')) }}</strong>
                                · Trạng thái: <strong>{{ strtoupper((string) ($orderDetails['payment_status'] ?? 'paid')) }}</strong>
                            </p>
                        </td>
                    </tr>
                </table>
                <p style="margin:14px 0 0;color:#73807b;font-size:12px;">Cảm ơn quý khách đã mua hàng tại MBike.</p>
            </td>
        </tr>
    </table>
</body>
</html>
