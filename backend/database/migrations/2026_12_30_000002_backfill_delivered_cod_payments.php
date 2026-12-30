<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('orders')
            ->where('payment_method', 'cod')
            ->whereIn('status', ['delivered', 'completed'])
            ->where('payment_status', 'unpaid')
            ->orderBy('id')
            ->chunkById(100, function ($orders): void {
                foreach ($orders as $order) {
                    $paidAt = DB::table('order_status_histories')
                        ->where('order_id', $order->id)
                        ->where('to_status', 'delivered')
                        ->orderByDesc('id')
                        ->value('created_at') ?? $order->updated_at ?? now();

                    $hasSuccessfulCodPayment = DB::table('payments')
                        ->where('order_id', $order->id)
                        ->where('method', 'cod')
                        ->whereIn('status', ['succeeded', 'partially_refunded', 'refunded'])
                        ->exists();

                    if (! $hasSuccessfulCodPayment) {
                        DB::table('payments')->insert([
                            'order_id' => $order->id,
                            'method' => 'cod',
                            'provider' => null,
                            'amount' => $order->grand_total,
                            'currency' => 'VND',
                            'status' => 'succeeded',
                            'paid_at' => $paidAt,
                            'created_at' => $paidAt,
                            'updated_at' => $paidAt,
                        ]);
                    }

                    DB::table('orders')
                        ->where('id', $order->id)
                        ->where('payment_status', 'unpaid')
                        ->update([
                            'payment_status' => 'paid',
                            'updated_at' => now(),
                        ]);

                    DB::table('invoices')->insertOrIgnore([
                        'invoice_no' => 'INV-'.now()->format('Ymd').'-'.Str::upper(Str::random(6)),
                        'order_id' => $order->id,
                        'total' => $order->grand_total,
                        'issued_at' => $paidAt,
                    ]);
                }
            });

        DB::table('orders')
            ->where('payment_status', 'paid')
            ->orderBy('id')
            ->chunkById(100, function ($orders): void {
                foreach ($orders as $order) {
                    DB::table('invoices')->insertOrIgnore([
                        'invoice_no' => 'INV-'.now()->format('Ymd').'-'.Str::upper(Str::random(6)),
                        'order_id' => $order->id,
                        'total' => $order->grand_total,
                        'issued_at' => $order->updated_at ?? now(),
                    ]);
                }
            });
    }

    public function down(): void
    {
        // Payment and order records may have changed since the backfill ran.
    }
};
