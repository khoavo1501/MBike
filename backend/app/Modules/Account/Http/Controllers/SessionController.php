<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Http\Resources\SessionTokenResource;
use App\Modules\Account\Services\SessionManagementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SessionController extends Controller
{
    public function __construct(
        private readonly SessionManagementService $sessionService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $tokens = $this->sessionService->list($request->user());

        return $this->success(SessionTokenResource::collection($tokens)->resolve($request));
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $this->sessionService->revoke(
            $request->user(),
            $id,
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(null, 'Đã đăng xuất phiên đăng nhập đã chọn.');
    }

    public function revokeOthers(Request $request): JsonResponse
    {
        $revokedCount = $this->sessionService->revokeOthers(
            $request->user(),
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(
            ['revoked_count' => $revokedCount],
            'Đã đăng xuất tất cả các thiết bị khác.',
        );
    }
}
