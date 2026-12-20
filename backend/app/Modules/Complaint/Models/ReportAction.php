<?php

namespace App\Modules\Complaint\Models;

use Illuminate\Database\Eloquent\Model;

class ReportAction extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'report_id',
        'actor_id',
        'action',
        'from_status',
        'to_status',
        'note',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'created_at' => 'datetime',
        ];
    }
}

