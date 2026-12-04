<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SiteUpdate extends Model
{
    protected $fillable = [
        'created_by',
        'title',
        'category',
        'content',
        'image_url',
        'image_public_id',
        'is_published',
        'published_at',
    ];

    protected $casts = [
        'is_published' => 'boolean',
        'published_at' => 'datetime',
    ];
}
