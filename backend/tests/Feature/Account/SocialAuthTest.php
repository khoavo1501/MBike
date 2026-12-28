<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Enums\SocialProvider;
use App\Modules\Account\Models\SocialAccount;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SocialAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);

        config([
            'app.frontend_url' => 'http://localhost:5173',
            'services.google' => [
                'client_id' => 'google-test-client-id',
                'client_secret' => 'google-test-client-secret',
                'redirect' => 'http://localhost:8000/api/v1/auth/social/google/callback',
            ],
            'services.facebook' => [
                'client_id' => 'facebook-test-client-id',
                'client_secret' => 'facebook-test-client-secret',
                'redirect' => 'http://localhost:8000/api/v1/auth/social/facebook/callback',
            ],
        ]);
    }

    public function test_google_redirect_returns_authorization_url_in_json_mode(): void
    {
        $response = $this->getJson('/api/v1/auth/social/google/redirect?mode=json');

        $response->assertOk()
            ->assertJsonPath('data.provider', 'google');

        $url = (string) $response->json('data.url');
        $this->assertStringStartsWith('https://accounts.google.com/o/oauth2/v2/auth?', $url);
        $this->assertStringContainsString('client_id=google-test-client-id', $url);
    }

    public function test_google_callback_creates_customer_and_returns_token(): void
    {
        $redirectResponse = $this->getJson('/api/v1/auth/social/google/redirect?mode=json');
        $state = $this->extractStateFromUrl((string) $redirectResponse->json('data.url'));

        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'google-access-token',
                'token_type' => 'Bearer',
            ]),
            'https://www.googleapis.com/oauth2/v3/userinfo' => Http::response([
                'sub' => 'google-user-123',
                'email' => 'googleuser@example.com',
                'email_verified' => true,
                'name' => 'Google Rider',
                'picture' => 'https://example.com/avatar.jpg',
            ]),
        ]);

        $callbackResponse = $this->getJson("/api/v1/auth/social/google/callback?code=valid-code&state={$state}");

        $callbackResponse->assertOk()
            ->assertJsonPath('data.user.email', 'googleuser@example.com')
            ->assertJsonPath('data.user.full_name', 'Google Rider')
            ->assertJsonPath('data.user.role', RoleName::Customer->value)
            ->assertJsonPath('data.user.social_providers', ['google'])
            ->assertJsonPath('data.token_type', 'Bearer');

        $this->assertDatabaseHas('social_accounts', [
            'provider' => SocialProvider::Google->value,
            'provider_user_id' => 'google-user-123',
        ]);
    }

    public function test_google_callback_links_existing_customer_by_email(): void
    {
        $existingUser = User::factory()->create([
            'email' => 'linked@example.com',
            'full_name' => 'Existing Rider',
        ]);
        $existingUser->assignRole(RoleName::Customer->value);

        $redirectResponse = $this->getJson('/api/v1/auth/social/google/redirect?mode=json');
        $state = $this->extractStateFromUrl((string) $redirectResponse->json('data.url'));

        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'google-access-token',
            ]),
            'https://www.googleapis.com/oauth2/v3/userinfo' => Http::response([
                'sub' => 'google-link-456',
                'email' => 'linked@example.com',
                'email_verified' => true,
                'name' => 'Existing Rider',
            ]),
        ]);

        $this->getJson("/api/v1/auth/social/google/callback?code=valid-code&state={$state}")
            ->assertOk()
            ->assertJsonPath('data.user.id', $existingUser->id)
            ->assertJsonPath('data.user.social_providers', ['google']);

        $this->assertSame(1, User::count());
        $this->assertSame(1, SocialAccount::count());
    }

    public function test_facebook_callback_creates_customer_even_without_email(): void
    {
        $redirectResponse = $this->getJson('/api/v1/auth/social/facebook/redirect?mode=json');
        $state = $this->extractStateFromUrl((string) $redirectResponse->json('data.url'));

        Http::fake([
            'https://graph.facebook.com/v21.0/oauth/access_token*' => Http::response([
                'access_token' => 'fb-access-token',
            ]),
            'https://graph.facebook.com/v21.0/me*' => Http::response([
                'id' => 'fb-user-999',
                'name' => 'Facebook Rider',
                'picture' => [
                    'data' => [
                        'url' => 'https://example.com/fb.jpg',
                    ],
                ],
            ]),
        ]);

        $this->getJson("/api/v1/auth/social/facebook/callback?code=fb-code&state={$state}")
            ->assertOk()
            ->assertJsonPath('data.user.email', null)
            ->assertJsonPath('data.user.full_name', 'Facebook Rider')
            ->assertJsonPath('data.user.social_providers', ['facebook']);

        $this->assertDatabaseHas('social_accounts', [
            'provider' => SocialProvider::Facebook->value,
            'provider_user_id' => 'fb-user-999',
        ]);
    }

    public function test_social_callback_rejects_invalid_state(): void
    {
        $this->getJson('/api/v1/auth/social/google/callback?code=abc&state=invalid-state')
            ->assertUnprocessable();
    }

    public function test_social_redirect_returns_503_when_credentials_missing(): void
    {
        config(['services.facebook.client_id' => null]);

        $this->getJson('/api/v1/auth/social/facebook/redirect?mode=json')
            ->assertStatus(503);
    }

    private function extractStateFromUrl(string $url): string
    {
        $queryString = (string) parse_url($url, PHP_URL_QUERY);
        parse_str($queryString, $params);

        return (string) ($params['state'] ?? '');
    }
}
