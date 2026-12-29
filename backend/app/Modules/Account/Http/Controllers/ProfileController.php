<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Http\Requests\ChangePasswordRequest;
use App\Modules\Account\Http\Requests\UpdateProfileRequest;
use App\Modules\Account\Http\Requests\UploadAvatarRequest;
use App\Modules\Account\Http\Resources\UserResource;
use App\Modules\Account\Services\CustomerProfileService;
use Illuminate\Http\JsonResponse;

class ProfileController extends Controller
{
    public function __construct(
        private readonly CustomerProfileService $profileService,
    ) {}

    public function update(UpdateProfileRequest $request): JsonResponse
    {
        $user = $this->profileService->updateProfile($request->user(), $request->validated());

        return $this->success(new UserResource($user), 'Cập nhật hồ sơ thành công.');
    }

    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $data = $request->validated();

        $this->profileService->changePassword(
            $request->user(),
            $data['current_password'] ?? null,
            $data['password'],
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(null, 'Đổi mật khẩu thành công.');
    }

    public function uploadAvatar(UploadAvatarRequest $request): JsonResponse
    {
        $user = $this->profileService->uploadAvatar($request->user(), $request->file('avatar'));

        return $this->success(new UserResource($user), 'Cập nhật ảnh đại diện thành công.');
    }
}
