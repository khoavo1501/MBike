<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('refunds', function (Blueprint $table): void {
            $table->text('error_message')->nullable();
            $table->timestamp('first_attempt_at')->nullable();
            $table->boolean('stripe_metadata_enabled')->default(false);
        });

        DB::table('refunds')
            ->where('status', 'processing')
            ->whereNull('first_attempt_at')
            ->update(['first_attempt_at' => DB::raw('created_at')]);
    }

    public function down(): void
    {
        Schema::table('refunds', function (Blueprint $table): void {
            $table->dropColumn(['error_message', 'first_attempt_at']);
        });
    }
};
