<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Models\AuditLog;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Str;

class AuditLogService
{
    /**
     * @param  array<string, mixed>|null  $oldValues
     * @param  array<string, mixed>|null  $newValues
     */
    public function record(
        ?User $actor,
        string $action,
        ?string $targetType = null,
        ?int $targetId = null,
        ?array $oldValues = null,
        ?array $newValues = null,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): AuditLog {
        return AuditLog::create([
            'actor_id' => $actor?->id,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'old_values' => $oldValues,
            'new_values' => $newValues,
            'ip_address' => $ipAddress,
            'user_agent' => $userAgent !== null ? Str::limit($userAgent, 500, '') : null,
            'created_at' => now(),
        ]);
    }

    /**
     * @param  array{actor_id?: int|null, action?: string|null, target_type?: string|null, from?: string|null, to?: string|null, q?: string|null, per_page?: int}  $filters
     */
    public function paginate(array $filters = []): LengthAwarePaginator
    {
        $perPage = max(1, min(100, (int) ($filters['per_page'] ?? 20)));

        $query = AuditLog::query()
            ->with('actor:id,username,email,full_name')
            ->orderByDesc('id');

        if (! empty($filters['actor_id'])) {
            $query->where('actor_id', (int) $filters['actor_id']);
        }

        if (! empty($filters['action'])) {
            $query->where('action', trim((string) $filters['action']));
        }

        if (! empty($filters['target_type'])) {
            $query->where('target_type', trim((string) $filters['target_type']));
        }

        if (! empty($filters['from'])) {
            $query->whereDate('created_at', '>=', (string) $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('created_at', '<=', (string) $filters['to']);
        }

        if (! empty($filters['q'])) {
            $term = '%'.strtolower(trim((string) $filters['q'])).'%';
            $query->where(function ($q) use ($term): void {
                $q->whereRaw('LOWER(action) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(COALESCE(ip_address, \'\')) LIKE ?', [$term])
                    ->orWhereHas('actor', function ($actorQuery) use ($term): void {
                        $actorQuery->whereRaw('LOWER(COALESCE(username, \'\')) LIKE ?', [$term])
                            ->orWhereRaw('LOWER(full_name) LIKE ?', [$term]);
                    });
            });
        }

        return $query->paginate($perPage);
    }
}
