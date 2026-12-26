<?php

namespace App\Modules\Chat\Models;

use Illuminate\Database\Eloquent\Model;

class ChatMessage extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'session_id',
        'sender_type',
        'sender_id',
        'content',
        'sources',
        'feedback',
        'is_unanswered',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'session_id' => 'integer',
            'sender_id' => 'integer',
            'sources' => 'array',
            'is_unanswered' => 'boolean',
            'created_at' => 'datetime',
        ];
    }

    public function session()
    {
        return $this->belongsTo(ChatSession::class, 'session_id');
    }
}
