<?php

namespace App\Modules\Order\Providers;

use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Order\Services\FakeInventoryService;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class OrderServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        if ($this->app->environment(['local', 'testing']) && ! $this->app->bound(InventoryServiceInterface::class)) {
            $this->app->bind(InventoryServiceInterface::class, FakeInventoryService::class);
        }
    }

    public function boot(): void
    {
        Route::prefix('api/v1')
            ->middleware('api')
            ->group(__DIR__.'/../Routes/api.php');
    }
}
