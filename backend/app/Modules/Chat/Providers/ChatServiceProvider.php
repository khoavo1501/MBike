<?php

namespace App\Modules\Chat\Providers;

use App\Modules\Chat\Console\Commands\ReindexKnowledgeCommand;
use App\Modules\Chat\Console\Commands\SyncPageKnowledgeCommand;
use App\Modules\Chat\Console\Commands\SyncProductKnowledgeCommand;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class ChatServiceProvider extends ServiceProvider
{
    /**
     * Tên named rate limiter => khóa cấu hình trong config/ai.php (rate_limits).
     *
     * @var array<string, string>
     */
    private const LIMITERS = [
        'chat-session-create' => 'session_create',
        'chat-handoff' => 'handoff',
        'chat-history' => 'history',
        'chat-messages' => 'messages',
        'chat-stream' => 'stream',
        'chat-feedback' => 'feedback',
        'chat-reindex' => 'reindex',
        'chat-internal' => 'internal',
    ];

    public function boot(): void
    {
        $this->commands([
            SyncPageKnowledgeCommand::class,
            SyncProductKnowledgeCommand::class,
            ReindexKnowledgeCommand::class,
        ]);

        $this->configureRateLimiting();
    }

    private function configureRateLimiting(): void
    {
        foreach (self::LIMITERS as $name => $configKey) {
            RateLimiter::for($name, function (Request $request) use ($configKey) {
                $perMinute = (int) config("ai.rate_limits.{$configKey}", 30);

                if ($perMinute <= 0) {
                    $perMinute = 30;
                }

                return Limit::perMinute($perMinute)->by($this->throttleKey($request));
            });
        }
    }

    /**
     * Khóa giới hạn theo người dùng đăng nhập, token phiên khách (đã băm) hoặc IP.
     */
    private function throttleKey(Request $request): string
    {
        $user = $request->user('sanctum') ?? $request->user();

        if ($user !== null) {
            return 'user:'.$user->getAuthIdentifier();
        }

        $token = $request->header('X-Chat-Token');

        if (is_string($token) && $token !== '') {
            return 'token:'.hash('sha256', $token);
        }

        return 'ip:'.$request->ip();
    }
}
