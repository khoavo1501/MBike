<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Enums\SocialProvider;
use App\Modules\Account\Http\Resources\UserResource;
use App\Modules\Account\Services\SocialAuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpException;

class SocialAuthController extends Controller
{
    public function __construct(
        private readonly SocialAuthService $socialAuthService,
    ) {}

    public function redirect(Request $request, string $provider): JsonResponse|RedirectResponse
    {
        $socialProvider = SocialProvider::tryFrom($provider);

        if (! $socialProvider) {
            abort(404, 'Nhà cung cấp đăng nhập không được hỗ trợ.');
        }

        $mode = $request->query('mode') === 'json' ? 'json' : null;
        $url = $this->socialAuthService->getAuthorizationUrl($socialProvider, $mode);

        if ($mode === 'json') {
            return response()->json([
                'data' => [
                    'provider' => $socialProvider->value,
                    'url' => $url,
                ],
            ]);
        }

        return redirect()->away($url);
    }

    public function callback(Request $request, string $provider): JsonResponse|RedirectResponse
    {
        $socialProvider = SocialProvider::tryFrom($provider);

        if (! $socialProvider) {
            abort(404, 'Nhà cung cấp đăng nhập không được hỗ trợ.');
        }

        $wantsJson = $request->expectsJson() || $request->query('format') === 'json';

        if ($request->filled('error')) {
            $errorMessage = (string) ($request->query('error_description') ?: 'Bạn đã hủy đăng nhập mạng xã hội.');

            return $this->errorResponse($socialProvider, $errorMessage, 400, $wantsJson);
        }

        $code = trim((string) $request->query('code', ''));
        $state = trim((string) $request->query('state', ''));

        if ($code === '' || $state === '') {
            return $this->errorResponse(
                $socialProvider,
                'Thiếu tham số xác thực (code hoặc state) từ nhà cung cấp.',
                422,
                $wantsJson,
            );
        }

        try {
            $result = $this->socialAuthService->handleCallback($socialProvider, $code, $state);
        } catch (HttpException $exception) {
            return $this->errorResponse(
                $socialProvider,
                $exception->getMessage(),
                $exception->getStatusCode(),
                $wantsJson,
            );
        }

        if ($wantsJson || $result['mode'] === 'json') {
            return response()->json([
                'message' => 'Đăng nhập thành công.',
                'data' => [
                    'user' => new UserResource($result['user']),
                    'token' => $result['token'],
                    'token_type' => $result['token_type'],
                ],
            ]);
        }

        $frontendCallbackUrl = $this->frontendCallbackUrl([
            'provider' => $socialProvider->value,
            'token' => $result['token'],
            'token_type' => $result['token_type'],
        ]);

        return redirect()->away($frontendCallbackUrl);
    }

    private function errorResponse(
        SocialProvider $provider,
        string $message,
        int $statusCode,
        bool $wantsJson,
    ): JsonResponse|RedirectResponse {
        if ($wantsJson) {
            return response()->json([
                'message' => $message,
            ], $statusCode);
        }

        return redirect()->away($this->frontendCallbackUrl([
            'provider' => $provider->value,
            'error' => $message,
        ]));
    }

    /**
     * @param  array<string, string>  $query
     */
    private function frontendCallbackUrl(array $query): string
    {
        $baseUrl = rtrim((string) config('app.frontend_url', 'http://localhost:5173'), '/');

        return $baseUrl.'/auth/social/callback?'.http_build_query($query);
    }
}
