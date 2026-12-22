<?php

namespace App\Modules\Chat\Providers;

use App\Modules\Chat\Console\Commands\SyncPageKnowledgeCommand;
use Illuminate\Support\ServiceProvider;

class ChatServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->commands([
            SyncPageKnowledgeCommand::class,
        ]);
    }
}
