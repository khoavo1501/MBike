<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Http\Requests\ForgotPasswordRequest;
use App\Modules\Account\Http\Requests\ResetPasswordRequest;
use App\Modules\Account\Http\Requests\VerifyOtpRequest;
use App\Modules\Account\Services\PasswordResetService;
use Illuminate\Http\JsonResponse;

class PasswordResetController extends Controller
{
    public function __construct(
        private readonly PasswordResetService $service,
    ) {}

    public function forgot(ForgotPasswordRequest $request): JsonResponse
    {
        $this->service->sendOtp($request->validated('email'));

        return response()->json([
            'message' => 'Nếu email tồn tại trong hệ thống, mã OTP đã được gửi. Vui lòng kiểm tra hộp thư.',
        ]);
    }

    public function verifyOtp(VerifyOtpRequest $request): JsonResponse
    {
        $token = $this->service->verifyOtp(
            $request->validated('email'),
            $request->validated('otp'),
        );

        return response()->json([
            'message' => 'Xác thực OTP thành công.',
            'data' => ['reset_token' => $token],
        ]);
    }

    public function reset(ResetPasswordRequest $request): JsonResponse
    {
        $data = $request->validated();

        $this->service->resetPassword($data['email'], $data['reset_token'], $data['password']);

        return response()->json([
            'message' => 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.',
        ]);
    }
}
