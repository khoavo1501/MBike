<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Events\AccountActionPerformed;
use App\Modules\Account\Models\StaffProfile;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpKernel\Exception\HttpException;

class StaffAccountService
{
    public function __construct(
        private readonly UsernameGeneratorService $usernameGenerator,
    ) {}

    /**
     * @param  array{q?: string|null, role?: string|null, status?: string|null, per_page?: int}  $filters
     */
    public function paginate(User $actor, array $filters = []): LengthAwarePaginator
    {
        $perPage = max(1, min(100, (int) ($filters['per_page'] ?? 20)));

        $query = User::query()
            ->with(['roles', 'staffProfile'])
            ->whereNotNull('username')
            ->orderByDesc('id');

        if ($actor->primaryRole() === RoleName::Manager) {
            $query->whereHas('staffProfile', function ($q) use ($actor): void {
                $q->where('manager_id', $actor->id);
            });
        }

        if (! empty($filters['role']) && in_array($filters['role'], RoleName::internalValues(), true)) {
            $query->role($filters['role']);
        }

        if (! empty($filters['status']) && in_array($filters['status'], [UserStatus::Active->value, UserStatus::Locked->value], true)) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['q'])) {
            $term = '%'.strtolower(trim((string) $filters['q'])).'%';
            $query->where(function ($q) use ($term): void {
                $q->whereRaw('LOWER(username) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(full_name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(COALESCE(phone, \'\')) LIKE ?', [$term]);
            });
        }

        return $query->paginate($perPage);
    }

    public function findOrFail(int $id): User
    {
        $target = User::query()
            ->with(['roles', 'staffProfile'])
            ->whereNotNull('username')
            ->find($id);

        if (! $target || ! $target->isInternal()) {
            throw new HttpException(404, 'Không tìm thấy tài khoản nội bộ.');
        }

        return $target;
    }

    /**
     * @param  array{full_name: string, phone?: string|null, role: string, manager_id?: int|null}  $data
     * @return array{user: User, temporary_password: string}
     */
    public function create(
        User $actor,
        array $data,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): array {
        $targetRole = RoleName::tryFrom($data['role']);

        if (! $targetRole || ! $actor->can('createStaff', [User::class, $targetRole])) {
            throw new HttpException(403, 'Bạn không có quyền tạo tài khoản với vai trò này.');
        }

        $managerId = $this->resolveManagerId($actor, $targetRole, $data['manager_id'] ?? null);
        $temporaryPassword = $this->generateTemporaryPassword();

        $user = DB::transaction(function () use ($actor, $data, $targetRole, $managerId, $temporaryPassword): User {
            $username = $this->usernameGenerator->generate($targetRole);

            $user = User::create([
                'username' => $username,
                'email' => null,
                'password' => $temporaryPassword,
                'full_name' => $data['full_name'],
                'phone' => $data['phone'] ?? null,
                'status' => UserStatus::Active,
                'must_change_password' => true,
            ]);

            $role = Role::firstOrCreate([
                'name' => $targetRole->value,
                'guard_name' => 'web',
            ]);
            $user->assignRole($role);

            StaffProfile::create([
                'user_id' => $user->id,
                'manager_id' => $managerId,
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);

            return $user;
        });

        AccountActionPerformed::dispatch(
            $actor,
            'create_staff',
            $user,
            null,
            [
                'username' => $user->username,
                'full_name' => $user->full_name,
                'phone' => $user->phone,
                'role' => $targetRole->value,
                'manager_id' => $managerId,
            ],
            $ipAddress,
            $userAgent,
        );

        return [
            'user' => $user->load(['roles', 'staffProfile']),
            'temporary_password' => $temporaryPassword,
        ];
    }

    /**
     * @param  array{full_name: string, phone?: string|null, role?: string|null, manager_id?: int|null}  $data
     */
    public function update(
        User $actor,
        User $target,
        array $data,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): User {
        if (! $actor->can('manageStaff', $target)) {
            throw new HttpException(403, 'Bạn không có quyền chỉnh sửa tài khoản này.');
        }

        $oldValues = [
            'full_name' => $target->full_name,
            'phone' => $target->phone,
            'role' => $target->primaryRole()?->value,
            'manager_id' => $target->staffProfile?->manager_id,
        ];

        $newRole = $target->primaryRole();

        if (isset($data['role']) && $data['role'] !== $newRole?->value) {
            if ($actor->primaryRole() !== RoleName::Admin) {
                throw new HttpException(403, 'Chỉ Admin mới được thay đổi vai trò.');
            }

            $parsedRole = RoleName::tryFrom($data['role']);

            if (! $parsedRole || ! in_array($parsedRole, [RoleName::Manager, RoleName::Staff], true)) {
                throw ValidationException::withMessages([
                    'role' => ['Vai trò chỉ được phép là manager hoặc staff.'],
                ]);
            }

            $newRole = $parsedRole;
        }

        $managerId = $target->staffProfile?->manager_id;

        if ($newRole === RoleName::Manager) {
            $managerId = null;
        } elseif (array_key_exists('manager_id', $data) && $actor->primaryRole() === RoleName::Admin) {
            $managerId = $this->resolveManagerId($actor, RoleName::Staff, $data['manager_id']);
        }

        DB::transaction(function () use ($target, $data, $newRole, $managerId): void {
            $target->forceFill([
                'full_name' => $data['full_name'],
                'phone' => $data['phone'] ?? null,
            ])->save();

            if ($newRole !== null && $target->primaryRole() !== $newRole) {
                $role = Role::firstOrCreate([
                    'name' => $newRole->value,
                    'guard_name' => 'web',
                ]);
                $target->syncRoles([$role]);
            }

            StaffProfile::updateOrCreate(
                ['user_id' => $target->id],
                ['manager_id' => $managerId],
            );
        });

        $target->refresh()->load(['roles', 'staffProfile']);

        AccountActionPerformed::dispatch(
            $actor,
            'update_staff',
            $target,
            $oldValues,
            [
                'full_name' => $target->full_name,
                'phone' => $target->phone,
                'role' => $target->primaryRole()?->value,
                'manager_id' => $target->staffProfile?->manager_id,
            ],
            $ipAddress,
            $userAgent,
        );

        return $target;
    }

    /**
     * @return array{user: User, temporary_password: string}
     */
    public function resetPassword(
        User $actor,
        User $target,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): array {
        if (! $actor->can('manageStaff', $target)) {
            throw new HttpException(403, 'Bạn không có quyền đặt lại mật khẩu cho tài khoản này.');
        }

        $temporaryPassword = $this->generateTemporaryPassword();

        DB::transaction(function () use ($target, $temporaryPassword): void {
            $target->forceFill([
                'password' => $temporaryPassword,
                'must_change_password' => true,
                'failed_login_count' => 0,
                'locked_until' => null,
            ])->save();

            $target->tokens()->delete();
        });

        AccountActionPerformed::dispatch(
            $actor,
            'reset_staff_password',
            $target,
            null,
            ['must_change_password' => true],
            $ipAddress,
            $userAgent,
        );

        return [
            'user' => $target->refresh()->load(['roles', 'staffProfile']),
            'temporary_password' => $temporaryPassword,
        ];
    }

    public function updateStatus(
        User $actor,
        User $target,
        UserStatus $status,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): User {
        if (! $actor->can('manageStaff', $target)) {
            throw new HttpException(403, 'Bạn không có quyền khóa/mở khóa tài khoản này.');
        }

        $oldStatus = $target->status instanceof UserStatus ? $target->status->value : (string) $target->status;

        DB::transaction(function () use ($target, $status): void {
            $attributes = ['status' => $status];

            if ($status === UserStatus::Active) {
                $attributes['failed_login_count'] = 0;
                $attributes['locked_until'] = null;
            }

            $target->forceFill($attributes)->save();

            if ($status === UserStatus::Locked) {
                $target->tokens()->delete();
            }
        });

        AccountActionPerformed::dispatch(
            $actor,
            $status === UserStatus::Locked ? 'lock_staff' : 'unlock_staff',
            $target,
            ['status' => $oldStatus],
            ['status' => $status->value],
            $ipAddress,
            $userAgent,
        );

        return $target->refresh()->load(['roles', 'staffProfile']);
    }

    public function delete(
        User $actor,
        User $target,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        if (! $actor->can('deleteStaff', $target)) {
            throw new HttpException(403, 'Chỉ Admin mới có quyền xóa tài khoản nội bộ cấp dưới.');
        }

        $snapshot = [
            'username' => $target->username,
            'full_name' => $target->full_name,
            'role' => $target->primaryRole()?->value,
        ];

        DB::transaction(function () use ($target): void {
            $target->tokens()->delete();
            $target->delete();
        });

        AccountActionPerformed::dispatch(
            $actor,
            'delete_staff',
            $target,
            $snapshot,
            ['deleted' => true],
            $ipAddress,
            $userAgent,
        );
    }

    private function resolveManagerId(User $actor, RoleName $targetRole, ?int $requestedManagerId): ?int
    {
        if ($targetRole !== RoleName::Staff) {
            return null;
        }

        if ($actor->primaryRole() === RoleName::Manager) {
            return $actor->id;
        }

        if ($requestedManagerId === null) {
            return null;
        }

        $manager = User::query()->with('roles')->find($requestedManagerId);

        if (! $manager || $manager->primaryRole() !== RoleName::Manager) {
            throw ValidationException::withMessages([
                'manager_id' => ['Người quản lý trực tiếp phải là tài khoản có vai trò Manager.'],
            ]);
        }

        return $manager->id;
    }

    private function generateTemporaryPassword(): string
    {
        return 'Mb'.Str::password(length: 10, letters: true, numbers: true, symbols: false, spaces: false).'!';
    }
}
