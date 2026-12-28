<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CustomerProfileTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_customer_can_update_profile(): void
    {
        $user = $this->makeCustomer('profile@example.com', 'Secret123!');
        $token = $user->createToken('customer-auth', ['customer'])->plainTextToken;

        $this->withToken($token)
            ->putJson('/api/v1/me', [
                'full_name' => 'Nguyen Minh Long',
                'phone' => '0987654321',
            ])
            ->assertOk()
            ->assertJsonPath('data.full_name', 'Nguyen Minh Long')
            ->assertJsonPath('data.phone', '0987654321');
    }

    public function test_customer_can_change_password_and_wrong_current_password_is_rejected(): void
    {
        $user = $this->makeCustomer('pass@example.com', 'OldPass123!');
        $token = $user->createToken('customer-auth', ['customer'])->plainTextToken;

        $this->withToken($token)
            ->putJson('/api/v1/me/password', [
                'current_password' => 'WrongPass!',
                'password' => 'NewPass123!',
                'password_confirmation' => 'NewPass123!',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_password']);

        $this->withToken($token)
            ->putJson('/api/v1/me/password', [
                'current_password' => 'OldPass123!',
                'password' => 'NewPass123!',
                'password_confirmation' => 'NewPass123!',
            ])
            ->assertOk();

        $this->assertTrue(Hash::check('NewPass123!', $user->fresh()->password));
    }

    public function test_social_only_customer_can_set_initial_password(): void
    {
        $user = $this->makeCustomer('social@example.com', null);
        $token = $user->createToken('social-google', ['customer'])->plainTextToken;

        $this->withToken($token)
            ->putJson('/api/v1/me/password', [
                'password' => 'FirstPass123!',
                'password_confirmation' => 'FirstPass123!',
            ])
            ->assertOk();

        $this->assertTrue(Hash::check('FirstPass123!', $user->fresh()->password));
    }

    public function test_customer_can_upload_avatar(): void
    {
        Storage::fake('public');

        $user = $this->makeCustomer('avatar@example.com', 'Secret123!');
        $token = $user->createToken('customer-auth', ['customer'])->plainTextToken;

        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        $file = UploadedFile::fake()->createWithContent('avatar.png', $pngBytes);

        $response = $this->withToken($token)
            ->post('/api/v1/me/avatar', ['avatar' => $file], ['Accept' => 'application/json']);

        $response->assertOk();
        $avatarUrl = (string) $response->json('data.avatar_url');
        $this->assertStringContainsString('/storage/avatars/', $avatarUrl);
    }

    private function makeCustomer(string $email, ?string $password): User
    {
        $user = User::factory()->create([
            'email' => $email,
            'password' => $password,
        ]);
        $user->assignRole(RoleName::Customer->value);

        return $user;
    }
}
