<?php

namespace App\Modules\Chat\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Gọi Gemini API để tạo embedding (RETRIEVAL_DOCUMENT / RETRIEVAL_QUERY).
 */
class EmbeddingService
{
    /**
     * Embed một câu hỏi người dùng.
     *
     * @return list<float>
     */
    public function embedQuery(string $text): array
    {
        return $this->embedSingle($text, 'RETRIEVAL_QUERY');
    }

    /**
     * Embed nhiều đoạn tài liệu theo batch để tiết kiệm quota.
     *
     * @param  list<string>  $texts
     * @return list<list<float>>
     */
    public function embedDocuments(array $texts): array
    {
        $texts = array_values(array_filter(array_map('strval', $texts), fn (string $text): bool => trim($text) !== ''));

        if ($texts === []) {
            return [];
        }

        $model = (string) config('ai.embedding_model');
        $dimensions = (int) config('ai.embedding_dimensions', 1536);
        $batchSize = max(1, (int) config('ai.embedding_batch_size', 50));
        $vectors = [];

        foreach (array_chunk($texts, $batchSize) as $batchIndex => $batch) {
            if ($batchIndex > 0) {
                $this->sleepBetweenBatches();
            }

            $requests = array_map(fn (string $text): array => [
                'model' => 'models/'.$model,
                'content' => ['parts' => [['text' => $text]]],
                'taskType' => 'RETRIEVAL_DOCUMENT',
                'outputDimensionality' => $dimensions,
            ], $batch);

            $payload = $this->requestJson(
                'models/'.$model.':batchEmbedContents',
                ['requests' => $requests],
            );

            $embeddings = $payload['embeddings'] ?? null;

            if (! is_array($embeddings) || count($embeddings) !== count($batch)) {
                throw new AiServiceException('Gemini trả về số lượng embedding không khớp yêu cầu.');
            }

            foreach ($embeddings as $embedding) {
                $vectors[] = $this->validateVector($embedding['values'] ?? null, $dimensions);
            }
        }

        return $vectors;
    }

    /**
     * @return list<float>
     */
    private function embedSingle(string $text, string $taskType): array
    {
        $model = (string) config('ai.embedding_model');
        $dimensions = (int) config('ai.embedding_dimensions', 1536);

        $payload = $this->requestJson(
            'models/'.$model.':embedContent',
            [
                'model' => 'models/'.$model,
                'content' => ['parts' => [['text' => $text]]],
                'taskType' => $taskType,
                'outputDimensionality' => $dimensions,
            ],
        );

        return $this->validateVector($payload['embedding']['values'] ?? null, $dimensions);
    }

    /**
     * @return list<float>
     */
    private function validateVector(mixed $values, int $dimensions): array
    {
        if (! is_array($values) || count($values) !== $dimensions) {
            throw new AiServiceException("Gemini trả về embedding không đúng {$dimensions} chiều.");
        }

        return array_map('floatval', array_values($values));
    }

    /**
     * @param  array<string, mixed>  $body
     * @return array<string, mixed>
     */
    private function requestJson(string $uri, array $body): array
    {
        $key = trim((string) config('ai.api_key'));

        if ($key === '') {
            throw new AiServiceException('Chưa cấu hình AI_API_KEY cho dịch vụ AI.');
        }

        $url = rtrim((string) config('ai.base_url'), '/').'/'.$uri;
        $timeout = max(5, (int) config('ai.timeout', 45));
        $lastError = null;

        for ($attempt = 0; $attempt < 3; $attempt++) {
            try {
                $response = Http::withHeaders([
                    'x-goog-api-key' => $key,
                    'Content-Type' => 'application/json',
                ])->timeout($timeout)->post($url, $body);
            } catch (ConnectionException $exception) {
                $lastError = 'Không kết nối được dịch vụ AI.';
                $this->sleepBeforeRetry($attempt);

                continue;
            }

            if ($response->successful()) {
                $json = $response->json();

                return is_array($json) ? $json : [];
            }

            $status = $response->status();
            $detail = $this->errorDetail($response->json());

            if ($status === 429 || $status >= 500) {
                $lastError = "Dịch vụ AI đang quá tải hoặc lỗi (HTTP {$status})".$detail;
                $this->sleepBeforeRetry($attempt);

                continue;
            }

            throw new AiServiceException("Dịch vụ AI từ chối yêu cầu (HTTP {$status})".$detail);
        }

        throw new AiServiceException($lastError ?? 'Không gọi được dịch vụ AI.');
    }

    private function errorDetail(mixed $json): string
    {
        $message = is_array($json) ? ($json['error']['message'] ?? null) : null;

        if (! is_string($message) || trim($message) === '') {
            return '';
        }

        return ': '.mb_substr(trim($message), 0, 200);
    }

    private function sleepBeforeRetry(int $attempt): void
    {
        $delayMs = max(0, (int) config('ai.retry_delay_ms', 500));

        if ($delayMs > 0) {
            usleep($delayMs * 1000 * ($attempt + 1));
        }
    }

    private function sleepBetweenBatches(): void
    {
        $delayMs = max(0, (int) config('ai.embedding_batch_delay_ms', 20000));

        if ($delayMs > 0) {
            usleep($delayMs * 1000);
        }
    }
}
