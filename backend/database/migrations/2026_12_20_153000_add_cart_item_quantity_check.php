<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE cart_items ADD CONSTRAINT cart_items_quantity_check CHECK (quantity > 0)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE cart_items DROP CONSTRAINT cart_items_quantity_check');
    }
};
