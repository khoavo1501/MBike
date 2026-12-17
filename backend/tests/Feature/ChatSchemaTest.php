<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ChatSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_chat_and_knowledge_tables_exist(): void
    {
        foreach (['chat_sessions', 'chat_messages', 'knowledge_documents', 'knowledge_chunks'] as $table) {
            $this->assertTrue(Schema::hasTable($table), "Thiếu bảng {$table}");
        }
    }

    public function test_pgvector_extension_and_embedding_column_are_configured(): void
    {
        $this->skipUnlessPgsql();

        $extension = DB::selectOne("SELECT extname FROM pg_extension WHERE extname = 'vector'");
        $this->assertNotNull($extension, 'Extension pgvector chưa được bật');

        $column = DB::selectOne(
            "SELECT format_type(a.atttypid, a.atttypmod) AS type
             FROM pg_attribute a
             JOIN pg_class c ON c.oid = a.attrelid
             WHERE c.relname = 'knowledge_chunks'
               AND a.attname = 'embedding'
               AND a.attnum > 0
               AND NOT a.attisdropped"
        );
        $this->assertNotNull($column);
        $this->assertSame('vector(1536)', $column->type);

        $index = DB::selectOne(
            "SELECT indexdef FROM pg_indexes
             WHERE tablename = 'knowledge_chunks' AND indexname = 'knowledge_chunks_embedding_hnsw'"
        );
        $this->assertNotNull($index, 'Thiếu index HNSW cho knowledge_chunks.embedding');
        $this->assertStringContainsString('USING hnsw', $index->indexdef);
        $this->assertStringContainsString('vector_cosine_ops', $index->indexdef);
    }

    public function test_can_store_embedding_and_cascade_delete_chunks(): void
    {
        $this->skipUnlessPgsql();

        $documentId = DB::table('knowledge_documents')->insertGetId([
            'title' => 'Xe đạp địa hình',
            'source_type' => 'product',
            'content' => 'Xe đạp địa hình khung nhôm, phanh đĩa.',
            'status' => 'active',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $vector = '['.implode(',', array_fill(0, 1536, 0.01)).']';
        DB::statement(
            'INSERT INTO knowledge_chunks (document_id, chunk_index, content, token_count, embedding, created_at)
             VALUES (?, ?, ?, ?, ?::vector, now())',
            [$documentId, 0, 'Xe đạp địa hình khung nhôm, phanh đĩa.', 12, $vector]
        );

        $nearest = DB::selectOne(
            'SELECT id FROM knowledge_chunks ORDER BY embedding <=> ?::vector LIMIT 1',
            [$vector]
        );
        $this->assertNotNull($nearest);

        DB::table('knowledge_documents')->where('id', $documentId)->delete();
        $this->assertSame(0, DB::table('knowledge_chunks')->where('document_id', $documentId)->count());
    }

    private function skipUnlessPgsql(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            $this->markTestSkipped('Kiểm tra pgvector chỉ chạy trên PostgreSQL.');
        }
    }
}
