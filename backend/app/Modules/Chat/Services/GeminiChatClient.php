<?php

namespace App\Modules\Chat\Services;

use Generator;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Gọi Gemini generateContent để sinh câu trả lời từ ngữ cảnh RAG.
 */
class GeminiChatClient
{
    /**
     * @param  list<array{role:string, parts:list<array{text:string}>}>  $history
     */
    public function generate(string $systemInstruction, array $history, string $userMessage): string
    {
        $key = trim((string) config('ai.api_key'));

        if ($key === '') {
            throw new AiServiceException('Chưa cấu hình AI_API_KEY cho dịch vụ AI.');
        }

        $model = (string) config('ai.chat_model');
        $url = rtrim((string) config('ai.base_url'), '/').'/models/'.$model.':generateContent';
        $timeout = max(5, (int) config('ai.timeout', 45));

        $contents = $history;
        $contents[] = ['role' => 'user', 'parts' => [['text' => $userMessage]]];

        $payload = [
            'system_instruction' => ['parts' => [['text' => $systemInstruction]]],
            'contents' => $contents,
            'generationConfig' => [
                'temperature' => 0.3,
                'maxOutputTokens' => 900,
            ],
        ];

        $lastError = null;

        for ($attempt = 0; $attempt < 3; $attempt++) {
            try {
                $response = Http::withHeaders([
                    'x-goog-api-key' => $key,
                    'Content-Type' => 'application/json',
                ])->timeout($timeout)->post($url, $payload);
            } catch (ConnectionException) {
                $lastError = 'Không kết nối được dịch vụ AI.';
                $this->sleepBeforeRetry($attempt);

                continue;
            }

            if ($response->successful()) {
                $json = $response->json();
                $parts = $json['candidates'][0]['content']['parts'] ?? [];
                $text = '';

                if (is_array($parts)) {
                    foreach ($parts as $part) {
                        if (is_array($part) && isset($part['text']) && is_string($part['text'])) {
                            $text .= $part['text'];
                        }
                    }
                }

                $text = trim($text);

                if ($text === '') {
                    throw new AiServiceException('Dịch vụ AI trả về câu trả lời rỗng.');
                }

                return $text;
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

    /**
     * Stream câu trả lời từ Gemini (streamGenerateContent?alt=sse).
     *
     * @param  list<array{role:string, parts:list<array{text:string}>}>  $history
     * @return Generator<int, string>
     */
    public function streamGenerate(string $systemInstruction, array $history, string $userMessage): Generator
    {
        $key = trim((string) config('ai.api_key'));

        if ($key === '') {
            throw new AiServiceException('Chưa cấu hình AI_API_KEY cho dịch vụ AI.');
        }

        $model = (string) config('ai.chat_model');
        $url = rtrim((string) config('ai.base_url'), '/').'/models/'.$model.':streamGenerateContent?alt=sse';
        $timeout = max(5, (int) config('ai.timeout', 45));

        $contents = $history;
        $contents[] = ['role' => 'user', 'parts' => [['text' => $userMessage]]];

        $payload = [
            'system_instruction' => ['parts' => [['text' => $systemInstruction]]],
            'contents' => $contents,
            'generationConfig' => [
                'temperature' => 0.3,
                'maxOutputTokens' => 900,
            ],
        ];

        try {
            $response = Http::withHeaders([
                'x-goog-api-key' => $key,
                'Content-Type' => 'application/json',
            ])->timeout($timeout)->withOptions(['stream' => true])->post($url, $payload);
        } catch (ConnectionException) {
            throw new AiServiceException('Không kết nối được dịch vụ AI.');
        }

        if (! $response->successful()) {
            $status = $response->status();
            $detail = $this->errorDetail($response->json());

            throw new AiServiceException("Dịch vụ AI từ chối yêu cầu (HTTP {$status})".$detail);
        }

        $body = $response->toPsrResponse()->getBody();
        $buffer = '';
        $emitted = false;

        while (! $body->eof() || $buffer !== '') {
            if (! $body->eof()) {
                $buffer .= $body->read(1024);
            }

            while (($position = strpos($buffer, "\n")) !== false) {
                $line = trim(substr($buffer, 0, $position));
                $buffer = substr($buffer, $position + 1);
                $text = $this->parseSseLine($line);

                if ($text !== null && $text !== '') {
                    $emitted = true;
                    yield $text;
                }
            }

            if ($body->eof() && $buffer !== '') {
                $text = $this->parseSseLine(trim($buffer));
                $buffer = '';

                if ($text !== null && $text !== '') {
                    $emitted = true;
                    yield $text;
                }
            }
        }

        if (! $emitted) {
            throw new AiServiceException('Dịch vụ AI trả về câu trả lời rỗng.');
        }
    }

    private function parseSseLine(string $line): ?string
    {
        if ($line === '' || ! str_starts_with($line, 'data:')) {
            return null;
        }

        $payload = trim(substr($line, 5));

        if ($payload === '' || $payload === '[DONE]') {
            return null;
        }

        $json = json_decode($payload, true);

        if (! is_array($json)) {
            return null;
        }

        if (isset($json['error'])) {
            $detail = $this->errorDetail($json);

            throw new AiServiceException('Dịch vụ AI báo lỗi'.$detail);
        }

        $parts = $json['candidates'][0]['content']['parts'] ?? [];
        $text = '';

        if (is_array($parts)) {
            foreach ($parts as $part) {
                if (is_array($part) && isset($part['text']) && is_string($part['text'])) {
                    $text .= $part['text'];
                }
            }
        }

        return $text;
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
}
