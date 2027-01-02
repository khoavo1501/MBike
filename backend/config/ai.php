<?php

return [
    /*
    | Cấu hình Gemini API (Google AI Studio) cho chatbot RAG.
    | Khóa lưu trong backend/.env (AI_API_KEY), không commit.
    */
    'api_key' => env('AI_API_KEY'),
    'base_url' => rtrim((string) env('AI_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta'), '/'),
    'chat_model' => env('AI_CHAT_MODEL', 'gemini-3.5-flash-lite'),
    'embedding_model' => env('AI_EMBEDDING_MODEL', 'gemini-embedding-001'),
    'embedding_dimensions' => (int) env('AI_EMBEDDING_DIMENSIONS', 1536),
    'timeout' => (int) env('AI_TIMEOUT', 45),
    'retry_delay_ms' => (int) env('AI_RETRY_DELAY_MS', 500),
    'chat' => [
        'top_k' => (int) env('AI_CHAT_TOP_K', 5),
        'min_score' => (float) env('AI_CHAT_MIN_SCORE', 0.15),
        'history_limit' => (int) env('AI_CHAT_HISTORY_LIMIT', 8),
    ],
    // Free tier Gemini giới hạn token/phút nên batch nhỏ + nghỉ giữa các batch để tránh HTTP 429.
    'embedding_batch_size' => (int) env('AI_EMBEDDING_BATCH_SIZE', 12),
    'embedding_batch_delay_ms' => (int) env('AI_EMBEDDING_BATCH_DELAY_MS', 20000),
    // Giới hạn số request/phút cho từng nhóm endpoint chat (named rate limiters).
    'rate_limits' => [
        'session_create' => (int) env('CHAT_RATE_LIMIT_SESSION_CREATE', 20),
        'handoff' => (int) env('CHAT_RATE_LIMIT_HANDOFF', 20),
        'history' => (int) env('CHAT_RATE_LIMIT_HISTORY', 60),
        'messages' => (int) env('CHAT_RATE_LIMIT_MESSAGES', 30),
        'stream' => (int) env('CHAT_RATE_LIMIT_STREAM', 30),
        'feedback' => (int) env('CHAT_RATE_LIMIT_FEEDBACK', 30),
        'reindex' => (int) env('CHAT_RATE_LIMIT_REINDEX', 20),
        'internal' => (int) env('CHAT_RATE_LIMIT_INTERNAL', 120),
    ],
];
