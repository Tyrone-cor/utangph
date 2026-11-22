<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('debt_reminders', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('sender_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('recipient_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('debt_id')->constrained('shared_debts')->cascadeOnDelete();
            $table->uuid('client_id');
            $table->string('request_hash', 64);
            $table->text('message');
            $table->string('timezone', 64);
            $table->string('status', 16)->default('scheduled');
            $table->timestampTz('scheduled_at');
            $table->timestampTz('available_at');
            $table->timestampTz('sent_at')->nullable();
            $table->foreignUlid('notification_id')->nullable()->constrained('account_notifications')->nullOnDelete();
            $table->string('cancel_reason', 32)->nullable();
            $table->unsignedInteger('revision')->default(1);
            $table->timestamps();
            $table->unique(['sender_id', 'client_id']);
            $table->index(['status', 'available_at', 'id']);
            $table->index(['sender_id', 'id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('debt_reminders');
    }
};
