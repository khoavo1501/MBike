<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Models\InventoryDocument;
use App\Modules\Inventory\Models\InventoryMovement;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InternalInventoryDocumentEndpointTest extends TestCase
{
    use RefreshDatabase;

    private ProductVariant $variant;

    private Inventory $inventory;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $category = Category::query()->create(['name' => 'Road', 'slug' => 'road']);
        $brand = Brand::query()->create(['name' => 'Trek', 'slug' => 'trek']);
        $product = Product::query()->create([
            'category_id' => $category->id,
            'brand_id' => $brand->id,
            'name' => 'Test road bike',
            'slug' => 'test-road-bike',
            'bike_type' => 'road',
            'base_price' => 1000000,
            'status' => 'active',
        ]);
        $this->variant = ProductVariant::query()->create([
            'product_id' => $product->id,
            'sku' => 'TEST-ROAD-M',
            'frame_size' => 'M',
            'color' => 'Black',
            'price' => 1000000,
        ]);
        $this->inventory = Inventory::query()->create([
            'variant_id' => $this->variant->id,
            'on_hand' => 10,
            'reserved' => 2,
        ]);
    }

    public function test_staff_can_create_receipt_and_issue_documents_with_linked_movements(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');

        $receiptResponse = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/internal/inventory/receipts', [
                'reason' => 'Nhập hàng bổ sung',
                'items' => [['variant_id' => $this->variant->id, 'quantity' => 3]],
            ])
            ->assertCreated()
            ->assertJsonPath('data.type', InventoryDocument::TYPE_RECEIPT)
            ->assertJsonPath('data.status', InventoryDocument::STATUS_COMPLETED)
            ->assertJsonPath('data.items.0.variant_id', $this->variant->id)
            ->assertJsonPath('data.items.0.quantity', 3);

        $receiptId = $receiptResponse->json('data.id');
        $this->assertSame(13, $this->inventory->fresh()->on_hand);

        $issueResponse = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/internal/inventory/issues', [
                'reason' => 'Xuất bán tại cửa hàng',
                'items' => [['variant_id' => $this->variant->id, 'quantity' => 4]],
            ])
            ->assertCreated()
            ->assertJsonPath('data.type', InventoryDocument::TYPE_ISSUE)
            ->assertJsonPath('data.items.0.quantity', 4);

        $issueId = $issueResponse->json('data.id');
        $this->assertSame(9, $this->inventory->fresh()->on_hand);
        $this->assertSame(2, $this->inventory->fresh()->reserved);
        $this->assertDatabaseHas('inventory_movements', [
            'inventory_document_id' => $receiptId,
            'type' => 'receipt',
            'quantity' => 3,
            'on_hand_before' => 10,
            'on_hand_after' => 13,
        ]);
        $this->assertDatabaseHas('inventory_movements', [
            'inventory_document_id' => $issueId,
            'type' => 'issue',
            'quantity' => 4,
            'on_hand_before' => 13,
            'on_hand_after' => 9,
            'reserved_before' => 2,
            'reserved_after' => 2,
        ]);
        $this->assertSame(2, InventoryMovement::query()->count());
    }

    public function test_issue_cannot_consume_reserved_stock_and_rolls_back_the_document(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');
        $secondVariant = ProductVariant::query()->create([
            'product_id' => $this->variant->product_id,
            'sku' => 'TEST-ROAD-L',
            'frame_size' => 'L',
            'color' => 'Black',
            'price' => 1000000,
        ]);
        $secondInventory = Inventory::query()->create([
            'variant_id' => $secondVariant->id,
            'on_hand' => 1,
            'reserved' => 0,
        ]);

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/internal/inventory/issues', [
                'reason' => 'Xuất vượt tồn khả dụng',
                'items' => [
                    ['variant_id' => $this->variant->id, 'quantity' => 1],
                    ['variant_id' => $secondVariant->id, 'quantity' => 2],
                ],
            ])
            ->assertStatus(409);

        $this->assertSame(10, $this->inventory->fresh()->on_hand);
        $this->assertSame(2, $this->inventory->fresh()->reserved);
        $this->assertSame(1, $secondInventory->fresh()->on_hand);
        $this->assertDatabaseCount('inventory_documents', 0);
        $this->assertDatabaseCount('inventory_document_items', 0);
        $this->assertDatabaseCount('inventory_movements', 0);
    }

    public function test_customer_cannot_create_internal_stock_documents(): void
    {
        $customer = $this->createUserWithRole(RoleName::Customer, 'customer001');

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/internal/inventory/receipts', [
                'reason' => 'Không được phép',
                'items' => [['variant_id' => $this->variant->id, 'quantity' => 1]],
            ])
            ->assertForbidden();

        $this->assertDatabaseCount('inventory_documents', 0);
    }

    public function test_staff_can_request_adjustment_and_manager_approval_updates_stock_and_history(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg001');

        $response = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/internal/inventory/adjustments', [
                'reason' => 'Kiểm kê cuối ngày',
                'items' => [['variant_id' => $this->variant->id, 'delta' => -3]],
            ])
            ->assertCreated()
            ->assertJsonPath('data.type', InventoryDocument::TYPE_ADJUSTMENT)
            ->assertJsonPath('data.status', InventoryDocument::STATUS_PENDING_APPROVAL)
            ->assertJsonPath('data.items.0.delta', -3);

        $documentId = $response->json('data.id');
        $this->assertSame(10, $this->inventory->fresh()->on_hand);
        $this->assertDatabaseCount('inventory_movements', 0);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/inventory/adjustments/{$documentId}/approve", [
                'decision' => 'approve',
            ])
            ->assertForbidden();

        $this->actingAs($manager, 'sanctum')
            ->patchJson("/api/v1/internal/inventory/adjustments/{$documentId}/approve", [
                'decision' => 'approve',
                'review_note' => 'Đã đối chiếu kiểm kê',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', InventoryDocument::STATUS_APPROVED)
            ->assertJsonPath('data.reviewed_by', $manager->id)
            ->assertJsonPath('data.review_note', 'Đã đối chiếu kiểm kê');

        $this->assertSame(7, $this->inventory->fresh()->on_hand);
        $this->assertSame(2, $this->inventory->fresh()->reserved);
        $this->assertDatabaseHas('inventory_movements', [
            'inventory_document_id' => $documentId,
            'type' => 'adjustment',
            'quantity' => 3,
            'on_hand_before' => 10,
            'on_hand_after' => 7,
        ]);

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/internal/inventory/documents?type=adjustment&status=approved')
            ->assertOk()
            ->assertJsonPath('data.0.id', $documentId);

        $this->actingAs($staff, 'sanctum')
            ->getJson("/api/v1/internal/inventory/documents/{$documentId}")
            ->assertOk()
            ->assertJsonPath('data.items.0.delta', -3);

        $this->actingAs($staff, 'sanctum')
            ->getJson("/api/v1/internal/inventory/{$this->variant->id}/movements")
            ->assertOk()
            ->assertJsonPath('data.0.inventory_document_id', $documentId)
            ->assertJsonPath('data.0.document.status', InventoryDocument::STATUS_APPROVED);

        $this->actingAs($manager, 'sanctum')
            ->patchJson("/api/v1/internal/inventory/adjustments/{$documentId}/approve", [
                'decision' => 'approve',
            ])
            ->assertStatus(409);
    }

    public function test_rejected_adjustment_does_not_change_stock_and_approval_cannot_drop_below_reservations(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg001');

        $invalid = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/internal/inventory/adjustments', [
                'reason' => 'Kiểm kê thiếu',
                'items' => [['variant_id' => $this->variant->id, 'delta' => -9]],
            ])
            ->assertCreated();
        $invalidDocumentId = $invalid->json('data.id');

        $this->actingAs($manager, 'sanctum')
            ->patchJson("/api/v1/internal/inventory/adjustments/{$invalidDocumentId}/approve", [
                'decision' => 'approve',
            ])
            ->assertStatus(409);

        $this->assertSame(10, $this->inventory->fresh()->on_hand);
        $this->assertDatabaseHas('inventory_documents', [
            'id' => $invalidDocumentId,
            'status' => InventoryDocument::STATUS_PENDING_APPROVAL,
            'reviewed_at' => null,
        ]);
        $this->assertDatabaseCount('inventory_movements', 0);

        $this->actingAs($manager, 'sanctum')
            ->patchJson("/api/v1/internal/inventory/adjustments/{$invalidDocumentId}/approve", [
                'decision' => 'reject',
                'review_note' => 'Không khớp biên bản kiểm kê',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', InventoryDocument::STATUS_REJECTED);

        $this->assertSame(10, $this->inventory->fresh()->on_hand);
        $this->assertDatabaseCount('inventory_movements', 0);
    }

    private function createUserWithRole(RoleName $role, string $username): User
    {
        $user = User::factory()->create(['username' => $username]);
        $user->assignRole($role->value);

        return $user;
    }
}
