<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('cancellation_requests', function (Blueprint $table) {
            $table->foreignId('reviewed_by')->nullable()->after('user_id')->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable()->after('status');
            $table->text('decision_notes')->nullable()->after('reason');
            $table->string('refund_status', 30)->nullable()->after('proof_path');
            $table->decimal('refund_amount', 10, 2)->nullable()->after('refund_status');
            $table->string('refund_method', 40)->nullable()->after('refund_amount');
            $table->text('refund_notes')->nullable()->after('refund_method');
            $table->timestamp('refund_processed_at')->nullable()->after('refund_notes');
            $table->foreignId('refund_actor_id')->nullable()->after('refund_processed_at')->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('cancellation_requests', function (Blueprint $table) {
            $table->dropConstrainedForeignId('refund_actor_id');
            $table->dropColumn([
                'reviewed_at',
                'decision_notes',
                'refund_status',
                'refund_amount',
                'refund_method',
                'refund_notes',
                'refund_processed_at',
            ]);
            $table->dropConstrainedForeignId('reviewed_by');
        });
    }
};
