<?php

namespace App\Modules\Notify\Events;

use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ComplaintUpdated
{
    use Dispatchable, SerializesModels;

    /**
     * @param  array<string, mixed>  $complaint
     */
    public function __construct(
        public readonly int $userId,
        public readonly string $email,
        public readonly array $complaint,
        public readonly string $note = '',
    ) {}
}

