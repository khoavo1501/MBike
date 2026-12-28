<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Events\AccountActionPerformed;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

class CustomerManagementService
{
    /**
     * @param  array{q?: string|null, status?: string|null, per_page?: int}  $filters
     */
    public function paginate(array $filters = []): LengthAwarePaginator
    {
        $perPage = max(1, min(100, (int) ($filters['per_page'] ?? 20)));

        $query = User::query()
            ->with(['roles', 'socialAccounts'])
            ->role(RoleName::Customer->value)
            ->whereNull('username')
            ->orderByDesc('id');

        if (! empty($filters['status']) && in_array($filters['status'], [
            UserStatus::Active->value,
            UserStatus::Locked->value,
            UserStatus::PendingVerification->value,
        ], true)) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['q'])) {
            $term = '%'.strtolower(trim((string) $filters['q'])).'%';
            $query->where(function ($q) use ($term): void {
                $q->whereRaw('LOWER(full_name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(COALESCE(phone, \'\')) LIKE ?', [$term]);
            });
        }

        return $query->paginate($perPage);
    }

    public function findOrFail(int $id): User
    {
        $customer = User::query()
            ->with(['roles', 'socialAccounts', 'addresses'])
            ->whereNull('username')
            ->find($id);

        if (! $customer || ! $customer->isCustomer()) {
            throw new HttpException(404, 'Không tìm thấy tài khoản khách hàng.');
        }

        return $customer;
    }

    /**
     * @param  array{full_name: string, phone?: string|null}  $data
     */
    public function update(
        User $actor,
        User $customer,
        array $data,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): User {
        if (! $actor->can('manageCustomer', $customer)) {
            throw new HttpException(403, 'Chỉ Admin mới có quyền chỉnh sửa tài khoản khách hàng.');
        }

        $oldValues = [
            'full_name' => $customer->full_name,
            'phone' => $customer->phone,
        ];

        $customer->forceFill([
            'full_name' => $data['full_name'],
            'phone' => $data['phone'] ?? null,
        ])->save();

        AccountActionPerformed::dispatch(
            $actor,
            'update_customer',
            $customer,
            $oldValues,
            [
                'full_name' => $customer->full_name,
                'phone' => $customer->phone,
            ],
            $ipAddress,
            $userAgent,
        );

        return $customer->refresh()->load(['roles', 'socialAccounts']);
    }

    public function updateStatus(
        User $actor,
        User $customer,
        UserStatus $status,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): User {
        if (! $actor->can('manageCustomer', $customer)) {
            throw new HttpException(403, 'Chỉ Admin mới có quyền khóa/mở khóa tài khoản khách hàng.');
        }

        $oldStatus = $customer->status instanceof UserStatus ? $customer->status->value : (string) $customer->status;

        DB::transaction(function () use ($customer, $status): void {
            $attributes = ['status' => $status];

            if ($status === UserStatus::Active) {
                $attributes['failed_login_count'] = 0;
                $attributes['locked_until'] = null;
            }

            $customer->forceFill($attributes)->save();

            if ($status === UserStatus::Locked) {
                $customer->tokens()->delete();
            }
        });

        AccountActionPerformed::dispatch(
            $actor,
            $status === UserStatus::Locked ? 'lock_customer' : 'unlock_customer',
            $customer,
            ['status' => $oldStatus],
            ['status' => $status->value],
            $ipAddress,
            $userAgent,
        );

        return $customer->refresh()->load(['roles', 'socialAccounts']);
    }

    public function delete(
        User $actor,
        User $customer,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        if (! $actor->can('manageCustomer', $customer)) {
            throw new HttpException(403, 'Chỉ Admin mới có quyền xóa tài khoản khách hàng.');
        }

        $snapshot = [
            'email' => $customer->email,
            'full_name' => $customer->full_name,
        ];

        DB::transaction(function () use ($customer): void {
            $customer->tokens()->delete();
            $customer->delete();
        });

        AccountActionPerformed::dispatch(
            $actor,
            'delete_customer',
            $customer,
            $snapshot,
            ['deleted' => true],
            $ipAddress,
            $userAgent,
        );
    }
}
