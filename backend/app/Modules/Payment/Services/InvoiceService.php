<?php

namespace App\Modules\Payment\Services;

use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class InvoiceService
{
    public function ensureRecord(object $order): object
    {
        DB::table('invoices')->insertOrIgnore([
            'invoice_no' => 'INV-'.now()->format('Ymd').'-'.Str::upper(Str::random(6)),
            'order_id' => $order->id,
            'total' => $order->grand_total,
            'issued_at' => now(),
        ]);

        return DB::table('invoices')->where('order_id', $order->id)->first()
            ?? throw new \LogicException('The invoice record could not be created.');
    }

    public function issue(object $order): object
    {
        $invoice = $this->ensureRecord($order);
        $disk = Storage::disk('local');

        if ($invoice->pdf_path !== null && $disk->exists($invoice->pdf_path)) {
            return $invoice;
        }

        $items = DB::table('order_items')
            ->where('order_id', $order->id)
            ->orderBy('id')
            ->get();
        $payment = DB::table('payments')
            ->where('order_id', $order->id)
            ->whereNotNull('paid_at')
            ->latest('paid_at')
            ->first();
        $html = view('invoices.pdf', compact('invoice', 'order', 'items', 'payment'))->render();
        $options = new Options;
        $options->set('defaultFont', 'DejaVu Sans');
        $options->set('isRemoteEnabled', false);
        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($html, 'UTF-8');
        $dompdf->setPaper('A4');
        $dompdf->render();

        $path = 'invoices/'.$invoice->invoice_no.'.pdf';
        $disk->put($path, $dompdf->output());
        DB::table('invoices')->where('id', $invoice->id)->update(['pdf_path' => $path]);

        return DB::table('invoices')->where('id', $invoice->id)->first()
            ?? throw new \LogicException('The invoice record could not be loaded.');
    }

    public function download(object $order): Response
    {
        $invoice = $this->issue($order);
        $pdf = Storage::disk('local')->get($invoice->pdf_path);

        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$invoice->invoice_no.'.pdf"',
        ]);
    }
}
