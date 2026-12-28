<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained()->restrictOnDelete();
            $table->foreignId('brand_id')->constrained()->restrictOnDelete();
            $table->string('name');
            $table->string('slug')->unique();
            $table->text('description')->nullable();
            $table->jsonb('specs')->nullable();
            $table->string('bike_type')->nullable();
            $table->unsignedBigInteger('base_price');
            $table->string('status', 20)->default('hidden');
            $table->boolean('is_featured')->default(false);
            $table->decimal('avg_rating', 3, 2)->default(0);
            $table->unsignedInteger('review_count')->default(0);
            $table->text('source_url')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->softDeletes();
            $table->timestamps();
            $table->index(['category_id', 'brand_id', 'status']);
            $table->index(['status', 'is_featured']);
        });
        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE products ADD CONSTRAINT products_price_check CHECK (base_price >= 0), ADD CONSTRAINT products_status_check CHECK (status IN ('active', 'hidden'))");
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};
