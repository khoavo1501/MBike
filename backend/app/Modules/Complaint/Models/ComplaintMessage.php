<?php

namespace App\Modules\Complaint\Models;

use Illuminate\Database\Eloquent\Model;

class ComplaintMessage extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'complaint_id',
        'sender_id',
        'content',
        'attachments',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'attachments' => 'array',
            'created_at' => 'datetime',
        ];
    }
}

