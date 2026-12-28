<?php

namespace App\Modules\Promo\Providers;

use App\Modules\Promo\Contracts\CouponServiceInterface;
use App\Modules\Promo\Services\CouponService;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class PromoServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(CouponServiceInterface::class, CouponService::class);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../Database/Migrations');

        Route::prefix('api/v1')
            ->middleware('api')
            ->group(__DIR__.'/../Routes/api.php');
    }
}
