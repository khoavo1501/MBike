<?php

namespace App\Modules\Notify\Listeners;

use App\Modules\Notify\Events\OrderPlaced;
use App\Modules\Notify\Services\NotificationService;

class SendOrderPlacedNotification
{
    public function __construct(
        private readonly NotificationService $notificationService,
    ) {}

    public function handle(OrderPlaced $event): void
    {
        $this->notificationService->notifyOrderPlaced(
            $event->userId,
            $event->email,
            $event->order,
        );
    }
}

