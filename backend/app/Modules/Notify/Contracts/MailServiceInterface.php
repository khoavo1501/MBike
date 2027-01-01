<?php

namespace App\Modules\Notify\Contracts;

interface MailServiceInterface
{
    /**
     * Send an OTP code to a user's email (e.g., password reset).
     */
    public function sendOtp(
        string $toEmail,
        string $otpCode,
        string $purpose = 'reset_password',
        int $expiresInMinutes = 10
    ): void;

    /**
     * Send an email verification link or token to a newly registered customer.
     */
    public function sendEmailVerification(
        string $toEmail,
        string $userName,
        string $verificationUrlOrToken
    ): void;

    /**
     * Send an order confirmation email after checkout.
     *
     * @param  array<string, mixed>  $orderData  Keys: code, customer_name, total, payment_method, items (optional)
     */
    public function sendOrderConfirmation(string $toEmail, array $orderData): void;

    /**
     * Send an email notifying the customer that their order status changed.
     *
     * @param  array<string, mixed>  $orderData  Keys: code, customer_name
     */
    public function sendOrderStatusChanged(
        string $toEmail,
        array $orderData,
        string $fromStatus,
        string $toStatus
    ): void;

    /**
     * Send an email notifying the customer of a complaint update.
     *
     * @param  array<string, mixed>  $complaintData  Keys: code, subject, status, resolution (optional)
     */
    public function sendComplaintUpdated(string $toEmail, array $complaintData): void;

    /** Send the generated POS invoice PDF to a walk-in customer's email. */
    /** @param array<string, mixed> $orderDetails */
    public function sendBill(
        string $toEmail,
        string $pdfPath,
        string $invoiceNo,
        array $orderDetails = [],
    ): void;
}
