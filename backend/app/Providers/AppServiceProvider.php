<?php

namespace App\Providers;

use App\Models\User;
use App\Modules\Account\Events\AccountActionPerformed;
use App\Modules\Account\Listeners\RecordAccountAuditLog;
use App\Modules\Account\Policies\AccountPolicy;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(User::class, AccountPolicy::class);

        Gate::define('account.view-audit-logs', [AccountPolicy::class, 'viewAuditLogs']);
        Gate::define('account.view-customers', [AccountPolicy::class, 'viewCustomers']);

        Event::listen(AccountActionPerformed::class, RecordAccountAuditLog::class);
    }
}
