<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Enums\SocialProvider;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Events\AccountActionPerformed;
use App\Modules\Account\Models\SocialAccount;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpKernel\Exception\HttpException;

class SocialAuthService
{
    private const STATE_TTL_MINUTES = 10;

    private const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

    private const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

    private const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';

    private const FACEBOOK_AUTH_URL = 'https://www.facebook.com/v21.0/dialog/oauth';

    private const FACEBOOK_TOKEN_URL = 'https://graph.facebook.com/v21.0/oauth/access_token';

    private const FACEBOOK_USERINFO_URL = 'https://graph.facebook.com/v21.0/me';

    public function getAuthorizationUrl(SocialProvider $provider, ?string $responseMode = null): string
    {
        $config = $this->getProviderConfig($provider);
        $state = Str::random(40);

        Cache::put(
            $this->stateCacheKey($state),
            [
                'provider' => $provider->value,
                'mode' => $responseMode,
            ],
            now()->addMinutes(self::STATE_TTL_MINUTES),
        );

        return match ($provider) {
            SocialProvider::Google => self::GOOGLE_AUTH_URL.'?'.http_build_query([
                'client_id' => $config['client_id'],
                'redirect_uri' => $config['redirect'],
                'response_type' => 'code',
                'scope' => 'openid email profile',
                'state' => $state,
                'access_type' => 'online',
                'prompt' => 'select_account',
            ]),
            SocialProvider::Facebook => self::FACEBOOK_AUTH_URL.'?'.http_build_query([
                'client_id' => $config['client_id'],
                'redirect_uri' => $config['redirect'],
                'response_type' => 'code',
                'scope' => 'email,public_profile',
                'state' => $state,
            ]),
        };
    }

    /**
     * @return array{user: User, token: string, token_type: string, mode: string|null}
     */
    public function handleCallback(SocialProvider $provider, string $code, string $state): array
    {
        $statePayload = Cache::pull($this->stateCacheKey($state));

        if (! is_array($statePayload) || ($statePayload['provider'] ?? null) !== $provider->value) {
            throw new HttpException(422, 'Phiên đăng nhập mạng xã hội không hợp lệ hoặc đã hết hạn.');
        }

        $config = $this->getProviderConfig($provider);
        $profile = match ($provider) {
            SocialProvider::Google => $this->fetchGoogleProfile($config, $code),
            SocialProvider::Facebook => $this->fetchFacebookProfile($config, $code),
        };

        $user = $this->findOrCreateUser($provider, $profile);
        $token = $user->createToken("social-{$provider->value}", ['customer'])->plainTextToken;

        AccountActionPerformed::dispatch(
            $user,
            'social_login',
            $user,
            null,
            ['provider' => $provider->value],
            request()?->ip(),
            request()?->userAgent(),
        );

        return [
            'user' => $user->load(['roles', 'socialAccounts']),
            'token' => $token,
            'token_type' => 'Bearer',
            'mode' => is_string($statePayload['mode'] ?? null) ? $statePayload['mode'] : null,
        ];
    }

    /**
     * @return array{client_id: string, client_secret: string, redirect: string}
     */
    private function getProviderConfig(SocialProvider $provider): array
    {
        $config = config("services.{$provider->value}");

        $clientId = is_array($config) ? trim((string) ($config['client_id'] ?? '')) : '';
        $clientSecret = is_array($config) ? trim((string) ($config['client_secret'] ?? '')) : '';
        $redirect = is_array($config) ? trim((string) ($config['redirect'] ?? '')) : '';

        if ($clientId === '' || $clientSecret === '' || $redirect === '') {
            throw new HttpException(
                503,
                "Chưa cấu hình đầy đủ thông tin OAuth cho {$provider->value} (client_id, client_secret, redirect_uri).",
            );
        }

        return [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'redirect' => $redirect,
        ];
    }

    /**
     * @param  array{client_id: string, client_secret: string, redirect: string}  $config
     * @return array{provider_user_id: string, email: string|null, email_verified: bool, full_name: string, avatar_url: string|null}
     */
    private function fetchGoogleProfile(array $config, string $code): array
    {
        $tokenResponse = Http::asForm()
            ->acceptJson()
            ->timeout(15)
            ->post(self::GOOGLE_TOKEN_URL, [
                'client_id' => $config['client_id'],
                'client_secret' => $config['client_secret'],
                'code' => $code,
                'redirect_uri' => $config['redirect'],
                'grant_type' => 'authorization_code',
            ]);

        if (! $tokenResponse->successful() || ! is_string($tokenResponse->json('access_token'))) {
            throw new HttpException(502, 'Không thể xác thực mã đăng nhập với Google.');
        }

        $userResponse = Http::withToken($tokenResponse->json('access_token'))
            ->acceptJson()
            ->timeout(15)
            ->get(self::GOOGLE_USERINFO_URL);

        if (! $userResponse->successful() || ! is_string($userResponse->json('sub'))) {
            throw new HttpException(502, 'Không thể lấy thông tin người dùng từ Google.');
        }

        $email = $userResponse->json('email');

        return [
            'provider_user_id' => (string) $userResponse->json('sub'),
            'email' => is_string($email) && $email !== '' ? strtolower(trim($email)) : null,
            'email_verified' => (bool) $userResponse->json('email_verified', false),
            'full_name' => trim((string) ($userResponse->json('name') ?? '')),
            'avatar_url' => is_string($userResponse->json('picture')) ? $userResponse->json('picture') : null,
        ];
    }

    /**
     * @param  array{client_id: string, client_secret: string, redirect: string}  $config
     * @return array{provider_user_id: string, email: string|null, email_verified: bool, full_name: string, avatar_url: string|null}
     */
    private function fetchFacebookProfile(array $config, string $code): array
    {
        $tokenResponse = Http::acceptJson()
            ->timeout(15)
            ->get(self::FACEBOOK_TOKEN_URL, [
                'client_id' => $config['client_id'],
                'client_secret' => $config['client_secret'],
                'redirect_uri' => $config['redirect'],
                'code' => $code,
            ]);

        if (! $tokenResponse->successful() || ! is_string($tokenResponse->json('access_token'))) {
            throw new HttpException(502, 'Không thể xác thực mã đăng nhập với Facebook.');
        }

        $userResponse = Http::acceptJson()
            ->timeout(15)
            ->get(self::FACEBOOK_USERINFO_URL, [
                'fields' => 'id,name,email,picture.type(large)',
                'access_token' => $tokenResponse->json('access_token'),
            ]);

        if (! $userResponse->successful() || ! is_string($userResponse->json('id'))) {
            throw new HttpException(502, 'Không thể lấy thông tin người dùng từ Facebook.');
        }

        $email = $userResponse->json('email');
        $pictureUrl = $userResponse->json('picture.data.url');

        return [
            'provider_user_id' => (string) $userResponse->json('id'),
            'email' => is_string($email) && $email !== '' ? strtolower(trim($email)) : null,
            'email_verified' => is_string($email) && $email !== '',
            'full_name' => trim((string) ($userResponse->json('name') ?? '')),
            'avatar_url' => is_string($pictureUrl) ? $pictureUrl : null,
        ];
    }

    /**
     * @param  array{provider_user_id: string, email: string|null, email_verified: bool, full_name: string, avatar_url: string|null}  $profile
     */
    private function findOrCreateUser(SocialProvider $provider, array $profile): User
    {
        return DB::transaction(function () use ($provider, $profile): User {
            $socialAccount = SocialAccount::query()
                ->where('provider', $provider->value)
                ->where('provider_user_id', $profile['provider_user_id'])
                ->first();

            if ($socialAccount) {
                $user = User::withTrashed()->find($socialAccount->user_id);

                if (! $user || $user->trashed()) {
                    throw new HttpException(403, 'Tài khoản này đã bị vô hiệu hóa.');
                }

                $this->ensureAllowedForSocialLogin($user);

                $user->forceFill([
                    'avatar_url' => $user->avatar_url ?: $profile['avatar_url'],
                    'failed_login_count' => 0,
                    'locked_until' => null,
                    'last_login_at' => now(),
                ])->save();

                return $user;
            }

            if ($profile['email'] !== null) {
                $existingUser = User::withTrashed()
                    ->where('email', $profile['email'])
                    ->first();

                if ($existingUser) {
                    if ($existingUser->trashed()) {
                        throw new HttpException(403, 'Tài khoản này đã bị vô hiệu hóa.');
                    }

                    $this->ensureAllowedForSocialLogin($existingUser);

                    $updates = [
                        'avatar_url' => $existingUser->avatar_url ?: $profile['avatar_url'],
                        'failed_login_count' => 0,
                        'locked_until' => null,
                        'last_login_at' => now(),
                    ];

                    if ($existingUser->email_verified_at === null && $profile['email_verified']) {
                        $updates['email_verified_at'] = now();

                        if ($existingUser->status === UserStatus::PendingVerification) {
                            $updates['status'] = UserStatus::Active;
                        }
                    }

                    $existingUser->forceFill($updates)->save();

                    SocialAccount::create([
                        'user_id' => $existingUser->id,
                        'provider' => $provider,
                        'provider_user_id' => $profile['provider_user_id'],
                        'created_at' => now(),
                    ]);

                    return $existingUser;
                }
            }

            $newUser = User::create([
                'full_name' => $profile['full_name'] !== '' ? $profile['full_name'] : 'Khách hàng MBike',
                'email' => $profile['email'],
                'password' => null,
                'avatar_url' => $profile['avatar_url'],
                'status' => UserStatus::Active,
                'email_verified_at' => $profile['email'] !== null && $profile['email_verified'] ? now() : null,
                'last_login_at' => now(),
            ]);

            $customerRole = Role::firstOrCreate([
                'name' => RoleName::Customer->value,
                'guard_name' => 'web',
            ]);

            $newUser->assignRole($customerRole);

            SocialAccount::create([
                'user_id' => $newUser->id,
                'provider' => $provider,
                'provider_user_id' => $profile['provider_user_id'],
                'created_at' => now(),
            ]);

            return $newUser;
        });
    }

    private function ensureAllowedForSocialLogin(User $user): void
    {
        if ($user->isInternal()) {
            throw new HttpException(403, 'Đăng nhập mạng xã hội chỉ áp dụng cho tài khoản khách hàng.');
        }

        if ($user->isLocked()) {
            throw new HttpException(403, 'Tài khoản của bạn đã bị khóa.');
        }
    }

    private function stateCacheKey(string $state): string
    {
        return "social_oauth_state:{$state}";
    }
}
