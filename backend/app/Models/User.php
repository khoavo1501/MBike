<?php

namespace App\Models;

use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Models\Address;
use App\Modules\Account\Models\AuditLog;
use App\Modules\Account\Models\SocialAccount;
use App\Modules\Account\Models\StaffProfile;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable, SoftDeletes;

    protected string $guard_name = 'web';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'username',
        'email',
        'password',
        'full_name',
        'phone',
        'avatar_url',
        'status',
        'must_change_password',
        'failed_login_count',
        'locked_until',
        'email_verified_at',
        'last_login_at',
    ];

    /**
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => UserStatus::class,
            'must_change_password' => 'boolean',
            'failed_login_count' => 'integer',
            'locked_until' => 'datetime',
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function socialAccounts(): HasMany
    {
        return $this->hasMany(SocialAccount::class);
    }

    public function staffProfile(): HasOne
    {
        return $this->hasOne(StaffProfile::class, 'user_id');
    }

    public function addresses(): HasMany
    {
        return $this->hasMany(Address::class);
    }

    public function auditLogs(): HasMany
    {
        return $this->hasMany(AuditLog::class, 'actor_id');
    }

    public function isLocked(): bool
    {
        return $this->status === UserStatus::Locked;
    }

    public function isTemporarilyLocked(): bool
    {
        return $this->locked_until !== null && $this->locked_until->isFuture();
    }

    public function isInternal(): bool
    {
        return $this->username !== null || $this->hasAnyRole(RoleName::internalValues());
    }

    public function isCustomer(): bool
    {
        return ! $this->isInternal() && $this->hasRole(RoleName::Customer->value);
    }

    public function primaryRole(): ?RoleName
    {
        $roleName = $this->roles->first()?->name ?? $this->getRoleNames()->first();

        return is_string($roleName) ? RoleName::tryFrom($roleName) : null;
    }

    public function roleLevel(): int
    {
        return $this->primaryRole()?->level() ?? PHP_INT_MAX;
    }
}
