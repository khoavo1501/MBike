<?php

namespace App\Modules\Chat\Http\Resources;

use App\Modules\Chat\Models\ChatSession;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ChatSession
 */
class ChatSessionResource extends JsonResource
{
    private ?string $token = null;

    public function withToken(?string $token): self
    {
        $this->token = $token;

        return $this;
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'status' => $this->status,
            'token' => $this->when($this->token !== null, $this->token),
            'assigned_staff_id' => $this->assigned_staff_id,
            'handoff_reason' => $this->handoff_reason,
            'handoff_at' => $this->handoff_at?->toIso8601String(),
            'closed_at' => $this->closed_at?->toIso8601String(),
            'messages_count' => $this->whenCounted('messages'),
            'messages' => ChatMessageResource::collection($this->whenLoaded('messages')),
            'last_message' => $this->whenLoaded('latestMessage', fn () => $this->latestMessage
                ? new ChatMessageResource($this->latestMessage)
                : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
