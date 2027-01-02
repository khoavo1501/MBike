<?php

namespace App\Modules\Chat\Services;

use App\Modules\Chat\Models\ChatSession;
use App\Modules\Order\Models\Order;
use App\Support\Enums\OrderStatus;
use App\Support\Enums\PaymentStatus;

/**
 * Tra cứu đơn hàng theo cách xác định (không gọi LLM) cho khách đã đăng nhập.
 * Mọi truy vấn đều lọc theo user_id của phiên chat để không lộ đơn của người khác.
 */
class OrderLookupService
{
    private const ORDER_CODE_PATTERN = '/\bMB-[A-Z0-9]{6,}-[A-Z0-9]{3,}\b/i';

    /**
     * @var list<string>
     */
    private const INTENT_PATTERNS = [
        '/(?<![\p{L}\p{N}])(kiểm tra|tra cứu|xem|theo dõi|tình trạng|trạng thái)(?![\p{L}\p{N}]).{0,25}(?<![\p{L}\p{N}])(đơn hàng|đơn)(?![\p{L}\p{N}])/u',
        '/(?<![\p{L}\p{N}])(đơn hàng|đơn)(?![\p{L}\p{N}]).{0,25}(?<![\p{L}\p{N}])(của tôi|của mình|của em|gần đây|mới nhất|đang ở đâu|tới đâu|đến đâu)(?![\p{L}\p{N}])/u',
        '/(?<![\p{L}\p{N}])(mã đơn|số đơn|mã vận đơn)(?![\p{L}\p{N}])/u',
        '/(?<![\p{L}\p{N}])(tôi|mình|em)(?![\p{L}\p{N}]).{0,25}(?<![\p{L}\p{N}])(đặt|mua)(?![\p{L}\p{N}]).{0,15}(?<![\p{L}\p{N}])đơn(?![\p{L}\p{N}])/u',
        '/\b(order status|track (my |the )?order|my orders?|check (my )?order|where is my order)\b/i',
    ];

    /**
     * Trả về câu trả lời xác định nếu tin nhắn là yêu cầu tra cứu đơn hàng; ngược lại null để đi luồng RAG.
     */
    public function lookup(ChatSession $session, string $message): ?string
    {
        if (! $this->detectIntent($message)) {
            return null;
        }

        if ($session->user_id === null) {
            return 'Bạn vui lòng đăng nhập để tra cứu đơn hàng của mình. Sau khi đăng nhập, bạn có thể gửi mã đơn (dạng MB-...) hoặc hỏi "kiểm tra đơn của tôi" để xem trạng thái đơn hàng.';
        }

        $code = $this->extractOrderCode($message);

        if ($code !== null) {
            $order = Order::query()
                ->where('user_id', $session->user_id)
                ->where('order_code', $code)
                ->with('items')
                ->first();

            if ($order === null) {
                return "Mình không tìm thấy đơn hàng {$code} trong tài khoản của bạn. Bạn vui lòng kiểm tra lại mã đơn (dạng MB-...) hoặc hỏi \"kiểm tra đơn của tôi\" để xem các đơn gần đây.";
            }

            return $this->describeOrder($order);
        }

        $orders = Order::query()
            ->where('user_id', $session->user_id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(3)
            ->get();

        if ($orders->isEmpty()) {
            return 'Tài khoản của bạn hiện chưa có đơn hàng nào. Bạn có thể hỏi mình về sản phẩm để được tư vấn thêm.';
        }

        $lines = ['Các đơn hàng gần đây của bạn (mới nhất trước):'];

        foreach ($orders as $order) {
            $lines[] = sprintf(
                '- %s: %s — %s — %s (đặt lúc %s)',
                $order->order_code,
                $this->orderStatusLabel((string) $order->status),
                $this->paymentStatusLabel((string) $order->payment_status),
                $this->formatVnd((int) $order->grand_total),
                $order->created_at?->format('d/m/Y H:i') ?? 'không rõ',
            );
        }

        $lines[] = 'Bạn có thể gửi mã đơn (dạng MB-...) để xem chi tiết đơn hàng.';

        return implode("\n", $lines);
    }

    public function detectIntent(string $message): bool
    {
        $normalized = trim(mb_strtolower($message));

        if ($normalized === '') {
            return false;
        }

        if (preg_match(self::ORDER_CODE_PATTERN, $message) === 1) {
            return true;
        }

        foreach (self::INTENT_PATTERNS as $pattern) {
            if (preg_match($pattern, $normalized) === 1) {
                return true;
            }
        }

        return false;
    }

    private function extractOrderCode(string $message): ?string
    {
        if (preg_match(self::ORDER_CODE_PATTERN, $message, $matches) !== 1) {
            return null;
        }

        return strtoupper($matches[0]);
    }

    private function describeOrder(Order $order): string
    {
        $lines = [
            "Đơn hàng {$order->order_code}:",
            '- Trạng thái: '.$this->orderStatusLabel((string) $order->status),
            '- Thanh toán: '.$this->paymentStatusLabel((string) $order->payment_status),
        ];

        if (is_string($order->payment_method) && $order->payment_method !== '') {
            $lines[] = '- Phương thức thanh toán: '.$this->paymentMethodLabel($order->payment_method);
        }

        $lines[] = '- Tổng tiền: '.$this->formatVnd((int) $order->grand_total);

        if ($order->items->isNotEmpty()) {
            $items = $order->items
                ->map(fn ($item): string => sprintf('%s (%s) x%d', $item->product_name, $item->variant_label, $item->quantity))
                ->implode('; ');
            $lines[] = '- Sản phẩm: '.$items;
        }

        $lines[] = '- Ngày đặt: '.($order->created_at?->format('d/m/Y H:i') ?? 'không rõ');

        $shipping = trim(implode(' - ', array_filter([$order->carrier, $order->tracking_code])));

        if ($shipping !== '') {
            $lines[] = '- Vận chuyển: '.$shipping;
        }

        if (is_string($order->cancel_reason) && $order->cancel_reason !== '') {
            $lines[] = '- Lý do hủy: '.$order->cancel_reason;
        }

        return implode("\n", $lines);
    }

    private function orderStatusLabel(string $status): string
    {
        return match ($status) {
            OrderStatus::Pending->value => 'Chờ xác nhận',
            OrderStatus::Confirmed->value => 'Đã xác nhận',
            OrderStatus::Packing->value => 'Đang đóng gói',
            OrderStatus::Shipping->value => 'Đang giao hàng',
            OrderStatus::Delivered->value => 'Đã giao hàng',
            OrderStatus::Completed->value => 'Hoàn thành',
            OrderStatus::Rejected->value => 'Bị từ chối',
            OrderStatus::Cancelled->value => 'Đã hủy',
            OrderStatus::Returned->value => 'Đã trả hàng',
            default => $status,
        };
    }

    private function paymentStatusLabel(string $status): string
    {
        return match ($status) {
            PaymentStatus::Unpaid->value => 'Chưa thanh toán',
            PaymentStatus::Paid->value => 'Đã thanh toán',
            PaymentStatus::Failed->value => 'Thanh toán thất bại',
            PaymentStatus::Refunded->value => 'Đã hoàn tiền',
            default => $status,
        };
    }

    private function paymentMethodLabel(string $method): string
    {
        return match (strtolower($method)) {
            'cod' => 'Thanh toán khi nhận hàng (COD)',
            'vnpay' => 'VNPay',
            'stripe' => 'Thẻ quốc tế (Stripe)',
            'momo' => 'Ví MoMo',
            default => $method,
        };
    }

    private function formatVnd(int $amount): string
    {
        return number_format($amount, 0, ',', '.').'₫';
    }
}
