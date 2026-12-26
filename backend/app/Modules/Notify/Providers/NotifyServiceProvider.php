<?php

namespace App\Modules\Notify\Providers;

use App\Modules\Notify\Contracts\MailServiceInterface;
use App\Modules\Notify\Events\ComplaintUpdated;
use App\Modules\Notify\Events\OrderPlaced;
use App\Modules\Notify\Events\OrderStatusChanged;
use App\Modules\Notify\Listeners\SendComplaintUpdatedNotification;
use App\Modules\Notify\Listeners\SendOrderPlacedNotification;
use App\Modules\Notify\Listeners\SendOrderStatusChangedNotification;
use App\Modules\Notify\Services\MailService;
use Illuminate\Support\Facades\Event;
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

        // OrderPlaced/OrderStatusChanged: chờ module Order dispatch khi được merge (P2 - Khánh).
        // Listener chạy đồng bộ; lỗi gửi mail được bắt trong NotificationService để không làm hỏng request.
        Event::listen(OrderPlaced::class, SendOrderPlacedNotification::class);
        Event::listen(OrderStatusChanged::class, SendOrderStatusChangedNotification::class);
        Event::listen(ComplaintUpdated::class, SendComplaintUpdatedNotification::class);

        Route::prefix('api/v1')
            ->middleware('api')
            ->group(__DIR__.'/../Routes/api.php');
    }
}
