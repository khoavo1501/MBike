<?php

namespace Tests\Feature\Modules;

use App\Modules\Promo\Models\Coupon;

class CheckoutQuoteFeatureTest extends CartModuleTestCase
{
    public function test_quote_uses_current_variant_prices_and_returns_line_totals(): void
    {
        $token = $this->customerToken('quote-customer@example.com');
        $product = $this->createProduct();
        $saleVariant = $this->createVariant($product, 'QUOTE-SALE-001', price: 1200, salePrice: 900);
        $regularVariant = $this->createVariant($product, 'QUOTE-REGULAR-001', price: 500);

        $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $saleVariant->id, 'quantity' => 2])
            ->assertCreated();
        $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $regularVariant->id, 'quantity' => 3])
            ->assertCreated();
        $regularVariant->update(['price' => 700]);

        $this->withToken($token)
            ->postJson('/api/v1/checkout/quote', [])
            ->assertOk()
            ->assertJsonCount(2, 'data.items')
            ->assertJsonFragment([
                'variant_id' => $saleVariant->id,
                'unit_price' => 900,
                'line_total' => 1800,
            ])
            ->assertJsonFragment([
                'variant_id' => $regularVariant->id,
                'unit_price' => 700,
                'line_total' => 2100,
            ])
            ->assertJsonPath('data.subtotal', 3900)
            ->assertJsonPath('data.shipping_fee', 0)
            ->assertJsonPath('data.discount_total', 0)
            ->assertJsonPath('data.grand_total', 3900)
            ->assertJsonPath('data.coupon', null);
    }

    public function test_quote_applies_coupon_discount_and_caps_grand_total_at_zero(): void
    {
        $token = $this->customerToken('quote-coupon@example.com');
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'QUOTE-COUPON-001', price: 1000);
        $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $variant->id, 'quantity' => 2])
            ->assertCreated();

        Coupon::query()->create([
            'code' => 'QUOTE100',
            'type' => 'fixed',
            'value' => 5000,
            'min_order_value' => 0,
            'per_user_limit' => 1,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);

        $this->withToken($token)
            ->postJson('/api/v1/checkout/quote', ['coupon_code' => 'quote100'])
            ->assertOk()
            ->assertJsonPath('data.subtotal', 2000)
            ->assertJsonPath('data.discount_total', 2000)
            ->assertJsonPath('data.grand_total', 0)
            ->assertJsonPath('data.coupon.valid', true)
            ->assertJsonPath('data.coupon.code', 'QUOTE100');
    }

    public function test_quote_restores_coupon_applied_to_cart_without_coupon_code_parameter(): void
    {
        $token = $this->customerToken('quote-restored-coupon@example.com');
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'QUOTE-RESTORE-001', price: 1000);
        $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $variant->id, 'quantity' => 2])
            ->assertCreated();

        $coupon = Coupon::query()->create([
            'code' => 'RESTORE500',
            'type' => 'fixed',
            'value' => 500,
            'min_order_value' => 0,
            'per_user_limit' => 1,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);

        $this->withToken($token)
            ->postJson('/api/v1/cart/coupon', ['code' => 'RESTORE500'])
            ->assertOk();

        $this->withToken($token)
            ->postJson('/api/v1/checkout/quote', [])
            ->assertOk()
            ->assertJsonPath('data.subtotal', 2000)
            ->assertJsonPath('data.discount_total', 500)
            ->assertJsonPath('data.grand_total', 1500)
            ->assertJsonPath('data.coupon.valid', true)
            ->assertJsonPath('data.coupon.code', $coupon->code)
            ->assertJsonPath('data.coupon.discount_total', 500);
    }

    public function test_empty_cart_returns_zero_quote_and_invalid_coupon_code_is_rejected(): void
    {
        $token = $this->customerToken('quote-empty@example.com');

        $this->withToken($token)
            ->postJson('/api/v1/checkout/quote', [])
            ->assertOk()
            ->assertJsonCount(0, 'data.items')
            ->assertJsonPath('data.subtotal', 0)
            ->assertJsonPath('data.grand_total', 0);

        $this->withToken($token)
            ->postJson('/api/v1/checkout/quote', ['coupon_code' => str_repeat('X', 101)])
            ->assertUnprocessable();
    }

    public function test_quote_route_requires_customer_authentication(): void
    {
        $this->postJson('/api/v1/checkout/quote', [])->assertUnauthorized();

        $staffToken = $this->staffToken('quote-staff@example.com');
        $this->withToken($staffToken)->postJson('/api/v1/checkout/quote', [])->assertForbidden();
    }
}
