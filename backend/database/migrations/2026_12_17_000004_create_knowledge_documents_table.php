<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('knowledge_documents', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->enum('source_type', ['product', 'faq', 'policy', 'manual']);
            // Chưa đặt FK tới products: chờ migration Catalog (Huy) merge vào develop,
            // sau đó bổ sung FK bằng một migration mới.
            $table->unsignedBigInteger('product_id')->nullable()->index();
            $table->text('content');
            $table->enum('status', ['active', 'archived'])->default('active');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('knowledge_documents');
    }
};
