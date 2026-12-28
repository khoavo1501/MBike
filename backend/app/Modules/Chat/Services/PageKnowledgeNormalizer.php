<?php

namespace App\Modules\Chat\Services;

/**
 * Chuẩn hóa trang nội dung (FAQ, bảo hành, đổi trả, ...) do Hà quản lý ở bảng `pages`
 * thành tài liệu kho tri thức (`knowledge_documents`) để RAG nạp ở P2.
 */
class PageKnowledgeNormalizer
{
    /** Slug trang => source_type theo ERD (product, faq, policy, manual). */
    private const SOURCE_TYPE_BY_SLUG = [
        'faq' => 'faq',
        'warranty' => 'policy',
        'return-policy' => 'policy',
        'shipping-policy' => 'policy',
        'payment-policy' => 'policy',
        'privacy-policy' => 'policy',
    ];

    public function resolveSourceType(string $slug): string
    {
        $slug = strtolower(trim($slug));

        if (isset(self::SOURCE_TYPE_BY_SLUG[$slug])) {
            return self::SOURCE_TYPE_BY_SLUG[$slug];
        }

        if (preg_match('/(chinh-sach|bao-hanh|doi-tra|hoan-tien|van-chuyen|giao-hang|thanh-toan|bao-mat|policy|warranty|return|shipping|payment)/', $slug)) {
            return 'policy';
        }

        if (str_contains($slug, 'faq') || str_contains($slug, 'hoi-dap')) {
            return 'faq';
        }

        return 'manual';
    }

    /**
     * Bỏ thẻ HTML, giải mã entity, gom khoảng trắng thừa, chuẩn hóa xuống dòng,
     * giữ tối đa một dòng trống giữa các đoạn để dễ chia chunk ở P2.
     */
    public function normalizeContent(?string $content): string
    {
        if ($content === null || trim($content) === '') {
            return '';
        }

        $text = $content;
        $text = preg_replace('/<\s*br\s*\/?\s*>/i', "\n", $text) ?? $text;
        $text = preg_replace('/<\s*\/\s*(p|div|li|h[1-6]|tr|blockquote)\s*>/i', "\n", $text) ?? $text;
        $text = preg_replace('/<\s*li[^>]*>/i', '- ', $text) ?? $text;
        $text = strip_tags($text);
        $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = str_replace(["\xC2\xA0", "\r\n", "\r"], [' ', "\n", "\n"], $text);

        $lines = [];

        foreach (explode("\n", $text) as $line) {
            $line = preg_replace('/[ \t]+/u', ' ', $line) ?? $line;
            $line = trim($line);

            if ($line === '') {
                if ($lines !== [] && end($lines) !== '') {
                    $lines[] = '';
                }

                continue;
            }

            $lines[] = $line;
        }

        while ($lines !== [] && end($lines) === '') {
            array_pop($lines);
        }

        return implode("\n", $lines);
    }

    /**
     * @return array{title:string, source_type:string, content:string}|null
     */
    public function normalizePage(string $title, string $slug, string $content): ?array
    {
        $title = trim($title);
        $normalized = $this->normalizeContent($content);

        if ($title === '' || $normalized === '') {
            return null;
        }

        return [
            'title' => $title,
            'source_type' => $this->resolveSourceType($slug),
            'content' => $normalized,
        ];
    }

    /**
     * @param  list<array{slug?:string, title?:string, content?:string}>  $pages
     * @return list<array{title:string, source_type:string, content:string}>
     */
    public function normalizePages(array $pages): array
    {
        $documents = [];

        foreach ($pages as $page) {
            if (! is_array($page)) {
                continue;
            }

            $document = $this->normalizePage(
                (string) ($page['title'] ?? ''),
                (string) ($page['slug'] ?? ''),
                (string) ($page['content'] ?? ''),
            );

            if ($document !== null) {
                $documents[] = $document;
            }
        }

        return $documents;
    }
}
