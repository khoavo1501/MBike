<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('complaints', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique();
            $table->unsignedBigInteger('user_id')->index();
            $table->unsignedBigInteger('order_id')->nullable()->index();
            $table->string('subject');
            $table->text('description');
            $table->jsonb('attachments')->nullable();
            $table->string('status', 30)->default('new'); // new, received, processing, resolved, rejected, escalated
            $table->unsignedBigInteger('assigned_to')->nullable();
            $table->unsignedBigInteger('escalated_to')->nullable();
            $table->text('resolution')->nullable();
            $table->unsignedBigInteger('resolved_by')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();
        });

        Schema::create('complaint_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('complaint_id')->constrained('complaints')->cascadeOnDelete();
            $table->unsignedBigInteger('sender_id');
            $table->text('content');
            $table->jsonb('attachments')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('complaint_actions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('complaint_id')->constrained('complaints')->cascadeOnDelete();
            $table->unsignedBigInteger('actor_id');
            $table->string('action', 40); // assign, status_change, escalate, resolve
            $table->string('from_status', 30)->nullable();
            $table->string('to_status', 30)->nullable();
            $table->text('note')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('reports', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('reporter_id')->index();
            $table->unsignedBigInteger('target_user_id')->nullable()->index();
            $table->string('target_type', 40); // user, review, chat_message, staff
            $table->unsignedBigInteger('target_id');
            $table->string('reason', 100);
            $table->text('description')->nullable();
            $table->string('status', 30)->default('new'); // new, received, processing, resolved, rejected
            $table->unsignedBigInteger('assigned_to')->nullable();
            $table->unsignedBigInteger('resolved_by')->nullable();
            $table->string('resolution', 100)->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('report_actions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('report_id')->constrained('reports')->cascadeOnDelete();
            $table->unsignedBigInteger('actor_id');
            $table->string('action', 40);
            $table->string('from_status', 30)->nullable();
            $table->string('to_status', 30)->nullable();
            $table->text('note')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_actions');
        Schema::dropIfExists('reports');
        Schema::dropIfExists('complaint_actions');
        Schema::dropIfExists('complaint_messages');
        Schema::dropIfExists('complaints');
    }
};

