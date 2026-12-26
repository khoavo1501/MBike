<?php

namespace Tests\Feature\Modules;

use App\Modules\Cart\Models\CartItem;

class CartFeatureTest extends CartModuleTestCase
{
    public function test_customer_can_add_update_and_view_cart_items(): void
    {
        $token = $this->customerToken('cart-customer@example.com');
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'CART-M-001');

        $first = $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $variant->id, 'quantity' => 2])
            ->assertCreated()
            ->assertJsonPath('data.quantity', 2);

        $itemId = $first->json('data.id');

        $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $variant->id, 'quantity' => 3])
            ->assertOk()
            ->assertJsonPath('data.quantity', 5);

        $this->withToken($token)
            ->putJson("/api/v1/cart/items/{$itemId}", ['quantity' => 4])
            ->assertOk()
            ->assertJsonPath('data.quantity', 4);

        $this->withToken($token)
            ->getJson('/api/v1/cart')
            ->assertOk()
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.variant_id', $variant->id)
            ->assertJsonPath('data.items.0.quantity', 4);
    }

    public function test_cart_rejects_invalid_quantities_and_unavailable_variants(): void
    {
        $token = $this->customerToken('cart-validation@example.com');
        $activeProduct = $this->createProduct();
        $inactiveVariant = $this->createVariant($activeProduct, 'CART-INACTIVE-001', active: false);
        $hiddenProduct = $this->createProduct('hidden');
        $hiddenVariant = $this->createVariant($hiddenProduct, 'CART-HIDDEN-001');

        $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $inactiveVariant->id, 'quantity' => 1])
            ->assertNotFound();

        $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $hiddenVariant->id, 'quantity' => 1])
            ->assertNotFound();

        $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $inactiveVariant->id, 'quantity' => 0])
            ->assertUnprocessable();
    }

    public function test_merge_adds_duplicate_variant_quantities_and_skips_inactive_variants(): void
    {
        $token = $this->customerToken('cart-merge@example.com');
        $product = $this->createProduct();
        $activeVariant = $this->createVariant($product, 'CART-MERGE-ACTIVE');
        $inactiveVariant = $this->createVariant($product, 'CART-MERGE-INACTIVE', active: false);

        $this->withToken($token)
            ->postJson('/api/v1/cart/items', ['variant_id' => $activeVariant->id, 'quantity' => 2])
            ->assertCreated();

        $this->withToken($token)
            ->postJson('/api/v1/cart/merge', [
                'items' => [
                    ['variant_id' => $activeVariant->id, 'quantity' => 3],
                    ['variant_id' => $inactiveVariant->id, 'quantity' => 4],
                ],
            ])
            ->assertOk()
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.variant_id', $activeVariant->id)
            ->assertJsonPath('data.items.0.quantity', 5);

        $this->assertSame(1, CartItem::query()->count());
    }

    public function test_customer_cannot_update_another_customers_cart_item(): void
    {
        $ownerToken = $this->customerToken('cart-owner@example.com');
        $otherToken = $this->customerToken('cart-other@example.com');
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'CART-OWNER-001');

        $itemId = $this->withToken($ownerToken)
            ->postJson('/api/v1/cart/items', ['variant_id' => $variant->id, 'quantity' => 1])
            ->assertCreated()
            ->json('data.id');

        $this->app['auth']->forgetGuards();
        $this->withToken($otherToken)
            ->putJson("/api/v1/cart/items/{$itemId}", ['quantity' => 7])
            ->assertNotFound();

        $this->assertDatabaseHas('cart_items', ['id' => $itemId, 'quantity' => 1]);
    }

    public function test_cart_routes_require_customer_authentication(): void
    {
        $this->getJson('/api/v1/cart')->assertUnauthorized();

        $staffToken = $this->staffToken('cart-staff@example.com');
        $this->app['auth']->forgetGuards();
        $this->withToken($staffToken)->getJson('/api/v1/cart')->assertForbidden();
    }
}
