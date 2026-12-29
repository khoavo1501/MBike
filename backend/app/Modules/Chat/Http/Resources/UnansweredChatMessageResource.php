<?php

namespace App\Modules\Chat\Http\Resources;

use App\Modules\Chat\Models\ChatMessage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ChatMessage
 */
class UnansweredChatMessageResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'session_id' => $this->session_id,
            'question' => $this->getAttribute('question'),
            'content' => $this->content,
            'sources' => $this->sources ?? [],
            'feedback' => $this->feedback,
            'is_unanswered' => (bool) $this->is_unanswered,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
