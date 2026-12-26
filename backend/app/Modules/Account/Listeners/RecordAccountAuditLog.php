<?php

namespace App\Modules\Account\Listeners;

use App\Modules\Account\Events\AccountActionPerformed;
use App\Modules\Account\Services\AuditLogService;

class RecordAccountAuditLog
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    public function handle(AccountActionPerformed $event): void
    {
        $this->auditLogService->record(
            actor: $event->actor,
            action: $event->action,
            targetType: $event->target !== null ? 'users' : null,
            targetId: $event->target?->id,
            oldValues: $event->oldValues,
            newValues: $event->newValues,
            ipAddress: $event->ipAddress,
            userAgent: $event->userAgent,
        );
    }
}
