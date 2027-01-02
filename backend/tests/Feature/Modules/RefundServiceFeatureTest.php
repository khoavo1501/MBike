<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Order\Models\Order;
use App\Modules\Payment\Services\RefundGatewayException;
use App\Modules\Payment\Services\RefundService;
use App\Modules\Payment\Services\StripeRefundGateway;
use Illuminate\Support\Facades\DB;
use Mockery;
use Stripe\Exception\ApiConnectionException;
use Stripe\Exception\InvalidRequestException;
use Stripe\StripeObject;

class RefundServiceFeatureTest extends CartModuleTestCase
{
    public function test_successful_refund_webhook_updates_refund_payment_and_order(): void
    {
        $customer = User::factory()->create(['email' => 'stripe-refund-webhook@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        $order = Order::query()->create([
            'order_code' => 'STRIPE-REFUND-'.strtoupper(bin2hex(random_bytes(5))),
            'channel' => 'online',
            'user_id' => $customer->id,
            'status' => 'cancelled',
            'payment_status' => 'paid',
            'payment_method' => 'stripe',
            'receiver_name' => 'Stripe Refund Customer',
            'receiver_phone' => '0901234567',
            'shipping_address' => '1 Test Street',
            'subtotal' => 1000,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => 1000,
        ]);
        $paymentId = DB::table('payments')->insertGetId([
            'order_id' => $order->id,
            'method' => 'stripe',
            'provider' => 'stripe',
            'provider_ref' => 'pi_refund_test',
            'amount' => 1000,
            'currency' => 'VND',
            'status' => 'succeeded',
            'paid_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('refunds')->insert([
            'payment_id' => $paymentId,
            'order_id' => $order->id,
            'amount' => 1000,
            'reason' => 'Order canceled.',
            'status' => 'pending',
            'provider_ref' => 're_refund_test',
            'requested_by' => $customer->id,
            'created_at' => now(),
        ]);

        app(RefundService::class)->handleWebhook('re_refund_test', 'succeeded');

        $this->assertDatabaseHas('refunds', [
            'provider_ref' => 're_refund_test',
            'status' => 'succeeded',
        ]);
        $this->assertDatabaseHas('payments', [
            'id' => $paymentId,
            'status' => 'refunded',
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'payment_status' => 'refunded',
        ]);
    }

    public function test_failed_refund_webhook_marks_refund_failed_without_refunding_order(): void
    {
        $customer = User::factory()->create(['email' => 'stripe-refund-failed-webhook@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        [$order, $paymentId] = $this->createPaidStripeOrder($customer, 1000);
        $refundId = $this->createStripeRefund($order, $paymentId, 1000, 're_failed_test');

        $payload = $this->stripeEventPayload(
            'evt_refund_failed',
            'refund.failed',
            ['id' => 're_failed_test', 'object' => 'refund', 'status' => 'failed'],
        );
        $this->postStripeEvent($payload)->assertOk()->assertJsonPath('received', true);
        $this->postStripeEvent($payload)->assertOk()->assertJsonPath('received', true);

        $this->assertDatabaseCount('stripe_webhook_events', 1);
        $this->assertDatabaseHas('refunds', [
            'id' => $refundId,
            'status' => 'failed',
        ]);
        $this->assertDatabaseHas('payments', [
            'id' => $paymentId,
            'status' => 'succeeded',
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'payment_status' => 'paid',
        ]);
    }

    public function test_stripe_rejection_marks_refund_failed_and_leaves_order_paid(): void
    {
        $manager = User::factory()->create(['email' => 'stripe-refund-reject-manager@example.com']);
        $manager->assignRole(RoleName::Manager->value);
        $customer = User::factory()->create(['email' => 'stripe-refund-reject-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        [$order, $paymentId] = $this->createPaidStripeOrder($customer, 1000);

        $gateway = Mockery::mock(StripeRefundGateway::class);
        $gateway->shouldReceive('createRefund')
            ->once()
            ->with('pi_stripe_test', 500, Mockery::type('string'))
            ->andThrow(InvalidRequestException::factory('Refund rejected', 400));
        $this->app->instance(StripeRefundGateway::class, $gateway);

        try {
            app(RefundService::class)->refundPayment($paymentId, $manager->id, 500, 'Stripe rejected it.');
            $this->fail('Expected Stripe to reject the refund.');
        } catch (RefundGatewayException $exception) {
            $this->assertSame(422, $exception->statusCode());
        }

        $this->assertDatabaseHas('refunds', [
            'payment_id' => $paymentId,
            'amount' => 500,
            'status' => 'failed',
        ]);
        $this->assertDatabaseHas('refunds', [
            'payment_id' => $paymentId,
            'error_message' => 'Refund rejected',
        ]);
        $this->assertDatabaseHas('payments', [
            'id' => $paymentId,
            'status' => 'succeeded',
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'payment_status' => 'paid',
        ]);
    }

    public function test_manager_receives_localized_422_json_when_stripe_rejects_refund(): void
    {
        $manager = User::factory()->create(['email' => 'stripe-refund-http-manager@example.com']);
        $manager->assignRole(RoleName::Manager->value);
        $customer = User::factory()->create(['email' => 'stripe-refund-http-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        [, $paymentId] = $this->createPaidStripeOrder($customer, 1000);
        $gateway = Mockery::mock(StripeRefundGateway::class);
        $gateway->shouldReceive('createRefund')
            ->once()
            ->andThrow(InvalidRequestException::factory('Refund rejected', 400));
        $this->app->instance(StripeRefundGateway::class, $gateway);

        $this->withToken($manager->createToken('refund-http-test')->plainTextToken)
            ->postJson("/api/v1/internal/payments/{$paymentId}/refund", [
                'amount' => 500,
                'reason' => 'Hoàn tiền bị Stripe từ chối.',
            ])
            ->assertStatus(422)
            ->assertJsonStructure(['message']);
    }

    public function test_manager_receives_502_json_when_stripe_result_is_uncertain(): void
    {
        $manager = User::factory()->create(['email' => 'stripe-refund-http-uncertain-manager@example.com']);
        $manager->assignRole(RoleName::Manager->value);
        $customer = User::factory()->create(['email' => 'stripe-refund-http-uncertain-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        [, $paymentId] = $this->createPaidStripeOrder($customer, 1000);
        $gateway = Mockery::mock(StripeRefundGateway::class);
        $gateway->shouldReceive('createRefund')
            ->once()
            ->andThrow(ApiConnectionException::factory('Network timeout.'));
        $this->app->instance(StripeRefundGateway::class, $gateway);

        $this->withToken($manager->createToken('refund-http-uncertain-test')->plainTextToken)
            ->postJson("/api/v1/internal/payments/{$paymentId}/refund", [
                'amount' => 500,
                'reason' => 'Chưa xác định được kết quả Stripe.',
            ])
            ->assertStatus(502)
            ->assertJsonStructure(['message']);
    }

    public function test_network_failure_retries_same_refund_with_same_idempotency_key(): void
    {
        $manager = User::factory()->create(['email' => 'stripe-refund-network-manager@example.com']);
        $manager->assignRole(RoleName::Manager->value);
        $customer = User::factory()->create(['email' => 'stripe-refund-network-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        [$order, $paymentId] = $this->createPaidStripeOrder($customer, 1000);
        $calls = 0;
        $refund = StripeObject::constructFrom([
            'id' => 're_network_retry',
            'status' => 'succeeded',
            'amount' => 400,
        ]);
        $idempotencyKeys = [];

        $gateway = Mockery::mock(StripeRefundGateway::class);
        $gateway->shouldReceive('createRefund')
            ->twice()
            ->with('pi_stripe_test', 400, Mockery::type('string'))
            ->andReturnUsing(function (string $paymentIntentId, int $amount, string $idempotencyKey) use (
                &$calls,
                &$idempotencyKeys,
                $refund,
            ): object {
                $calls++;
                $idempotencyKeys[] = $idempotencyKey;
                if ($calls === 1) {
                    throw ApiConnectionException::factory('Network timeout.');
                }

                return $refund;
            });
        $this->app->instance(StripeRefundGateway::class, $gateway);
        $refunds = app(RefundService::class);

        try {
            $refunds->refundPayment($paymentId, $manager->id, 400, 'Partial refund.');
            $this->fail('Expected the first Stripe call to time out.');
        } catch (RefundGatewayException $exception) {
            $this->assertSame(502, $exception->statusCode());
            // The uncertain refund stays in processing so retry will reuse its idempotency key.
        }

        $this->assertDatabaseHas('refunds', [
            'payment_id' => $paymentId,
            'status' => 'processing',
            'error_message' => 'Network timeout.',
        ]);

        $refunds->refundPayment($paymentId, $manager->id, 400, 'Retry after timeout.');

        $this->assertSame(2, $calls);
        $this->assertSame($idempotencyKeys[0], $idempotencyKeys[1]);
        $this->assertStringStartsWith('refund-', $idempotencyKeys[0]);
        $this->assertDatabaseCount('refunds', 1);
        $this->assertDatabaseHas('refunds', [
            'payment_id' => $paymentId,
            'amount' => 400,
            'provider_ref' => 're_network_retry',
            'status' => 'succeeded',
        ]);
        $this->assertDatabaseHas('payments', [
            'id' => $paymentId,
            'status' => 'partially_refunded',
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'payment_status' => 'paid',
        ]);
    }

    public function test_requires_action_is_normalized_to_processing(): void
    {
        $manager = User::factory()->create(['email' => 'stripe-refund-action-manager@example.com']);
        $manager->assignRole(RoleName::Manager->value);
        $customer = User::factory()->create(['email' => 'stripe-refund-action-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        [, $paymentId] = $this->createPaidStripeOrder($customer, 1000);
        $stripeRefund = StripeObject::constructFrom([
            'id' => 're_requires_action',
            'status' => 'requires_action',
            'amount' => 500,
        ]);

        $gateway = Mockery::mock(StripeRefundGateway::class);
        $gateway->shouldReceive('createRefund')->once()->andReturn($stripeRefund);
        $this->app->instance(StripeRefundGateway::class, $gateway);

        $result = app(RefundService::class)->refundPayment($paymentId, $manager->id, 500, 'Needs review.');

        $this->assertSame('processing', $result['status']);
        $this->assertDatabaseHas('refunds', [
            'payment_id' => $paymentId,
            'provider_ref' => 're_requires_action',
            'status' => 'processing',
            'processed_at' => null,
        ]);
    }

    public function test_refund_webhook_requires_action_stays_processing(): void
    {
        $manager = User::factory()->create(['email' => 'stripe-refund-webhook-action-manager@example.com']);
        $manager->assignRole(RoleName::Manager->value);
        $customer = User::factory()->create(['email' => 'stripe-refund-webhook-action-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        [$order, $paymentId] = $this->createPaidStripeOrder($customer, 1000);
        $refundId = $this->createStripeRefund($order, $paymentId, 400, 're_webhook_action');

        app(RefundService::class)->handleWebhook('re_webhook_action', 'requires_action');

        $this->assertDatabaseHas('refunds', [
            'id' => $refundId,
            'status' => 'processing',
            'processed_at' => null,
        ]);
    }

    public function test_retry_older_than_24_hours_checks_stripe_before_creating_again(): void
    {
        $manager = User::factory()->create(['email' => 'stripe-refund-old-retry-manager@example.com']);
        $manager->assignRole(RoleName::Manager->value);
        $customer = User::factory()->create(['email' => 'stripe-refund-old-retry-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        [$order, $paymentId] = $this->createPaidStripeOrder($customer, 1000);
        $refundId = (int) DB::table('refunds')->insertGetId([
            'payment_id' => $paymentId,
            'order_id' => $order->id,
            'amount' => 400,
            'reason' => 'Retry safely.',
            'status' => 'processing',
            'requested_by' => $manager->id,
            'created_at' => now()->subDay(),
            'first_attempt_at' => now()->subHours(25),
            'stripe_metadata_enabled' => true,
        ]);
        $stripeRefund = StripeObject::constructFrom([
            'id' => 're_found_after_delay',
            'status' => 'succeeded',
            'amount' => 400,
        ]);

        $gateway = Mockery::mock(StripeRefundGateway::class);
        $gateway->shouldReceive('findRefund')
            ->once()
            ->with('pi_stripe_test', $refundId)
            ->andReturn($stripeRefund);
        $gateway->shouldNotReceive('createRefund');
        $this->app->instance(StripeRefundGateway::class, $gateway);

        $result = app(RefundService::class)->refundPayment($paymentId, $manager->id, 400, 'Retry safely.');

        $this->assertSame('succeeded', $result['status']);
        $this->assertDatabaseCount('refunds', 1);
        $this->assertDatabaseHas('refunds', [
            'id' => $refundId,
            'provider_ref' => 're_found_after_delay',
            'status' => 'succeeded',
        ]);
    }

    public function test_legacy_uncertain_refund_is_not_resent_without_metadata_match(): void
    {
        $manager = User::factory()->create(['email' => 'stripe-refund-legacy-manager@example.com']);
        $manager->assignRole(RoleName::Manager->value);
        $customer = User::factory()->create(['email' => 'stripe-refund-legacy-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        [$order, $paymentId] = $this->createPaidStripeOrder($customer, 1000);
        DB::table('refunds')->insert([
            'payment_id' => $paymentId,
            'order_id' => $order->id,
            'amount' => 400,
            'reason' => 'Legacy uncertain refund.',
            'status' => 'processing',
            'requested_by' => $manager->id,
            'created_at' => now()->subDay(),
            'first_attempt_at' => now()->subHours(25),
            'stripe_metadata_enabled' => false,
        ]);
        $gateway = Mockery::mock(StripeRefundGateway::class);
        $gateway->shouldReceive('findRefund')->once()->andReturnNull();
        $gateway->shouldNotReceive('createRefund');
        $this->app->instance(StripeRefundGateway::class, $gateway);

        try {
            app(RefundService::class)->refundPayment($paymentId, $manager->id, 400, 'Legacy retry.');
            $this->fail('Expected legacy refund reconciliation to be required.');
        } catch (RefundGatewayException $exception) {
            $this->assertSame(502, $exception->statusCode());
            $this->assertStringContainsString('kiểm tra giao dịch', $exception->getMessage());
        }

        $this->assertDatabaseHas('refunds', [
            'payment_id' => $paymentId,
            'status' => 'processing',
            'stripe_metadata_enabled' => false,
        ]);
    }

    public function test_manager_can_record_manual_cod_refunds_in_parts_and_full_refund_updates_statuses(): void
    {
        $manager = User::factory()->create(['email' => 'manual-refund-manager@example.com']);
        $manager->assignRole(RoleName::Manager->value);
        $customer = User::factory()->create(['email' => 'manual-refund-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        $order = $this->createPaidCodOrder($customer, 1000);
        $token = $manager->createToken('manual-refund-test')->plainTextToken;

        $this->withToken($token)
            ->postJson("/api/v1/internal/orders/{$order->id}/refund", [
                'amount' => 600,
                'reason' => 'Hoàn một phần bằng chuyển khoản tay.',
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'succeeded')
            ->assertJsonPath('data.amount', 600);

        $this->assertDatabaseHas('payments', [
            'order_id' => $order->id,
            'status' => 'partially_refunded',
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'payment_status' => 'paid',
        ]);
        $paymentId = DB::table('payments')->where('order_id', $order->id)->value('id');

        $this->withToken($token)
            ->postJson("/api/v1/internal/payments/{$paymentId}/refund", [
                'amount' => 401,
                'reason' => 'Số tiền vượt phần còn lại.',
            ])
            ->assertStatus(409);

        $this->withToken($token)
            ->postJson("/api/v1/internal/payments/{$paymentId}/refund", [
                'amount' => 400,
                'reason' => 'Hoàn phần còn lại bằng chuyển khoản tay.',
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'succeeded')
            ->assertJsonPath('data.amount', 400);

        $this->assertDatabaseHas('payments', [
            'order_id' => $order->id,
            'status' => 'refunded',
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'payment_status' => 'refunded',
        ]);
        $this->assertDatabaseCount('refunds', 2);
    }

    public function test_staff_cannot_approve_or_record_a_refund(): void
    {
        $staff = User::factory()->create(['email' => 'staff-refund-forbidden@example.com']);
        $staff->assignRole(RoleName::Staff->value);
        $customer = User::factory()->create(['email' => 'staff-refund-customer@example.com']);
        $customer->assignRole(RoleName::Customer->value);
        $order = $this->createPaidCodOrder($customer, 1000);
        $paymentId = (int) DB::table('payments')->insertGetId([
            'order_id' => $order->id,
            'method' => 'cod',
            'provider' => null,
            'amount' => 1000,
            'currency' => 'VND',
            'status' => 'succeeded',
            'paid_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $token = $staff->createToken('staff-refund-forbidden')->plainTextToken;

        $this->withToken($token)
            ->postJson("/api/v1/internal/orders/{$order->id}/refund", [
                'amount' => 500,
                'reason' => 'Staff must not refund.',
            ])
            ->assertForbidden();

        $this->withToken($token)
            ->postJson("/api/v1/internal/payments/{$paymentId}/refund", [
                'amount' => 500,
                'reason' => 'Staff must not refund.',
            ])
            ->assertForbidden();

        $this->assertDatabaseCount('refunds', 0);
        $this->assertDatabaseHas('payments', [
            'id' => $paymentId,
            'status' => 'succeeded',
        ]);
    }

    private function createPaidCodOrder(User $customer, int $amount): Order
    {
        return Order::query()->create([
            'order_code' => 'MANUAL-REFUND-'.strtoupper(bin2hex(random_bytes(5))),
            'channel' => 'online',
            'user_id' => $customer->id,
            'status' => 'cancelled',
            'payment_status' => 'paid',
            'payment_method' => 'cod',
            'receiver_name' => 'Manual Refund Customer',
            'receiver_phone' => '0901234567',
            'shipping_address' => '1 Test Street',
            'subtotal' => $amount,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => $amount,
        ]);
    }

    /** @return array{Order, int} */
    private function createPaidStripeOrder(User $customer, int $amount): array
    {
        $order = Order::query()->create([
            'order_code' => 'STRIPE-REFUND-'.strtoupper(bin2hex(random_bytes(5))),
            'channel' => 'online',
            'user_id' => $customer->id,
            'status' => 'cancelled',
            'payment_status' => 'paid',
            'payment_method' => 'stripe',
            'receiver_name' => 'Stripe Refund Customer',
            'receiver_phone' => '0901234567',
            'shipping_address' => '1 Test Street',
            'subtotal' => $amount,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => $amount,
        ]);
        $paymentId = (int) DB::table('payments')->insertGetId([
            'order_id' => $order->id,
            'method' => 'stripe',
            'provider' => 'stripe',
            'provider_ref' => 'pi_stripe_test',
            'amount' => $amount,
            'currency' => 'VND',
            'status' => 'succeeded',
            'paid_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return [$order, $paymentId];
    }

    private function createStripeRefund(Order $order, int $paymentId, int $amount, string $providerRef): int
    {
        return (int) DB::table('refunds')->insertGetId([
            'payment_id' => $paymentId,
            'order_id' => $order->id,
            'amount' => $amount,
            'reason' => 'Refund test.',
            'status' => 'processing',
            'provider_ref' => $providerRef,
            'requested_by' => $order->user_id,
            'created_at' => now(),
        ]);
    }

    /** @param array<string, mixed> $object */
    private function stripeEventPayload(string $eventId, string $type, array $object): string
    {
        return json_encode([
            'id' => $eventId,
            'object' => 'event',
            'api_version' => '2024-06-20',
            'created' => time(),
            'data' => ['object' => $object],
            'livemode' => false,
            'pending_webhooks' => 1,
            'request' => null,
            'type' => $type,
        ], JSON_THROW_ON_ERROR);
    }

    private function postStripeEvent(string $payload)
    {
        $secret = 'whsec_refund_test_secret';
        config(['services.stripe.webhook_secret' => $secret]);
        $timestamp = time();
        $signature = hash_hmac('sha256', $timestamp.'.'.$payload, $secret);

        return $this->call(
            'POST',
            '/api/v1/webhooks/stripe',
            server: ['HTTP_STRIPE_SIGNATURE' => "t={$timestamp},v1={$signature}"],
            content: $payload,
        );
    }
}
