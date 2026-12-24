<?php

namespace App\Modules\Notify\Events;

use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class OrderStatusChanged
{
    use Dispatchable, SerializesModels;

    /**
     * @param  array<string, mixed>  $order
     */
    public function __construct(
        public readonly int $userId,
        public readonly string $email,
        public readonly array $order,
        public readonly string $fromStatus,
        public readonly string $toStatus,
    ) {}
}

