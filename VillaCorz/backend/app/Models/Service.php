<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Service extends Model
{
    protected $fillable = [
        'created_by',
        'kind',
        'name',
        'description',
        'price',
        'weekend_price',
        'additional_head_weekday_price',
        'additional_head_weekend_price',
        'weekday_discount_type',
        'weekday_discount_value',
        'weekend_discount_type',
        'weekend_discount_value',
        'pax',
        'features',
        'amenities',
        'status',
    ];

    protected $casts = [
        'price' => 'decimal:2',
        'weekend_price' => 'decimal:2',
        'additional_head_weekday_price' => 'decimal:2',
        'additional_head_weekend_price' => 'decimal:2',
        'weekday_discount_value' => 'decimal:2',
        'weekend_discount_value' => 'decimal:2',
        'pax' => 'integer',
        'features' => 'array',
        'amenities' => 'array',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function images(): HasMany
    {
        return $this->hasMany(ServiceImage::class)
            ->orderByDesc('is_primary')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(ServiceReview::class)
            ->where('status', 'published')
            ->latest();
    }

    public function catalogAmenities(): BelongsToMany
    {
        return $this->belongsToMany(Amenity::class, 'service_amenity')
            ->withPivot('sort_order')
            ->orderBy('service_amenity.sort_order')
            ->orderBy('amenities.id');
    }
}
