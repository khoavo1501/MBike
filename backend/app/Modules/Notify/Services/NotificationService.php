<?php

namespace App\Modules\Notify\Services;

use App\Modules\Notify\Contracts\MailServiceInterface;
use App\Modules\Notify\Models\AppNotification;
use Throwable;

class NotificationService
{
    public function __construct(
        private readonly MailServiceInterface $mailService,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function notifyUser(int $userId, string $type, string $title, string $body, array $data = []): AppNotification
    {
        return AppNotification::query()->create([
            'user_id' => $userId,
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'data' => $data,
            'created_at' => now(),
        ]);
    }

    /**
     * @param  array<string, mixed>  $order
     */
    public function notifyOrderPlaced(int $userId, string $email, array $order): AppNotification
    {
        if ($email !== '') {
            try {
                $this->mailService->sendOrderConfirmation($email, $order);
            } catch (Throwable $e) {
                // Lỗi SMTP không được làm hỏng request đặt hàng.
                report($e);
            }
        }

        return $this->notifyUser(
            $userId,
            'order_status',
            'Đặt hàng thành công',
            sprintf('Đơn hàng %s đã được ghi nhận và đang chờ xác nhận.', $order['code'] ?? $order['order_code'] ?? '#'),
            ['order_id' => $order['id'] ?? null, 'order_code' => $order['code'] ?? $order['order_code'] ?? null]
        );
    }

    /**
     * @param  array<string, mixed>  $order
     */
    public function notifyOrderStatusChanged(
        int $userId,
        string $email,
        array $order,
        string $newStatus,
        string $fromStatus = ''
    ): AppNotification {
        if ($email !== '') {
            try {
                $this->mailService->sendOrderStatusChanged($email, $order, $fromStatus, $newStatus);
            } catch (Throwable $e) {
                // Lỗi SMTP không được làm hỏng request đổi trạng thái đơn.
                report($e);
            }
        }

        return $this->notifyUser(
            $userId,
            'order_status',
            'Cập nhật trạng thái đơn hàng',
            sprintf('Đơn hàng %s đã chuyển sang trạng thái: %s.', $order['code'] ?? $order['order_code'] ?? '#', $newStatus),
            [
                'order_id' => $order['id'] ?? null,
                'order_code' => $order['code'] ?? $order['order_code'] ?? null,
                'from_status' => $fromStatus,
                'status' => $newStatus,
            ]
        );
    }

    /**
     * @param  array<string, mixed>  $complaint
     */
    public function notifyComplaintUpdated(int $userId, string $email, array $complaint, string $note = ''): AppNotification
    {
        $complaintData = $note !== '' ? [...$complaint, 'note' => $note] : $complaint;

        if ($email !== '') {
            try {
                $this->mailService->sendComplaintUpdated($email, $complaintData);
            } catch (Throwable $e) {
                // Lỗi SMTP không được làm hỏng request cập nhật khiếu nại.
                report($e);
            }
        }

        return $this->notifyUser(
            $userId,
            'complaint_update',
            'Cập nhật khiếu nại',
            sprintf('Khiếu nại %s vừa có cập nhật mới.', $complaint['code'] ?? '#'),
            [
                'complaint_id' => $complaint['id'] ?? null,
                'complaint_code' => $complaint['code'] ?? null,
                'status' => $complaint['status'] ?? null,
            ]
        );
    }
}
