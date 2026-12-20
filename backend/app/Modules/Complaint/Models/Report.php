<?php

namespace App\Modules\Complaint\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Report extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'reporter_id',
        'target_user_id',
        'target_type',
        'target_id',
        'reason',
        'description',
        'status',
        'assigned_to',
        'resolved_by',
        'resolution',
        'resolved_at',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'resolved_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    public function actions(): HasMany
    {
        return $this->hasMany(ReportAction::class)->orderBy('id');
    }
}

