<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class CancellationRequest extends Model
{
    protected $fillable = [
        'booking_id',
        'user_id',
        'reviewed_by',
        'reason',
        'decision_notes',
        'proof_path',
        'proof_original_name',
        'status',
        'reviewed_at',
        'refund_status',
        'refund_amount',
        'refund_method',
        'refund_notes',
        'refund_processed_at',
        'refund_actor_id',
    ];

    protected $casts = [
        'reviewed_at' => 'datetime',
        'refund_amount' => 'decimal:2',
        'refund_processed_at' => 'datetime',
    ];

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function refundActor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'refund_actor_id');
    }

    public function proof(): HasOne
    {
        return $this->hasOne(CancellationProof::class);
    }
}
