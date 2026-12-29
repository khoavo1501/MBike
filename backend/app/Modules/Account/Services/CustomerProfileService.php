<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Events\AccountActionPerformed;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CustomerProfileService
{
    /**
     * @param  array{full_name: string, phone?: string|null}  $data
     */
    public function updateProfile(User $user, array $data): User
    {
        $user->forceFill([
            'full_name' => $data['full_name'],
            'phone' => $data['phone'] ?? null,
        ])->save();

        return $user->load(['roles', 'socialAccounts']);
    }

    public function changePassword(
        User $user,
        ?string $currentPassword,
        string $newPassword,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void
    {
        if ($user->password !== null) {
            if ($currentPassword === null || $currentPassword === '' || ! Hash::check($currentPassword, $user->password)) {
                throw ValidationException::withMessages([
                    'current_password' => ['Mật khẩu hiện tại không chính xác.'],
                ]);
            }

            if (Hash::check($newPassword, $user->password)) {
                throw ValidationException::withMessages([
                    'password' => ['Mật khẩu mới phải khác mật khẩu hiện tại.'],
                ]);
            }
        }

        $user->forceFill([
            'password' => $newPassword,
            'failed_login_count' => 0,
            'locked_until' => null,
        ])->save();

        $currentTokenId = $user->currentAccessToken()?->id;

        if ($currentTokenId !== null) {
            $user->tokens()->where('id', '!=', $currentTokenId)->delete();
        }

        AccountActionPerformed::dispatch(
            $user,
            'customer_change_password',
            $user,
            null,
            null,
            $ipAddress,
            $userAgent,
        );
    }

    public function uploadAvatar(User $user, UploadedFile $file): User
    {
        $oldAvatarUrl = $user->avatar_url;

        $path = $file->store('avatars', 'public');
        $url = Storage::disk('public')->url($path);

        $user->forceFill([
            'avatar_url' => $url,
        ])->save();

        $this->deleteOldLocalAvatar($oldAvatarUrl);

        return $user->load(['roles', 'socialAccounts']);
    }

    private function deleteOldLocalAvatar(?string $avatarUrl): void
    {
        if (! is_string($avatarUrl) || $avatarUrl === '') {
            return;
        }

        $storagePrefix = '/storage/';
        $position = strpos($avatarUrl, $storagePrefix);

        if ($position === false) {
            return;
        }

        $relativePath = substr($avatarUrl, $position + strlen($storagePrefix));

        if (Str::startsWith($relativePath, 'avatars/')) {
            Storage::disk('public')->delete($relativePath);
        }
    }
}
