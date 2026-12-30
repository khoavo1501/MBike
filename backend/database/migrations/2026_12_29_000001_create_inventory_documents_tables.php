<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_documents', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->string('type', 20);
            $table->string('status', 30);
            $table->text('reason');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_note')->nullable();
            $table->timestamps();

            $table->index(['type', 'status', 'created_at']);
        });

        Schema::create('inventory_document_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inventory_document_id')->constrained()->cascadeOnDelete();
            $table->foreignId('inventory_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('quantity')->nullable();
            $table->integer('delta')->nullable();
            $table->timestamps();

            $table->unique(['inventory_document_id', 'inventory_id']);
            $table->index('inventory_id');
        });

        Schema::table('inventory_movements', function (Blueprint $table) {
            $table->foreignId('inventory_document_id')
                ->nullable()
                ->after('inventory_id')
                ->constrained('inventory_documents')
                ->nullOnDelete();
        });

        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE inventory_documents ADD CONSTRAINT inventory_documents_type_valid CHECK (type IN ('receipt', 'issue', 'adjustment'))");
            DB::statement("ALTER TABLE inventory_documents ADD CONSTRAINT inventory_documents_status_valid CHECK (status IN ('completed', 'pending_approval', 'approved', 'rejected'))");
            DB::statement('ALTER TABLE inventory_document_items ADD CONSTRAINT inventory_document_items_value_valid CHECK ((quantity IS NOT NULL AND quantity > 0 AND delta IS NULL) OR (quantity IS NULL AND delta IS NOT NULL AND delta <> 0))');
        }
    }

    public function down(): void
    {
        Schema::table('inventory_movements', function (Blueprint $table) {
            $table->dropConstrainedForeignId('inventory_document_id');
        });

        Schema::dropIfExists('inventory_document_items');
        Schema::dropIfExists('inventory_documents');
    }
};
