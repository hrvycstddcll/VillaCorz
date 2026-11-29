<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cancellation_requests', function (Blueprint $table) {
            if (! Schema::hasColumn('cancellation_requests', 'reviewed_by')) {
                $table->foreignId('reviewed_by')->nullable()->after('user_id')->constrained('users')->nullOnDelete();
            }
            if (! Schema::hasColumn('cancellation_requests', 'reviewed_at')) {
                $table->timestamp('reviewed_at')->nullable()->after('status');
            }
            if (! Schema::hasColumn('cancellation_requests', 'decision_notes')) {
                $table->text('decision_notes')->nullable()->after('reason');
            }
            if (! Schema::hasColumn('cancellation_requests', 'refund_status')) {
                $table->string('refund_status', 30)->nullable()->after('proof_path');
            }
            if (! Schema::hasColumn('cancellation_requests', 'refund_amount')) {
                $table->decimal('refund_amount', 10, 2)->nullable()->after('refund_status');
            }
            if (! Schema::hasColumn('cancellation_requests', 'refund_method')) {
                $table->string('refund_method', 40)->nullable()->after('refund_amount');
            }
            if (! Schema::hasColumn('cancellation_requests', 'refund_notes')) {
                $table->text('refund_notes')->nullable()->after('refund_method');
            }
            if (! Schema::hasColumn('cancellation_requests', 'refund_processed_at')) {
                $table->timestamp('refund_processed_at')->nullable()->after('refund_notes');
            }
            if (! Schema::hasColumn('cancellation_requests', 'refund_actor_id')) {
                $table->foreignId('refund_actor_id')->nullable()->after('refund_processed_at')->constrained('users')->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        // Intentionally non-destructive: these columns may be shared with the
        // original cancellation decision/refund migration on environments where
        // it already ran.
    }
};
