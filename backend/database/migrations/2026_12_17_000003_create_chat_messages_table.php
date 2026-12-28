<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('chat_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('session_id')->constrained('chat_sessions')->cascadeOnDelete();
            $table->enum('sender_type', ['user', 'bot', 'staff']);
            $table->foreignId('sender_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('content');
            $table->jsonb('sources')->nullable();
            $table->enum('feedback', ['helpful', 'unhelpful'])->nullable();
            $table->boolean('is_unanswered')->default(false);
            $table->timestamp('created_at')->useCurrent();

            $table->index(['session_id', 'created_at']);
        });

        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::statement('CREATE INDEX chat_messages_unanswered_idx ON chat_messages (created_at) WHERE is_unanswered');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('chat_messages');
    }
};
