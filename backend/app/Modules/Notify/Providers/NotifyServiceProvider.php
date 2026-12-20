<?php

namespace App\Modules\Notify\Providers;

use App\Modules\Notify\Contracts\MailServiceInterface;
use App\Modules\Notify\Services\MailService;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class NotifyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(MailServiceInterface::class, MailService::class);
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/../Database/Migrations');

        Route::prefix('api/v1')
            ->middleware('api')
            ->group(__DIR__.'/../Routes/api.php');
    }
}
