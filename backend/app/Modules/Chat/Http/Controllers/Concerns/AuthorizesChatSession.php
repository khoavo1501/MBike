<?php

namespace App\Modules\Chat\Http\Controllers\Concerns;

use App\Modules\Chat\Models\ChatSession;
use Illuminate\Http\Request;

trait AuthorizesChatSession
{
    /**
     * Cho phép chủ phiên đã đăng nhập hoặc khách có đúng token phiên.
     */
    protected function authorizeSession(Request $request, ChatSession $session): void
    {
        $user = $request->user('sanctum');

        if ($session->user_id !== null && $user !== null && (int) $user->id === (int) $session->user_id) {
            return;
        }

        $token = $request->header('X-Chat-Token') ?? $request->input('guest_token');

        if ($session->guest_token !== null && is_string($token) && $token !== '' && hash_equals($session->guest_token, hash('sha256', $token))) {
            return;
        }

        abort(403, 'Bạn không có quyền truy cập phiên chat này.');
    }
}
