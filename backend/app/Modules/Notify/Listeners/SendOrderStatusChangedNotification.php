<?php

namespace App\Modules\Notify\Listeners;

use App\Modules\Notify\Events\OrderStatusChanged;
use App\Modules\Notify\Services\NotificationService;

class SendOrderStatusChangedNotification
{
    public function __construct(
        private readonly NotificationService $notificationService,
    ) {}

    public function handle(OrderStatusChanged $event): void
    {
        $this->notificationService->notifyOrderStatusChanged(
            $event->userId,
            $event->email,
            $event->order,
            $event->toStatus,
            $event->fromStatus,
        );
    }
}

