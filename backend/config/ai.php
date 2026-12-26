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
];
