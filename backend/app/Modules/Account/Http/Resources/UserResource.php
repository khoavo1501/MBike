<?php

namespace App\Modules\Account\Http\Resources;

use App\Modules\Account\Enums\SocialProvider;
use App\Modules\Account\Enums\UserStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $status = $this->status instanceof UserStatus
            ? $this->status->value
            : $this->status;

        $socialProviders = $this->relationLoaded('socialAccounts')
            ? $this->socialAccounts
                ->map(fn ($account) => $account->provider instanceof SocialProvider
                    ? $account->provider->value
                    : $account->provider)
                ->values()
                ->all()
            : [];

        $payload = [
            'id' => $this->id,
            'username' => $this->username,
            'email' => $this->email,
            'full_name' => $this->full_name,
            'phone' => $this->phone,
            'avatar_url' => $this->avatar_url,
            'status' => $status,
            'must_change_password' => (bool) $this->must_change_password,
            'role' => $this->roles->first()?->name,
            'social_providers' => $socialProviders,
            'email_verified_at' => $this->email_verified_at?->toIso8601String(),
            'last_login_at' => $this->last_login_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];

        if ($this->relationLoaded('staffProfile') && $this->staffProfile !== null) {
            $payload['staff_profile'] = [
                'manager_id' => $this->staffProfile->manager_id,
                'created_by' => $this->staffProfile->created_by,
                'created_at' => $this->staffProfile->created_at?->toIso8601String(),
            ];
        }

        return $payload;
    }
}
