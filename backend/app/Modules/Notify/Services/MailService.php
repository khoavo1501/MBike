<?php

namespace App\Modules\Notify\Services;

use App\Modules\Notify\Contracts\MailServiceInterface;
use App\Modules\Notify\Mail\ComplaintUpdatedMail;
use App\Modules\Notify\Mail\OrderConfirmationMail;
use App\Modules\Notify\Mail\OrderStatusChangedMail;
use App\Modules\Notify\Mail\OtpMail;
use App\Modules\Notify\Mail\PosBillMail;
use App\Modules\Notify\Mail\VerifyEmailMail;
use Illuminate\Support\Facades\Mail;

class MailService implements MailServiceInterface
{
    public function sendOtp(
        string $toEmail,
        string $otpCode,
        string $purpose = 'reset_password',
        int $expiresInMinutes = 10
    ): void {
        Mail::to($toEmail)->send(new OtpMail($otpCode, $purpose, $expiresInMinutes));
    }

    public function sendEmailVerification(
        string $toEmail,
        string $userName,
        string $verificationUrlOrToken
    ): void {
        Mail::to($toEmail)->send(new VerifyEmailMail($userName, $verificationUrlOrToken));
    }

    public function sendOrderConfirmation(string $toEmail, array $orderData): void
    {
        Mail::to($toEmail)->send(new OrderConfirmationMail($orderData));
    }

    public function sendOrderStatusChanged(
        string $toEmail,
        array $orderData,
        string $fromStatus,
        string $toStatus
    ): void {
        Mail::to($toEmail)->send(new OrderStatusChangedMail($orderData, $fromStatus, $toStatus));
    }

    public function sendComplaintUpdated(string $toEmail, array $complaintData): void
    {
        Mail::to($toEmail)->send(new ComplaintUpdatedMail($complaintData));
    }

    public function sendBill(
        string $toEmail,
        string $pdfPath,
        string $invoiceNo,
        array $orderDetails = [],
    ): void {
        Mail::to($toEmail)->send(new PosBillMail($invoiceNo, $pdfPath, $orderDetails));
    }
}
