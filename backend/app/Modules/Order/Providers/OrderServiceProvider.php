<?php

namespace App\Modules\Order\Providers;

use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Order\Services\InventoryServiceAdapter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class OrderServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(InventoryServiceInterface::class, InventoryServiceAdapter::class);
    }

    public function boot(): void
    {
        Route::prefix('api/v1')
            ->middleware('api')
            ->group(__DIR__.'/../Routes/api.php');
    }
}
