<?php

namespace App\Modules\Payment\Services;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;
use Throwable;

class RefundGatewayException extends RuntimeException
{
    public function __construct(
        string $message,
        private readonly int $httpStatus,
        ?Throwable $previous = null,
    ) {
        parent::__construct($message, 0, $previous);
    }

    public function render(Request $request): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], $this->httpStatus);
    }

    public function statusCode(): int
    {
        return $this->httpStatus;
    }
}
