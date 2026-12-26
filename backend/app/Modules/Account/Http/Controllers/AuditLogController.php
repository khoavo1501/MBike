<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Http\Resources\AuditLogResource;
use App\Modules\Account\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $paginator = $this->auditLogService->paginate([
            'actor_id' => $request->query('actor_id') !== null ? (int) $request->query('actor_id') : null,
            'action' => $request->query('action'),
            'target_type' => $request->query('target_type'),
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'q' => $request->query('q'),
            'per_page' => (int) $request->query('per_page', 20),
        ]);

        return $this->paginated($paginator, AuditLogResource::class);
    }
}
