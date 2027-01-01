<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\OrderItem;
use App\Modules\Payment\Services\InvoiceService;
use App\Modules\Payment\Services\PaymentService;
use App\Modules\Payment\Services\PosStripeService;
use App\Modules\Payment\Services\RefundService;
use App\Modules\Promo\Models\Coupon;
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

    public function test_staff_can_create_a_stripe_session_for_a_pos_order(): void
    {
        $staff = User::factory()->create(['email' => 'pos-stripe-staff@example.com']);
        $staff->assignRole(RoleName::Staff->value);
        $orderId = $this->createPosOrder($staff);

        $stripe = Mockery::mock(PosStripeService::class);
        $stripe->shouldReceive('createCheckoutSession')
            ->once()
            ->andReturn('https://checkout.stripe.test/pos-session');
        $this->app->instance(PosStripeService::class, $stripe);

        $this->withToken($staff->createToken('pos-stripe-test')->plainTextToken)
            ->postJson("/api/v1/internal/pos/orders/{$orderId}/stripe-session")
            ->assertCreated()
            ->assertJsonPath('data.checkout_url', 'https://checkout.stripe.test/pos-session');
    }

    public function test_customer_cannot_create_a_stripe_session_for_a_pos_order(): void
    {
        $staff = User::factory()->create(['email' => 'pos-stripe-owner@example.com']);
        $customer = $this->makeCustomer('pos-stripe-customer@example.com');
        $staff->assignRole(RoleName::Staff->value);
        $orderId = $this->createPosOrder($staff);

        $stripe = Mockery::mock(PosStripeService::class);
        $stripe->shouldNotReceive('createCheckoutSession');
        $this->app->instance(PosStripeService::class, $stripe);

        $this->withToken($customer->createToken('pos-stripe-customer')->plainTextToken)
            ->postJson("/api/v1/internal/pos/orders/{$orderId}/stripe-session")
            ->assertForbidden();
    }

    public function test_staff_can_search_stock_and_create_a_pos_order_that_reserves_it(): void
    {
        $staff = User::factory()->create(['email' => 'pos-order-staff@example.com']);
        $staff->assignRole(RoleName::Staff->value);
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'POS-ORDER-'.strtoupper(bin2hex(random_bytes(3))), price: 1500);
        Inventory::query()->create([
            'variant_id' => $variant->id,
            'on_hand' => 5,
            'reserved' => 1,
        ]);
        $token = $staff->createToken('pos-order-test')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/pos/products?q='.urlencode($product->name))
            ->assertOk()
            ->assertJsonPath('data.0.variant_id', $variant->id)
            ->assertJsonPath('data.0.available', 4);

        $this->withToken($token)
            ->postJson('/api/v1/internal/pos/orders', [
                'items' => [['variant_id' => $variant->id, 'quantity' => 2]],
            ])
            ->assertCreated()
            ->assertJsonPath('data.channel', 'pos')
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.payment_status', 'unpaid')
            ->assertJsonPath('data.grand_total', 3000);

        $this->assertDatabaseHas('inventories', [
            'variant_id' => $variant->id,
            'on_hand' => 5,
            'reserved' => 3,
        ]);
        $this->assertDatabaseHas('order_items', [
            'variant_id' => $variant->id,
            'quantity' => 2,
            'line_total' => 3000,
        ]);
    }

    public function test_cash_pos_checkout_completes_order_and_deducts_stock_immediately(): void
    {
        $staff = User::factory()->create(['email' => 'pos-cash-staff@example.com']);
        $staff->assignRole(RoleName::Staff->value);
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'POS-CASH-'.strtoupper(bin2hex(random_bytes(3))), price: 1500);
        Inventory::query()->create(['variant_id' => $variant->id, 'on_hand' => 5, 'reserved' => 0]);

        $response = $this->withToken($staff->createToken('pos-cash-test')->plainTextToken)
            ->postJson('/api/v1/internal/pos/orders', [
                'payment_method' => 'cash',
                'items' => [['variant_id' => $variant->id, 'quantity' => 2]],
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.payment_status', 'paid')
            ->assertJsonPath('data.payment_method', 'cash');

        $orderId = $response->json('data.id');
        $this->assertDatabaseHas('inventories', [
            'variant_id' => $variant->id,
            'on_hand' => 3,
            'reserved' => 0,
        ]);
        $this->assertDatabaseHas('payments', [
            'order_id' => $orderId,
            'method' => 'cash',
            'status' => 'succeeded',
        ]);
        $this->assertDatabaseHas('invoices', ['order_id' => $orderId]);
    }

    public function test_pos_coupon_quote_and_order_use_server_calculated_discount(): void
    {
        $staff = User::factory()->create(['email' => 'pos-coupon-staff@example.com']);
        $staff->assignRole(RoleName::Staff->value);
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'POS-COUPON-'.strtoupper(bin2hex(random_bytes(3))), price: 1500);
        Inventory::query()->create(['variant_id' => $variant->id, 'on_hand' => 5, 'reserved' => 0]);
        $coupon = Coupon::query()->create([
            'code' => 'POS10',
            'type' => 'percent',
            'value' => 10,
            'min_order_value' => 0,
            'per_user_limit' => 2,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);
        $token = $staff->createToken('pos-coupon-test')->plainTextToken;
        $items = [['variant_id' => $variant->id, 'quantity' => 2]];

        $this->withToken($token)
            ->postJson('/api/v1/internal/pos/quote', ['items' => $items, 'coupon_code' => 'POS10'])
            ->assertOk()
            ->assertJsonPath('data.subtotal', 3000)
            ->assertJsonPath('data.discount_total', 300)
            ->assertJsonPath('data.grand_total', 2700);

        $response = $this->withToken($token)
            ->postJson('/api/v1/internal/pos/orders', [
                'items' => $items,
                'coupon_code' => 'POS10',
                'payment_method' => 'stripe',
            ])
            ->assertCreated()
            ->assertJsonPath('data.discount_total', 300)
            ->assertJsonPath('data.grand_total', 2700);

        $this->assertDatabaseHas('coupon_usages', [
            'coupon_id' => $coupon->id,
            'user_id' => $staff->id,
            'order_id' => $response->json('data.id'),
            'discount_amount' => 300,
        ]);
    }

    public function test_paid_pos_webhook_completes_order_deducts_reserved_stock_and_issues_bill(): void
    {
        [$orderId, $variantId] = $this->createPosOrderWithReservedStock();
        $paymentId = $this->createSessionPayment($orderId, 'cs_pos_paid');

        $this->postStripeWebhook('evt_pos_paid', 'checkout.session.completed', 'cs_pos_paid', 'paid', $paymentId)
            ->assertOk();

        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'channel' => 'pos',
            'status' => 'completed',
            'payment_status' => 'paid',
        ]);
        $this->assertDatabaseHas('inventories', [
            'variant_id' => $variantId,
            'on_hand' => 4,
            'reserved' => 0,
        ]);
        $this->assertDatabaseHas('inventory_movements', [
            'order_id' => $orderId,
            'type' => 'deduct',
            'quantity' => 2,
        ]);
        $this->assertDatabaseHas('invoices', ['order_id' => $orderId]);

        $this->postStripeWebhook('evt_pos_paid_again', 'checkout.session.completed', 'cs_pos_paid', 'paid', $paymentId)
            ->assertOk();

        $this->assertDatabaseCount('inventory_movements', 2);
    }

    public function test_expired_pos_checkout_cancels_order_and_releases_reserved_stock(): void
    {
        [$orderId, $variantId] = $this->createPosOrderWithReservedStock();
        $paymentId = $this->createSessionPayment($orderId, 'cs_pos_expired');

        $this->postStripeWebhook('evt_pos_expired', 'checkout.session.expired', 'cs_pos_expired', 'unpaid', $paymentId)
            ->assertOk();

        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'status' => 'cancelled',
            'payment_status' => 'failed',
        ]);
        $this->assertDatabaseHas('inventories', [
            'variant_id' => $variantId,
            'on_hand' => 6,
            'reserved' => 0,
        ]);
        $this->assertDatabaseHas('inventory_movements', [
            'order_id' => $orderId,
            'type' => 'release',
            'quantity' => 2,
        ]);
    }

    public function test_failed_pos_checkout_cancels_order_and_releases_reserved_stock(): void
    {
        [$orderId, $variantId] = $this->createPosOrderWithReservedStock();
        $paymentId = $this->createSessionPayment($orderId, 'cs_pos_failed');

        $this->postStripeWebhook(
            'evt_pos_failed',
            'checkout.session.async_payment_failed',
            'cs_pos_failed',
            'unpaid',
            $paymentId,
        )->assertOk();

        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'status' => 'cancelled',
            'payment_status' => 'failed',
        ]);
        $this->assertDatabaseHas('inventories', [
            'variant_id' => $variantId,
            'on_hand' => 6,
            'reserved' => 0,
        ]);
        $this->assertDatabaseHas('inventory_movements', [
            'order_id' => $orderId,
            'type' => 'release',
            'quantity' => 2,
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

        $payments = new class(app(RefundService::class), app(InvoiceService::class), app(PosStripeService::class)) extends PaymentService
        {
            protected function createCheckoutSession(StripeClient $stripe, array $parameters): object
            {
                throw new \RuntimeException('Stripe unavailable');
            }
        };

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

    private function createPosOrder(User $staff): int
    {
        return (int) DB::table('orders')->insertGetId([
            'order_code' => 'POS-STRIPE-'.strtoupper(bin2hex(random_bytes(5))),
            'channel' => 'pos',
            'created_by' => $staff->id,
            'status' => 'pending',
            'payment_status' => 'unpaid',
            'payment_method' => 'stripe',
            'receiver_name' => 'Walk-in customer',
            'receiver_phone' => '0901234567',
            'shipping_address' => 'In-store purchase',
            'subtotal' => 2500,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => 2500,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /** @return array{int, int} */
    private function createPosOrderWithReservedStock(): array
    {
        $staff = User::factory()->create(['email' => 'pos-stock-'.uniqid().'@example.com']);
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'POS-'.strtoupper(bin2hex(random_bytes(3))), price: 1250);
        $orderId = $this->createPosOrder($staff);

        OrderItem::query()->create([
            'order_id' => $orderId,
            'variant_id' => $variant->id,
            'product_name' => $product->name,
            'variant_label' => 'M / Blue',
            'sku' => $variant->sku,
            'unit_price' => 1250,
            'quantity' => 2,
            'line_total' => 2500,
        ]);

        Inventory::query()->create([
            'variant_id' => $variant->id,
            'on_hand' => 6,
            'reserved' => 0,
        ]);
        app(InventoryService::class)->reserve($variant->id, 2, $orderId, $staff->id, 'POS Stripe checkout');

        return [$orderId, $variant->id];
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
