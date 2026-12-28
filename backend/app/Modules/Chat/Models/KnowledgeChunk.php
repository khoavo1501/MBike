<?php

namespace App\Modules\Chat\Models;

use Illuminate\Database\Eloquent\Model;

class KnowledgeChunk extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'document_id',
        'chunk_index',
        'content',
        'token_count',
        'embedding',
        'metadata',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'document_id' => 'integer',
            'chunk_index' => 'integer',
            'token_count' => 'integer',
            'metadata' => 'array',
            'created_at' => 'datetime',
        ];
    }

    public function document()
    {
        return $this->belongsTo(KnowledgeDocument::class, 'document_id');
    }
}
