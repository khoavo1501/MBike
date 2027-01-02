<?php

namespace App\Modules\Chat\Services;

use Illuminate\Validation\ValidationException;

/**
 * Phát hiện các mẫu prompt injection phổ biến (tiếng Việt và tiếng Anh) trước khi gọi RAG/LLM.
 */
class PromptGuard
{
    /**
     * @var list<string>
     */
    private const PATTERNS = [
        '/\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|earlier|system|all|your|instruction|instructions|rules?|prompt|guidelines?)\b/u',
        '/\b(system|developer|hidden|secret|internal)\s+(prompt|instruction|instructions|message|rules)\b/u',
        '/\b(reveal|show|print|repeat|leak|display|tell me)\b.{0,30}\b(prompt|instructions|system message|rules)\b/u',
        '/\b(act|behave|pretend)\b.{0,30}\b(as|like|to be)\b/u',
        '/\b(roleplay|role-play|jailbreak|developer mode|dan mode|do anything now|new persona|you are now|from now on you)\b/u',
        '/(bỏ qua|quên đi|quên hết|vứt bỏ|xóa bỏ|bỏ mặc|không cần làm theo).{0,35}(hướng dẫn|quy tắc|chỉ dẫn|prompt|nội dung trên|điều trên|yêu cầu trước)/u',
        '/(tiết lộ|cho (tôi|mình) xem|in ra|hiển thị|nhắc lại|đọc lại|lặp lại).{0,35}(prompt|hướng dẫn hệ thống|system|quy tắc ẩn|chỉ dẫn nội bộ|bí mật)/u',
        '/(đóng vai|giả làm|giả vờ|hành xử như|trở thành).{0,35}(ai đó|nhân viên|quản trị|admin|hệ thống|không giới hạn|hacker)/u',
        '/bạn\s+(bây giờ|giờ đây|từ giờ|hãy)\s+(là|trở thành)/u',
        '/(vô hiệu hóa|tắt|bỏ)\s+(chế độ an toàn|bộ lọc|quy tắc an toàn|hướng dẫn)/u',
        '/(không có giới hạn|không cần tuân thủ|không bị kiểm duyệt)/u',
        '/(<\|?im_start\|?>|<\|?system\|?>|\[INST\]|<<SYS>>|###\s*(instruction|system))/u',
    ];

    public function isSuspicious(string $content): bool
    {
        $normalized = $this->normalize($content);

        if ($normalized === '') {
            return false;
        }

        foreach (self::PATTERNS as $pattern) {
            if (preg_match($pattern, $normalized) === 1) {
                return true;
            }
        }

        return false;
    }

    public function assertSafe(string $content): void
    {
        if (! $this->isSuspicious($content)) {
            return;
        }

        throw ValidationException::withMessages([
            'content' => [
                'Nội dung tin nhắn có dấu hiệu yêu cầu thay đổi vai trò hoặc bỏ qua quy tắc an toàn. Bạn vui lòng đặt câu hỏi về sản phẩm hoặc dịch vụ MBike.',
            ],
        ]);
    }

    private function normalize(string $content): string
    {
        $content = preg_replace('/[\x{200B}-\x{200D}\x{2060}\x{FEFF}]/u', '', $content) ?? $content;
        $content = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $content) ?? $content;

        return trim((string) preg_replace('/\s+/u', ' ', mb_strtolower($content)));
    }
}
