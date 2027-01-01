<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Order\Services\PosOrderService;
use App\Modules\Payment\Services\InvoiceService;
use App\Modules\Payment\Services\PaymentService;
use App\Modules\Payment\Services\RefundService;
use Illuminate\Support\Facades\DB;
use Mockery;
use Stripe\StripeClient;

class StripePaymentTest extends CartModuleTestCase
{
    private const WEBHOOK_SECRET = 'whsec_feature_test_secret';

    public function test_customer_can_start_payment_for_own_order_but_not_another_customers_order(): void
    {
        $customer = $this->makeCustomer('stripe-owner@example.com');
        $otherCustomer = $this->makeCustomer('stripe-other@example.com');
        $ownOrderId = $this->createOrder($customer);
        $otherOrderId = $this->createOrder($otherCustomer);

        $payments = Mockery::mock(PaymentService::class);
        $payments->shouldReceive('checkoutUrl')
            ->once()
            ->andReturn('https://checkout.stripe.test/session');
        $this->app->instance(PaymentService::class, $payments);

        $this->withToken($customer->createToken('stripe-test')->plainTextToken)
            ->postJson('/api/v1/payments/stripe/intent', ['order_id' => $ownOrderId])
            ->assertOk()
            ->assertJsonPath('url', 'https://checkout.stripe.test/session');

        $this->withToken($customer->createToken('stripe-test')->plainTextToken)
            ->postJson('/api/v1/payments/stripe/intent', ['order_id' => $otherOrderId])
            ->assertNotFound();
    }

    public function test_successful_webhook_marks_order_paid(): void
    {
        $customer = $this->makeCustomer('stripe-paid@example.com');
        $orderId = $this->createOrder($customer);
        $this->createPayment($orderId, 'cs_paid');

        $this->postStripeWebhook('evt_paid', 'checkout.session.completed', 'cs_paid', 'paid')
            ->assertOk()
            ->assertJsonPath('received', true);

        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'payment_status' => 'paid',
        ]);
        $this->assertDatabaseHas('payments', [
            'order_id' => $orderId,
            'provider_ref' => 'cs_paid',
            'status' => 'succeeded',
        ]);
    }

    public function test_completed_webhook_finds_pending_payment_by_metadata_before_session_id_is_saved(): void
    {
        $customer = $this->makeCustomer('stripe-race@example.com');
        $orderId = $this->createOrder($customer);
        $paymentId = DB::table('payments')->insertGetId([
            'order_id' => $orderId,
            'method' => 'stripe',
            'provider' => 'stripe',
            'provider_session_id' => null,
            'amount' => 2500,
            'currency' => 'VND',
            'status' => 'pending',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->sendSignedWebhook($this->stripeEventPayload(
            'evt_race',
            'checkout.session.completed',
            'cs_race',
            'paid',
            $paymentId,
        ))->assertOk();

        $this->assertDatabaseHas('payments', [
            'id' => $paymentId,
            'provider_session_id' => null,
            'status' => 'succeeded',
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'payment_status' => 'paid',
        ]);
    }

    public function test_async_payment_succeeded_marks_payment_and_order_paid(): void
    {
        $customer = $this->makeCustomer('stripe-async-paid@example.com');
        $orderId = $this->createOrder($customer);
        $paymentId = $this->createSessionPayment($orderId, 'cs_async_paid');

        $this->postStripeWebhook(
            'evt_async_paid',
            'checkout.session.async_payment_succeeded',
            'cs_async_paid',
            'unpaid',
            $paymentId,
        )->assertOk();

        $this->assertDatabaseHas('payments', ['id' => $paymentId, 'status' => 'succeeded']);
        $this->assertDatabaseHas('orders', ['id' => $orderId, 'payment_status' => 'paid']);
    }

    public function test_completed_unpaid_event_is_recorded_and_waits_for_async_result(): void
    {
        $customer = $this->makeCustomer('stripe-async-pending@example.com');
        $orderId = $this->createOrder($customer);
        $paymentId = $this->createSessionPayment($orderId, 'cs_async_pending');

        $this->postStripeWebhook(
            'evt_async_completed_unpaid',
            'checkout.session.completed',
            'cs_async_pending',
            'unpaid',
            $paymentId,
        )->assertOk();

        $this->assertDatabaseCount('stripe_webhook_events', 1);
        $this->assertDatabaseHas('payments', ['id' => $paymentId, 'status' => 'pending']);
        $this->assertDatabaseHas('orders', ['id' => $orderId, 'payment_status' => 'unpaid']);
    }

    public function test_expired_checkout_marks_payment_failed_and_order_failed(): void
    {
        $customer = $this->makeCustomer('stripe-expired@example.com');
        $orderId = $this->createOrder($customer);
        $paymentId = $this->createSessionPayment($orderId, 'cs_expired');

        $this->postStripeWebhook(
            'evt_expired',
            'checkout.session.expired',
            'cs_expired',
            'unpaid',
            $paymentId,
        )->assertOk();

        $this->assertDatabaseHas('payments', ['id' => $paymentId, 'status' => 'failed']);
        $this->assertDatabaseHas('orders', ['id' => $orderId, 'payment_status' => 'failed']);
    }

    public function test_webhook_for_unknown_payment_is_rejected_without_recording_event(): void
    {
        $customer = $this->makeCustomer('stripe-unknown-payment@example.com');
        $this->createOrder($customer);

        $this->sendSignedWebhook($this->stripeEventPayload(
            'evt_unknown_payment',
            'checkout.session.completed',
            'cs_not_stored',
            'paid',
            99999999,
        ))->assertNotFound();

        $this->assertDatabaseCount('stripe_webhook_events', 0);
    }

    public function test_failed_stripe_session_creation_marks_pending_payment_failed(): void
    {
        $customer = $this->makeCustomer('stripe-session-error@example.com');
        $orderId = $this->createOrder($customer);
        $order = DB::table('orders')->where('id', $orderId)->first();
        config(['services.stripe.secret' => 'sk_test_feature_secret']);

        $refunds = app(RefundService::class);
        $invoices = app(InvoiceService::class);
        $posOrders = app(PosOrderService::class);
        $payments = new FailingCheckoutPaymentService($refunds, $invoices, $posOrders);

        try {
            $payments->checkoutUrl($order);
            $this->fail('Expected Stripe session creation to throw.');
        } catch (\RuntimeException $exception) {
            $this->assertSame('Stripe unavailable', $exception->getMessage());
        }

        $this->assertDatabaseHas('payments', [
            'order_id' => $orderId,
            'provider' => 'stripe',
            'status' => 'failed',
            'provider_session_id' => null,
        ]);
    }

    public function test_failed_webhook_does_not_mark_order_paid(): void
    {
        $customer = $this->makeCustomer('stripe-failed@example.com');
        $orderId = $this->createOrder($customer);
        $this->createPayment($orderId, 'cs_failed');

        $this->postStripeWebhook('evt_failed', 'checkout.session.async_payment_failed', 'cs_failed', 'unpaid')
            ->assertOk()
            ->assertJsonPath('received', true);

        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'payment_status' => 'failed',
        ]);
        $this->assertDatabaseMissing('orders', [
            'id' => $orderId,
            'payment_status' => 'paid',
        ]);
    }

    public function test_duplicate_webhook_event_is_processed_only_once(): void
    {
        $customer = $this->makeCustomer('stripe-duplicate@example.com');
        $orderId = $this->createOrder($customer);
        $this->createPayment($orderId, 'cs_duplicate');

        $payload = $this->stripeEventPayload(
            'evt_duplicate',
            'checkout.session.completed',
            'cs_duplicate',
            'paid',
        );

        $this->sendSignedWebhook($payload)->assertOk();
        $this->sendSignedWebhook($payload)->assertOk();

        $this->assertDatabaseCount('stripe_webhook_events', 1);
        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'payment_status' => 'paid',
        ]);
        $this->assertDatabaseHas('payments', [
            'order_id' => $orderId,
            'status' => 'succeeded',
        ]);
    }

    public function test_duplicate_async_payment_succeeded_event_is_idempotent(): void
    {
        $customer = $this->makeCustomer('stripe-async-duplicate@example.com');
        $orderId = $this->createOrder($customer);
        $paymentId = $this->createSessionPayment($orderId, 'cs_async_duplicate');
        $payload = $this->stripeEventPayload(
            'evt_async_duplicate',
            'checkout.session.async_payment_succeeded',
            'cs_async_duplicate',
            'unpaid',
            $paymentId,
        );

        $this->sendSignedWebhook($payload)->assertOk();
        $this->sendSignedWebhook($payload)->assertOk();

        $this->assertDatabaseCount('stripe_webhook_events', 1);
        $this->assertDatabaseHas('payments', ['id' => $paymentId, 'status' => 'succeeded']);
        $this->assertDatabaseHas('orders', ['id' => $orderId, 'payment_status' => 'paid']);
    }

    public function test_webhook_with_invalid_signature_is_rejected(): void
    {
        config(['services.stripe.webhook_secret' => self::WEBHOOK_SECRET]);

        $this->call(
            'POST',
            '/api/v1/webhooks/stripe',
            server: ['HTTP_STRIPE_SIGNATURE' => 't='.time().',v1=invalid'],
            content: $this->stripeEventPayload(
                'evt_bad_signature',
                'checkout.session.completed',
                'cs_unknown',
                'paid',
            ),
        )
            ->assertBadRequest();

        $this->assertDatabaseCount('stripe_webhook_events', 0);
    }

    public function test_only_paid_order_owner_can_download_invoice_pdf(): void
    {
        $customer = $this->makeCustomer('invoice-owner@example.com');
        $otherCustomer = $this->makeCustomer('invoice-other@example.com');
        $paidOrderId = $this->createOrder($customer, paymentStatus: 'paid');
        $otherOrderId = $this->createOrder($otherCustomer, paymentStatus: 'paid');
        $token = $customer->createToken('invoice-test')->plainTextToken;

        $this->withToken($token)
            ->get('/api/v1/orders/'.$paidOrderId.'/invoice')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertSee('%PDF-', false);

        $this->withToken($token)
            ->getJson('/api/v1/orders/'.$otherOrderId.'/invoice')
            ->assertNotFound();
    }

    private function makeCustomer(string $email): User
    {
        $customer = User::factory()->create(['email' => $email]);
        $customer->assignRole(RoleName::Customer->value);

        return $customer;
    }

    private function createOrder(User $customer, string $paymentStatus = 'unpaid'): int
    {
        return (int) DB::table('orders')->insertGetId([
            'order_code' => 'STRIPE-'.strtoupper(bin2hex(random_bytes(5))),
            'channel' => 'online',
            'user_id' => $customer->id,
            'status' => 'pending',
            'payment_status' => $paymentStatus,
            'payment_method' => 'stripe',
            'receiver_name' => 'Stripe Test Customer',
            'receiver_phone' => '0901234567',
            'shipping_address' => '1 Test Street',
            'subtotal' => 2500,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => 2500,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function createPayment(int $orderId, string $sessionId): void
    {
        DB::table('payments')->insert([
            'order_id' => $orderId,
            'method' => 'stripe',
            'provider' => 'stripe',
            'provider_ref' => $sessionId,
            'amount' => 2500,
            'currency' => 'VND',
            'status' => 'pending',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function createSessionPayment(int $orderId, string $sessionId): int
    {
        return (int) DB::table('payments')->insertGetId([
            'order_id' => $orderId,
            'method' => 'stripe',
            'provider' => 'stripe',
            'provider_session_id' => $sessionId,
            'amount' => 2500,
            'currency' => 'VND',
            'status' => 'pending',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function postStripeWebhook(
        string $eventId,
        string $type,
        string $sessionId,
        string $paymentStatus,
        ?int $paymentId = null,
    ) {
        return $this->sendSignedWebhook(
            $this->stripeEventPayload($eventId, $type, $sessionId, $paymentStatus, $paymentId),
        );
    }

    private function sendSignedWebhook(string $payload)
    {
        config(['services.stripe.webhook_secret' => self::WEBHOOK_SECRET]);

        $timestamp = time();
        $signature = hash_hmac('sha256', $timestamp.'.'.$payload, self::WEBHOOK_SECRET);

        return $this->call(
            'POST',
            '/api/v1/webhooks/stripe',
            server: ['HTTP_STRIPE_SIGNATURE' => "t={$timestamp},v1={$signature}"],
            content: $payload,
        );
    }

    private function stripeEventPayload(
        string $eventId,
        string $type,
        string $sessionId,
        string $paymentStatus,
        ?int $paymentId = null,
    ): string {
        $metadata = $paymentId === null ? (object) [] : (object) ['payment_id' => (string) $paymentId];

        return json_encode([
            'id' => $eventId,
            'object' => 'event',
            'api_version' => '2024-06-20',
            'created' => time(),
            'data' => [
                'object' => [
                    'id' => $sessionId,
                    'object' => 'checkout.session',
                    'payment_status' => $paymentStatus,
                    'metadata' => $metadata,
                ],
            ],
            'livemode' => false,
            'pending_webhooks' => 1,
            'request' => null,
            'type' => $type,
        ], JSON_THROW_ON_ERROR);
    }
}

class FailingCheckoutPaymentService extends PaymentService
{
    protected function createCheckoutSession(StripeClient $stripe, array $parameters): object
    {
        throw new \RuntimeException('Stripe unavailable');
    }
}
