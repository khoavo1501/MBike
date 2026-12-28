<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Số chiều đã chốt: Gemini gemini-embedding-001, outputDimensionality=1536.
     * Đổi số chiều phải tạo migration mới và re-embed toàn bộ chunk.
     */
    private const EMBEDDING_DIMENSIONS = 1536;

    public function up(): void
    {
        $isPgsql = DB::connection()->getDriverName() === 'pgsql';

        Schema::create('knowledge_chunks', function (Blueprint $table) use ($isPgsql) {
            $table->id();
            $table->foreignId('document_id')->constrained('knowledge_documents')->cascadeOnDelete();
            $table->integer('chunk_index');
            $table->text('content');
            $table->integer('token_count')->default(0);
            $table->jsonb('metadata')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['document_id', 'chunk_index']);

            // Fallback cho sqlite/CI không có pgvector; PostgreSQL dùng cột vector thật bên dưới.
            if (! $isPgsql) {
                $table->text('embedding')->nullable();
            }
        });

        if ($isPgsql) {
            $dim = self::EMBEDDING_DIMENSIONS;
            DB::statement("ALTER TABLE knowledge_chunks ADD COLUMN embedding vector({$dim}) NOT NULL");
            DB::statement('CREATE INDEX knowledge_chunks_embedding_hnsw ON knowledge_chunks USING hnsw (embedding vector_cosine_ops)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('knowledge_chunks');
    }
};
