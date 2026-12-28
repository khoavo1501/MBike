<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Bật extension pgvector cho PostgreSQL (chatbot / RAG).
     */
    public function up(): void
    {
        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement('CREATE EXTENSION IF NOT EXISTS vector');
        }
    }

    /**
     * Không drop extension: có thể còn bảng/cột khác đang dùng kiểu vector.
     */
    public function down(): void
    {
        //
    }
};
