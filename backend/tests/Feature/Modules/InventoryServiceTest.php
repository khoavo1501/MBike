<?php

namespace Tests\Feature\Modules;

use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Adapters\InventoryServiceAdapter;
use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Inventory\Exceptions\InventoryConflictException;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\Order;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class InventoryServiceTest extends TestCase
{
    use RefreshDatabase;

    private InventoryService $service;

    private Inventory $inventory;

    private int $orderId;

    protected function setUp(): void
    {
        parent::setUp();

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
        $variant = ProductVariant::query()->create([
            'product_id' => $product->id,
            'sku' => 'TEST-ROAD-M',
            'frame_size' => 'M',
            'color' => 'Black',
            'price' => 1000000,
        ]);

        $this->inventory = Inventory::query()->create([
            'variant_id' => $variant->id,
            'on_hand' => 8,
            'reserved' => 0,
        ]);
        $this->service = app(InventoryService::class);
        $this->orderId = DB::table('orders')->insertGetId([
            'order_code' => 'TEST-ORDER-1',
            'channel' => 'online',
            'status' => 'pending',
            'payment_status' => 'unpaid',
            'subtotal' => 1000000,
            'grand_total' => 1000000,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function test_reserve_deduct_release_and_restore_update_balances_and_movements(): void
    {
        $this->service->reserve($this->inventory->variant_id, 4, $this->orderId);
        $this->service->deduct($this->inventory->variant_id, 3, $this->orderId);
        $this->service->release($this->inventory->variant_id, 1, $this->orderId);
        $inventory = $this->service->restore($this->inventory->variant_id, 2, $this->orderId);

        $this->assertSame(7, $inventory->on_hand);
        $this->assertSame(0, $inventory->reserved);
        $this->assertSame(7, $inventory->available);
        $this->assertSame(['reserve', 'deduct', 'release', 'restore'], $inventory->movements()->pluck('type')->all());
    }

    public function test_reservation_conflict_rolls_back_without_a_movement(): void
    {
        try {
            $this->service->reserve($this->inventory->variant_id, 9, $this->orderId);
            $this->fail('Expected an inventory conflict.');
        } catch (InventoryConflictException) {
            $this->assertDatabaseHas('inventories', [
                'id' => $this->inventory->id,
                'on_hand' => 8,
                'reserved' => 0,
            ]);
            $this->assertDatabaseCount('inventory_movements', 0);
        }
    }

    public function test_direct_deduction_and_adjustment_cannot_consume_reserved_stock(): void
    {
        $this->service->reserve($this->inventory->variant_id, 3, $this->orderId);

        try {
            $this->service->adjust($this->inventory->variant_id, -6);
            $this->fail('Expected an inventory conflict.');
        } catch (InventoryConflictException) {
            $inventory = $this->inventory->refresh();
            $this->assertSame(8, $inventory->on_hand);
            $this->assertSame(3, $inventory->reserved);
        }

        $inventory = $this->service->deduct($this->inventory->variant_id, 5);
        $this->assertSame(3, $inventory->on_hand);
        $this->assertSame(3, $inventory->reserved);
    }

    public function test_order_inventory_contract_is_bound_to_adapter_and_releases_order_reservations(): void
    {
        $contract = app(InventoryServiceInterface::class);
        $this->assertInstanceOf(InventoryServiceAdapter::class, $contract);

        $order = Order::query()->findOrFail($this->orderId);
        $order->items()->create([
            'variant_id' => $this->inventory->variant_id,
            'product_name' => 'Test road bike',
            'variant_label' => 'M / Black',
            'sku' => $this->inventory->variant->sku,
            'unit_price' => 1000000,
            'quantity' => 2,
            'line_total' => 2000000,
        ]);

        $contract->reserveForOrder($order->id, [[
            'variant_id' => $this->inventory->variant_id,
            'quantity' => 2,
        ]]);
        $this->assertSame(2, $this->inventory->fresh()->reserved);

        $contract->releaseForOrder($order->id);
        $this->assertSame(0, $this->inventory->fresh()->reserved);
        $this->assertSame(['reserve', 'release'], $this->inventory->movements()->pluck('type')->all());
    }
}
