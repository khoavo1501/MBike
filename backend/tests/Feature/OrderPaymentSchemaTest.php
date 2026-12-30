<?php

namespace Tests\Feature;

use App\Support\Enums\OrderChannel;
use App\Support\Enums\OrderStatus;
use App\Support\Enums\PaymentStatus;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class OrderPaymentSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_cart_tables_have_expected_columns_and_foreign_keys(): void
    {
        $this->assertTrue(Schema::hasTable('carts'));
        $this->assertTrue(Schema::hasTable('cart_items'));
        $this->assertTrue(Schema::hasTable('wishlists'));
        $this->assertTrue(Schema::hasColumns('carts', ['id', 'user_id', 'coupon_id', 'created_at', 'updated_at']));
        $this->assertTrue(Schema::hasColumns('cart_items', ['id', 'cart_id', 'variant_id', 'quantity', 'created_at', 'updated_at']));
        $this->assertTrue(Schema::hasColumns('wishlists', ['user_id', 'product_id', 'created_at']));

        $this->assertForeignKey('carts', 'user_id', 'users', 'cascade');
        $this->assertForeignKey('carts', 'coupon_id', 'coupons', 'set null');
        $this->assertForeignKey('cart_items', 'cart_id', 'carts', 'cascade');
        $this->assertForeignKey('cart_items', 'variant_id', 'product_variants', 'cascade');
        $this->assertForeignKey('wishlists', 'user_id', 'users', 'cascade');
        $this->assertForeignKey('wishlists', 'product_id', 'products', 'cascade');
        $this->assertTrue(Schema::hasIndex('cart_items', ['cart_id', 'variant_id'], 'unique'));
    }

    public function test_order_tables_have_expected_columns_and_foreign_keys(): void
    {
        foreach (['orders', 'order_items', 'order_status_histories', 'order_requests'] as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }

        $this->assertTrue(Schema::hasColumns('orders', [
            'id', 'order_code', 'channel', 'user_id', 'created_by', 'status', 'payment_status',
            'payment_method', 'subtotal', 'shipping_fee', 'discount_total', 'grand_total',
        ]));
        $this->assertTrue(Schema::hasColumns('order_items', [
            'id', 'order_id', 'variant_id', 'product_name', 'variant_label', 'sku',
            'unit_price', 'quantity', 'line_total',
        ]));

        $this->assertTrue(Schema::hasIndex('orders', ['order_code'], 'unique'));
        $this->assertForeignKey('orders', 'coupon_id', 'coupons', 'set null');
        $this->assertForeignKey('order_items', 'order_id', 'orders', 'restrict');
        $this->assertForeignKey('order_items', 'variant_id', 'product_variants', 'restrict');
        $this->assertForeignKey('order_status_histories', 'order_id', 'orders', 'restrict');
        $this->assertForeignKey('order_requests', 'order_id', 'orders', 'restrict');
    }

    public function test_payment_tables_have_expected_columns_constraints_and_foreign_keys(): void
    {
        foreach (['payments', 'refunds', 'invoices', 'stripe_webhook_events'] as $table) {
            $this->assertTrue(Schema::hasTable($table));
        }

        $this->assertTrue(Schema::hasColumns('payments', [
            'id', 'order_id', 'method', 'provider', 'provider_ref', 'provider_session_id', 'amount', 'currency',
            'status', 'paid_at', 'raw_payload', 'created_at', 'updated_at',
        ]));
        $this->assertTrue(Schema::hasColumns('refunds', [
            'id', 'payment_id', 'order_id', 'amount', 'status', 'provider_ref',
            'error_message', 'first_attempt_at', 'stripe_metadata_enabled', 'processed_at',
        ]));
        $this->assertTrue(Schema::hasColumns('invoices', [
            'id', 'invoice_no', 'order_id', 'issued_by', 'total', 'pdf_path', 'issued_at',
        ]));

        $this->assertTrue(Schema::hasIndex('invoices', ['invoice_no'], 'unique'));
        $this->assertTrue(Schema::hasIndex('invoices', ['order_id'], 'unique'));
        $this->assertTrue(Schema::hasIndex('stripe_webhook_events', ['event_id'], 'unique'));
        $this->assertForeignKey('payments', 'order_id', 'orders', 'restrict');
        $this->assertForeignKey('refunds', 'payment_id', 'payments', 'restrict');
        $this->assertForeignKey('refunds', 'order_id', 'orders', 'restrict');
        $this->assertForeignKey('invoices', 'order_id', 'orders', 'restrict');
    }

    public function test_order_enum_values_match_the_erd_contract(): void
    {
        $this->assertSame(
            ['pending', 'confirmed', 'packing', 'shipping', 'delivered', 'completed', 'rejected', 'cancelled', 'returned'],
            array_column(OrderStatus::cases(), 'value'),
        );
        $this->assertSame(['unpaid', 'paid', 'failed', 'refunded'], array_column(PaymentStatus::cases(), 'value'));
        $this->assertSame(['online', 'pos'], array_column(OrderChannel::cases(), 'value'));
    }

    private function assertForeignKey(string $table, string $column, string $targetTable, string $onDelete): void
    {
        $foreignKey = collect(Schema::getForeignKeys($table))
            ->first(fn (array $key): bool => $key['columns'] === [$column]);

        $this->assertNotNull($foreignKey, "Missing foreign key {$table}.{$column}.");
        $this->assertSame($targetTable, $foreignKey['foreign_table']);
        $this->assertSame($onDelete, strtolower($foreignKey['on_delete']));
    }
}
