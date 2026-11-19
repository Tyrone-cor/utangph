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
        Schema::create('shared_debts', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('creator_id')->constrained('users')->restrictOnDelete();
            $table->foreignUlid('creditor_id')->constrained('users')->restrictOnDelete();
            $table->foreignUlid('debtor_id')->constrained('users')->restrictOnDelete();
            $table->uuid('client_id');
            $table->string('source_record_id', 100)->nullable();
            $table->string('source_signature', 64)->nullable();
            $table->string('active_source_key', 64)->nullable()->unique();
            $table->timestamp('source_linked_at')->nullable();
            $table->text('description');
            $table->unsignedBigInteger('amount');
            $table->string('status', 20)->default('pending');
            $table->date('date');
            $table->date('due_date')->nullable();
            $table->timestamp('acknowledged_at')->nullable();
            $table->timestamps();
            $table->unique(['creator_id', 'client_id']);
            $table->index(['creditor_id', 'id']);
            $table->index(['debtor_id', 'id']);
            $table->index(['creator_id', 'source_record_id']);
        });
        Schema::create('shared_payments', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('debt_id')->constrained('shared_debts')->cascadeOnDelete();
            $table->foreignUlid('submitted_by')->constrained('users')->restrictOnDelete();
            $table->foreignUlid('reviewed_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->uuid('client_id');
            $table->unsignedBigInteger('amount');
            $table->string('method', 30);
            $table->date('date');
            $table->string('status', 20)->default('submitted');
            $table->text('reference')->nullable();
            $table->string('reference_hash', 64)->nullable();
            $table->longText('attachment')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();
            $table->unique(['debt_id', 'submitted_by', 'client_id']);
            $table->unique(['debt_id', 'reference_hash']);
        });
        Schema::create('debt_invitations', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('creator_id')->constrained('users')->restrictOnDelete();
            $table->string('source_record_id', 100);
            $table->text('recipient_email');
            $table->string('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('revoked_at')->nullable();
            $table->foreignUlid('claimed_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->foreignUlid('debt_id')->nullable()->constrained('shared_debts')->restrictOnDelete();
            $table->timestamps();
            $table->index(['creator_id', 'source_record_id']);
        });
        Schema::create('account_notifications', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('recipient_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('sender_id')->constrained('users')->restrictOnDelete();
            $table->foreignUlid('debt_id')->constrained('shared_debts')->cascadeOnDelete();
            $table->string('kind', 40);
            $table->string('dedupe_key', 64)->unique();
            $table->text('payload');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['recipient_id', 'id']);
        });
        Schema::create('push_subscriptions', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('kind', 10);
            $table->string('token_hash', 64)->unique();
            $table->text('credentials');
            $table->boolean('enabled')->default(true);
            $table->timestamp('disabled_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'enabled']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('push_subscriptions');
        Schema::dropIfExists('account_notifications');
        Schema::dropIfExists('debt_invitations');
        Schema::dropIfExists('shared_payments');
        Schema::dropIfExists('shared_debts');
    }
};
