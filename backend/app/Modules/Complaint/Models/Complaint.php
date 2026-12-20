<?php

namespace App\Modules\Complaint\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Complaint extends Model
{
    protected $fillable = [
        'code',
        'user_id',
        'order_id',
        'subject',
        'description',
        'attachments',
        'status',
        'assigned_to',
        'escalated_to',
        'resolution',
        'resolved_by',
        'resolved_at',
    ];

    protected function casts(): array
    {
        return [
            'attachments' => 'array',
            'resolved_at' => 'datetime',
        ];
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ComplaintMessage::class)->orderBy('id');
    }

    public function actions(): HasMany
    {
        return $this->hasMany(ComplaintAction::class)->orderBy('id');
    }
}

