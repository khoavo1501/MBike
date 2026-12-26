<?php

namespace App\Modules\Chat\Providers;

use App\Modules\Chat\Console\Commands\ReindexKnowledgeCommand;
use App\Modules\Chat\Console\Commands\SyncPageKnowledgeCommand;
use App\Modules\Chat\Console\Commands\SyncProductKnowledgeCommand;
use Illuminate\Support\ServiceProvider;

class ChatServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->commands([
            SyncPageKnowledgeCommand::class,
            SyncProductKnowledgeCommand::class,
            ReindexKnowledgeCommand::class,
        ]);
    }
}
