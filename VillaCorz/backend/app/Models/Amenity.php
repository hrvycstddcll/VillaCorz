<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Amenity extends Model
{
    public const ICONS = [
        'tv',
        'bath',
        'air-vent',
        'fan',
        'sparkles',
        'speaker',
        'mic',
        'wifi',
        'waves',
        'microwave',
        'cooking-pot',
        'refrigerator',
        'coffee',
        'music',
        'sun',
        'umbrella',
        'car',
        'dumbbell',
        'flame',
        'shower',
        'bed',
        'lamp',
    ];

    protected $fillable = [
        'name',
        'icon',
    ];

    public function services(): BelongsToMany
    {
        return $this->belongsToMany(Service::class, 'service_amenity');
    }
}
