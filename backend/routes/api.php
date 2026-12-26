<?php

use Illuminate\Support\Facades\Route;

/*
| API v1 - xem docs/api/bike-shop-api-modules.md
| Các module (Account, Catalog, Cart, Order, Payment, ...) sẽ đăng ký route riêng
| trong app/Modules/<Module>/Routes/api.php rồi nạp ở đây.
*/

Route::prefix('v1')->group(function () {
    Route::get('/health', fn () => response()->json([
        'status' => 'ok',
        'service' => 'mbike-api',
        'version' => 'v1',
        'time' => now()->toIso8601String(),
    ]));

    require app_path('Modules/Account/Routes/api.php');
    require app_path('Modules/Chat/Routes/api.php');
});
