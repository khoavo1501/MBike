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
            'status' => $this->status,
            'token' => $this->when($this->token !== null, $this->token),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
