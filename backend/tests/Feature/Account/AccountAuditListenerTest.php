<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Events\AccountActionPerformed;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AccountAuditListenerTest extends TestCase
{
    use RefreshDatabase;

    public function test_account_action_event_is_written_to_audit_logs(): void
    {
        $actor = User::factory()->create(['username' => 'ad001', 'email' => null]);
        $target = User::factory()->create(['username' => 'st001', 'email' => null]);

        AccountActionPerformed::dispatch(
            $actor,
            'lock_user',
            $target,
            ['status' => 'active'],
            ['status' => 'locked'],
            '127.0.0.1',
            'PHPUnit',
        );

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $actor->id,
            'action' => 'lock_user',
            'target_type' => 'users',
            'target_id' => $target->id,
            'ip_address' => '127.0.0.1',
        ]);
    }
}
