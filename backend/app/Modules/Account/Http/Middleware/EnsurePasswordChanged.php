<?php

namespace App\Modules\Account\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePasswordChanged
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user->must_change_password) {
            return response()->json([
                'message' => 'Bạn cần đổi mật khẩu ở lần đăng nhập đầu tiên trước khi tiếp tục.',
            ], 403);
        }

        return $next($request);
    }
}
