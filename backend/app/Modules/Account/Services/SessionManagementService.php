<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Events\AccountActionPerformed;
use Illuminate\Database\Eloquent\Collection;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpKernel\Exception\HttpException;

class SessionManagementService
{
    /**
     * @return Collection<int, PersonalAccessToken>
     */
    public function list(User $user): Collection
    {
        return $user->tokens()
            ->orderByDesc('last_used_at')
            ->orderByDesc('id')
            ->get();
    }

    public function revoke(
        User $user,
        int $tokenId,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        $token = $user->tokens()->find($tokenId);

        if (! $token) {
            throw new HttpException(404, 'Không tìm thấy phiên đăng nhập.');
        }

        $tokenName = $token->name;
        $token->delete();

        AccountActionPerformed::dispatch(
            $user,
            'session_revoked',
            $user,
            ['token_id' => $tokenId, 'token_name' => $tokenName],
            null,
            $ipAddress,
            $userAgent,
        );
    }

    public function revokeOthers(
        User $user,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): int {
        $currentToken = $user->currentAccessToken();
        $currentTokenId = $currentToken instanceof PersonalAccessToken ? $currentToken->getKey() : null;

        if (! is_numeric($currentTokenId) || (int) $currentTokenId <= 0) {
            throw new HttpException(409, 'Không xác định được phiên đăng nhập hiện tại để giữ lại.');
        }

        $revokedCount = $user->tokens()
            ->where('id', '!=', (int) $currentTokenId)
            ->delete();

        AccountActionPerformed::dispatch(
            $user,
            'sessions_revoked_others',
            $user,
            null,
            ['revoked_count' => $revokedCount],
            $ipAddress,
            $userAgent,
        );

        return $revokedCount;
    }
}
