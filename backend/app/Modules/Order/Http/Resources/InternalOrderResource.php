<?php

namespace App\Modules\Order\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InternalOrderResource extends JsonResource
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
            'customer' => [
                'id' => $this->user?->id,
                'name' => $this->receiver_name ?: $this->user?->full_name,
                'email' => $this->user?->email,
                'phone' => $this->receiver_phone ?: $this->user?->phone,
            ],
            'shipping_address' => $this->shipping_address,
            'subtotal' => $this->subtotal,
            'shipping_fee' => $this->shipping_fee,
            'discount_total' => $this->discount_total,
            'grand_total' => $this->grand_total,
            'coupon_code' => $this->coupon_code,
            'carrier' => $this->carrier,
            'tracking_code' => $this->tracking_code,
            'note' => $this->note,
            'cancel_reason' => $this->cancel_reason,
            'escalated_to' => $this->escalated_to,
            'confirmed_at' => $this->confirmed_at,
            'items_count' => $this->whenCounted('items'),
            'items' => OrderItemResource::collection($this->whenLoaded('items')),
            'requests' => $this->whenLoaded('requests', fn () => $this->requests->map(fn ($request): array => [
                'id' => $request->id,
                'type' => $request->type,
                'reason' => $request->reason,
                'status' => $request->status,
                'decision_note' => $request->decision_note,
                'created_at' => $request->created_at,
                'decided_at' => $request->decided_at,
            ])->values()),
            'special_approval_status' => $this->whenLoaded('actions', function () {
                $latest = $this->actions->first();

                if ($latest === null || $latest->created_at->lt($this->updated_at)) {
                    return null;
                }

                return $latest->action === 'approve_special' ? 'approved' : 'rejected';
            }),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
