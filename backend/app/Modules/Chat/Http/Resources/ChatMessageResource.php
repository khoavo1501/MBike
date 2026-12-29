<?php

namespace App\Modules\Chat\Http\Resources;

use App\Modules\Chat\Models\ChatMessage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ChatMessage
 */
class ChatMessageResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'session_id' => $this->session_id,
            'sender_type' => $this->sender_type,
            'sender_id' => $this->sender_id,
            'content' => $this->content,
            'sources' => $this->sources ?? [],
            'is_unanswered' => (bool) $this->is_unanswered,
            'feedback' => $this->feedback,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
