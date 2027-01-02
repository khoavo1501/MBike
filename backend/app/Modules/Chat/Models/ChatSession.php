<?php

namespace App\Modules\Chat\Models;

use Illuminate\Database\Eloquent\Model;

class ChatSession extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'guest_token',
        'status',
        'assigned_staff_id',
        'handoff_reason',
        'handoff_at',
        'closed_at',
        'created_at',
    ];

    protected $hidden = ['guest_token'];

    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'handoff_at' => 'datetime',
            'closed_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    public function messages()
    {
        return $this->hasMany(ChatMessage::class, 'session_id')->orderBy('id');
    }

    public function latestMessage()
    {
        return $this->hasOne(ChatMessage::class, 'session_id')->latestOfMany('id');
    }
}
