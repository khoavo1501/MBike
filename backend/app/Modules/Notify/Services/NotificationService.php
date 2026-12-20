<?php

namespace App\Modules\Notify\Services;

use App\Modules\Notify\Contracts\MailServiceInterface;
use App\Modules\Notify\Models\AppNotification;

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
        $this->mailService->sendOrderConfirmation($email, $order);

        return $this->notifyUser(
            $userId,
            'order_status',
            'Đặt hàng thành công',
            sprintf('Đơn hàng %s đã được ghi nhận và đang chờ xác nhận.', $order['code'] ?? '#'),
            ['order_id' => $order['id'] ?? null, 'order_code' => $order['code'] ?? null]
        );
    }

    /**
     * @param  array<string, mixed>  $order
     */
    public function notifyOrderStatusChanged(int $userId, string $email, array $order, string $newStatus): AppNotification
    {
        $this->mailService->sendOrderStatusChanged($email, $order, $newStatus);

        return $this->notifyUser(
            $userId,
            'order_status',
            'Cập nhật trạng thái đơn hàng',
            sprintf('Đơn hàng %s đã chuyển sang trạng thái: %s.', $order['code'] ?? '#', $newStatus),
            ['order_id' => $order['id'] ?? null, 'order_code' => $order['code'] ?? null, 'status' => $newStatus]
        );
    }

    /**
     * @param  array<string, mixed>  $complaint
     */
    public function notifyComplaintUpdated(int $userId, string $email, array $complaint, string $note = ''): AppNotification
    {
        $this->mailService->sendComplaintUpdated($email, $complaint, $note);

        return $this->notifyUser(
            $userId,
            'complaint_update',
            'Cập nhật khiếu nại',
            sprintf('Khiếu nại %s vừa có cập nhật mới.', $complaint['code'] ?? '#'),
            ['complaint_id' => $complaint['id'] ?? null, 'complaint_code' => $complaint['code'] ?? null]
        );
    }
}

