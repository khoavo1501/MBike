<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->restrictOnDelete();
            $table->string('method');
            $table->string('provider')->nullable();
            $table->string('provider_ref')->nullable();
            $table->bigInteger('amount');
            $table->string('currency')->default('VND');
            $table->string('status')->default('pending');
            $table->timestamp('paid_at')->nullable();
            $table->jsonb('raw_payload')->nullable();
            $table->timestamps(); // Stripe webhook cập nhật status, paid_at, raw_payload
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
