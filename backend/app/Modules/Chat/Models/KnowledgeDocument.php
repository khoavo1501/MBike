<?php

namespace App\Modules\Chat\Models;

use Illuminate\Database\Eloquent\Model;

class KnowledgeDocument extends Model
{
    protected $fillable = [
        'title',
        'source_type',
        'product_id',
        'content',
        'status',
        'created_by',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'product_id' => 'integer',
        ];
    }

    public function chunks()
    {
        return $this->hasMany(KnowledgeChunk::class, 'document_id')->orderBy('chunk_index');
    }
}
