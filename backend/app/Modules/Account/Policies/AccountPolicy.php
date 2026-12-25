<?php

namespace App\Modules\Account\Policies;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;

class AccountPolicy
{
    public function viewAnyStaff(User $actor): bool
    {
        return in_array($actor->primaryRole(), [RoleName::Admin, RoleName::Manager], true);
    }

    public function createStaff(User $actor, RoleName $targetRole): bool
    {
        if (! in_array($targetRole, [RoleName::Manager, RoleName::Staff], true)) {
            return false;
        }

        $actorRole = $actor->primaryRole();

        if ($actorRole === RoleName::Admin) {
            return true;
        }

        return $actorRole === RoleName::Manager && $targetRole === RoleName::Staff;
    }

    public function viewStaff(User $actor, User $target): bool
    {
        return $this->manageStaff($actor, $target);
    }

    public function manageStaff(User $actor, User $target): bool
    {
        if ($actor->id === $target->id || ! $target->isInternal()) {
            return false;
        }

        if ($actor->roleLevel() >= $target->roleLevel()) {
            return false;
        }

        if ($actor->primaryRole() === RoleName::Admin) {
            return true;
        }

        if ($actor->primaryRole() === RoleName::Manager && $target->primaryRole() === RoleName::Staff) {
            return $target->staffProfile?->manager_id === $actor->id;
        }

        return false;
    }

    public function deleteStaff(User $actor, User $target): bool
    {
        return $actor->primaryRole() === RoleName::Admin
            && $actor->id !== $target->id
            && $target->isInternal()
            && $actor->roleLevel() < $target->roleLevel();
    }

    public function viewCustomers(User $actor): bool
    {
        return in_array($actor->primaryRole(), [RoleName::Admin, RoleName::Manager], true);
    }

    public function manageCustomer(User $actor, User $target): bool
    {
        return $actor->primaryRole() === RoleName::Admin
            && $actor->id !== $target->id
            && $target->isCustomer();
    }

    public function viewAuditLogs(User $actor): bool
    {
        return $actor->primaryRole() === RoleName::Admin;
    }
}
