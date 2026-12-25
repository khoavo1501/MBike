<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Http\Requests\InternalChangePasswordRequest;
use App\Modules\Account\Http\Requests\InternalLoginRequest;
use App\Modules\Account\Http\Requests\InternalUpdateProfileRequest;
use App\Modules\Account\Http\Resources\UserResource;
use App\Modules\Account\Services\InternalAuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InternalAuthController extends Controller
{
    public function __construct(
        private readonly InternalAuthService $internalAuthService,
    ) {}

    public function login(InternalLoginRequest $request): JsonResponse
    {
        $credentials = $request->validated();

        $result = $this->internalAuthService->login(
            $credentials['username'],
            $credentials['password'],
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success([
            'user' => new UserResource($result['user']),
            'token' => $result['token'],
            'token_type' => $result['token_type'],
        ], 'Đăng nhập nội bộ thành công.');
    }

    public function logout(Request $request): JsonResponse
    {
        $this->internalAuthService->logout(
            $request->user(),
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(null, 'Đăng xuất thành công.');
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load(['roles', 'staffProfile']);

        return $this->success(new UserResource($user));
    }

    public function changePassword(InternalChangePasswordRequest $request): JsonResponse
    {
        $data = $request->validated();

        $this->internalAuthService->changePassword(
            $request->user(),
            $data['current_password'],
            $data['password'],
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(null, 'Đổi mật khẩu thành công.');
    }

    public function updateMe(InternalUpdateProfileRequest $request): JsonResponse
    {
        $user = $this->internalAuthService->updateProfile(
            $request->user(),
            $request->validated(),
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(new UserResource($user), 'Cập nhật thông tin cá nhân thành công.');
    }
}
