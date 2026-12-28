<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Http\Requests\ResendVerificationRequest;
use App\Modules\Account\Http\Requests\VerifyEmailRequest;
use App\Modules\Account\Http\Resources\UserResource;
use App\Modules\Account\Services\EmailVerificationService;
use Illuminate\Http\JsonResponse;

class EmailVerificationController extends Controller
{
    public function __construct(
        private readonly EmailVerificationService $verificationService,
    ) {}

    public function verify(VerifyEmailRequest $request): JsonResponse
    {
        $user = $this->verificationService->verify(
            $request->validated('email'),
            $request->validated('code'),
        );

        return $this->success(
            new UserResource($user),
            'Xác thực email thành công.',
        );
    }

    public function resend(ResendVerificationRequest $request): JsonResponse
    {
        $this->verificationService->resendByEmail($request->validated('email'));

        return $this->success(
            null,
            'Nếu email chưa xác thực và tồn tại trong hệ thống, mã xác thực đã được gửi.',
        );
    }
}
