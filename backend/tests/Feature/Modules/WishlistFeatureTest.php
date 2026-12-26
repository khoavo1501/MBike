<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Cart\Models\Wishlist;

class WishlistFeatureTest extends CartModuleTestCase
{
    public function test_customer_can_list_add_and_remove_wishlist_products(): void
    {
        $token = $this->customerToken('wishlist-customer@example.com');
        $product = $this->createProduct();

        $this->withToken($token)
            ->getJson('/api/v1/wishlist')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->withToken($token)
            ->postJson("/api/v1/wishlist/{$product->id}")
            ->assertCreated();

        // Repeated adds are safe because the database key is (user_id, product_id).
        $this->withToken($token)
            ->postJson("/api/v1/wishlist/{$product->id}")
            ->assertCreated();

        $this->withToken($token)
            ->getJson('/api/v1/wishlist')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.product_id', $product->id)
            ->assertJsonPath('data.0.product.id', $product->id);

        $this->withToken($token)
            ->deleteJson("/api/v1/wishlist/{$product->id}")
            ->assertOk();

        $this->assertSame(0, Wishlist::query()->where('product_id', $product->id)->count());
    }

    public function test_wishlist_is_scoped_to_each_customer_and_requires_customer_role(): void
    {
        $this->getJson('/api/v1/wishlist')->assertUnauthorized();

        $ownerToken = $this->customerToken('wishlist-owner@example.com');
        $otherToken = $this->customerToken('wishlist-other@example.com');
        $product = $this->createProduct();

        $this->withToken($ownerToken)->postJson("/api/v1/wishlist/{$product->id}")->assertCreated();

        $this->app['auth']->forgetGuards();
        $this->withToken($otherToken)
            ->getJson('/api/v1/wishlist')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->withToken($otherToken)->deleteJson("/api/v1/wishlist/{$product->id}")->assertOk();
        $ownerId = User::query()->where('email', 'wishlist-owner@example.com')->value('id');
        $this->assertDatabaseHas('wishlists', ['user_id' => $ownerId, 'product_id' => $product->id]);

        $staffToken = $this->staffToken('wishlist-staff@example.com');
        $this->app['auth']->forgetGuards();
        $this->withToken($staffToken)->getJson('/api/v1/wishlist')->assertForbidden();
    }

    public function test_inactive_products_cannot_be_added_to_wishlist(): void
    {
        $token = $this->customerToken('wishlist-inactive@example.com');
        $inactiveProduct = $this->createProduct('hidden');

        $this->withToken($token)
            ->postJson("/api/v1/wishlist/{$inactiveProduct->id}")
            ->assertNotFound();
    }
}
