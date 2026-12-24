<?php

namespace App\Modules\Notify\Listeners;

use App\Modules\Notify\Events\ComplaintUpdated;
use App\Modules\Notify\Services\NotificationService;

class SendComplaintUpdatedNotification
{
    public function __construct(
        private readonly NotificationService $notificationService,
    ) {}

    public function handle(ComplaintUpdated $event): void
    {
        $this->notificationService->notifyComplaintUpdated(
            $event->userId,
            $event->email,
            $event->complaint,
            $event->note,
        );
    }
}

