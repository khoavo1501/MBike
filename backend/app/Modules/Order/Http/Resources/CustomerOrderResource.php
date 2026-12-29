<?php

namespace App\Modules\Order\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CustomerOrderResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'order_code' => $this->order_code,
            'channel' => $this->channel,
            'status' => $this->status,
            'payment_status' => $this->payment_status,
            'payment_method' => $this->payment_method,
            'receiver_name' => $this->receiver_name,
            'receiver_phone' => $this->receiver_phone,
            'shipping_address' => $this->shipping_address,
            'subtotal' => $this->subtotal,
            'shipping_fee' => $this->shipping_fee,
            'discount_total' => $this->discount_total,
            'grand_total' => $this->grand_total,
            'coupon_code' => $this->coupon_code,
            'note' => $this->note,
            'cancel_reason' => $this->cancel_reason,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'order_items' => OrderItemResource::collection($this->whenLoaded('items')),
            'requests' => $this->whenLoaded('requests', fn () => $this->requests
                ->sortByDesc('created_at')
                ->values()
                ->map(fn ($orderRequest): array => [
                    'id' => $orderRequest->id,
                    'type' => $orderRequest->type,
                    'reason' => $orderRequest->reason,
                    'status' => $orderRequest->status,
                    'decision_note' => $orderRequest->decision_note,
                    'decided_at' => $orderRequest->decided_at?->toIso8601String(),
                    'created_at' => $orderRequest->created_at?->toIso8601String(),
                    'refund' => $orderRequest->refund === null ? null : [
                        'amount' => (int) $orderRequest->refund->amount,
                        'status' => $orderRequest->refund->status,
                        'processed_at' => $orderRequest->refund->processed_at?->toIso8601String(),
                    ],
                ])),
        ];
    }
}
