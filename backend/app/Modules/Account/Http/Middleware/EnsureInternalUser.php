<?php

namespace App\Modules\Account\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureInternalUser
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'message' => 'Bạn chưa đăng nhập.',
            ], 401);
        }

        if (! $user->isInternal()) {
            return response()->json([
                'message' => 'Bạn không có quyền truy cập cổng nội bộ.',
            ], 403);
        }

        if ($user->isLocked()) {
            return response()->json([
                'message' => 'Tài khoản của bạn đã bị khóa.',
            ], 403);
        }

        $canChangePassword = $request->routeIs(
            'internal.auth.logout',
            'internal.auth.change-password',
            'internal.me',
        );

        if ($user->must_change_password && ! $canChangePassword) {
            return response()->json([
                'message' => 'Bạn cần đổi mật khẩu ở lần đăng nhập đầu tiên trước khi tiếp tục.',
            ], 403);
        }

        return $next($request);
    }
}
