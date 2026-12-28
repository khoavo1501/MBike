<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AddressBookTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_customer_can_crud_addresses_and_manage_default(): void
    {
        $user = $this->makeCustomer('addr@example.com');
        $token = $user->createToken('customer-auth', ['customer'])->plainTextToken;

        $first = $this->withToken($token)
            ->postJson('/api/v1/me/addresses', $this->payload('Nguyen A'))
            ->assertCreated()
            ->assertJsonPath('data.is_default', true);

        $firstId = $first->json('data.id');

        $second = $this->withToken($token)
            ->postJson('/api/v1/me/addresses', $this->payload('Nguyen B', false))
            ->assertCreated()
            ->assertJsonPath('data.is_default', false);

        $secondId = $second->json('data.id');

        $this->withToken($token)
            ->patchJson("/api/v1/me/addresses/{$secondId}/default")
            ->assertOk()
            ->assertJsonPath('data.is_default', true);

        $this->assertDatabaseHas('addresses', ['id' => $firstId, 'is_default' => false]);
        $this->assertDatabaseHas('addresses', ['id' => $secondId, 'is_default' => true]);

        $this->withToken($token)
            ->putJson("/api/v1/me/addresses/{$secondId}", $this->payload('Nguyen B Updated', true))
            ->assertOk()
            ->assertJsonPath('data.receiver_name', 'Nguyen B Updated');

        $this->withToken($token)
            ->getJson('/api/v1/me/addresses')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $secondId);

        $this->withToken($token)
            ->deleteJson("/api/v1/me/addresses/{$secondId}")
            ->assertOk();

        $this->assertDatabaseHas('addresses', ['id' => $firstId, 'is_default' => true]);
    }

    public function test_customer_cannot_modify_other_users_address(): void
    {
        $owner = $this->makeCustomer('owner@example.com');
        $other = $this->makeCustomer('other@example.com');

        $ownerToken = $owner->createToken('customer-auth', ['customer'])->plainTextToken;
        $otherToken = $other->createToken('customer-auth', ['customer'])->plainTextToken;

        $addressId = $this->withToken($ownerToken)
            ->postJson('/api/v1/me/addresses', $this->payload('Owner'))
            ->assertCreated()
            ->json('data.id');

        $this->app['auth']->forgetGuards();

        $this->withToken($otherToken)
            ->putJson("/api/v1/me/addresses/{$addressId}", $this->payload('Hacker'))
            ->assertNotFound();

        $this->withToken($otherToken)
            ->deleteJson("/api/v1/me/addresses/{$addressId}")
            ->assertNotFound();
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(string $name, bool $isDefault = false): array
    {
        return [
            'receiver_name' => $name,
            'receiver_phone' => '0901234567',
            'province' => 'TP. Hồ Chí Minh',
            'district' => 'Quận 1',
            'ward' => 'Phường Bến Nghé',
            'street' => '123 Lê Lợi',
            'is_default' => $isDefault,
        ];
    }

    private function makeCustomer(string $email): User
    {
        $user = User::factory()->create(['email' => $email]);
        $user->assignRole(RoleName::Customer->value);

        return $user;
    }
}
