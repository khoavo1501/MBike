<?php

namespace App\Modules\Chat\Services;

/**
 * Chia nội dung tài liệu thành các đoạn vừa ngữ cảnh cho embedding/truy xuất.
 */
class TextChunker
{
    /**
     * @return list<array{content:string, token_count:int}>
     */
    public function chunk(string $content, int $maxChars = 1400, int $overlap = 150): array
    {
        $content = trim(str_replace(["\r\n", "\r"], "\n", $content));

        if ($content === '') {
            return [];
        }

        $maxChars = max(200, $maxChars);
        $overlap = max(0, min($overlap, (int) floor($maxChars / 2)));
        $length = mb_strlen($content);

        if ($length <= $maxChars) {
            return [$this->makeChunk($content)];
        }

        $chunks = [];
        $start = 0;

        while ($start < $length) {
            $end = min($start + $maxChars, $length);

            if ($end < $length) {
                $windowStart = $start + (int) floor($maxChars * 0.6);
                $slice = mb_substr($content, $windowStart, $end - $windowStart);
                $breakAt = max(mb_strrpos($slice, "\n") ?: -1, mb_strrpos($slice, '. ') ?: -1);

                if ($breakAt > 0) {
                    $end = $windowStart + $breakAt + (str_ends_with(mb_substr($slice, 0, $breakAt + 1), "\n") ? 0 : 1);
                } elseif ($end < $length) {
                    $space = mb_strrpos(mb_substr($content, $start, $end - $start), ' ');
                    if ($space !== false && $space > (int) floor($maxChars * 0.6)) {
                        $end = $start + $space;
                    }
                }
            }

            $piece = trim(mb_substr($content, $start, $end - $start));

            if ($piece !== '') {
                $chunks[] = $this->makeChunk($piece);
            }

            if ($end >= $length) {
                break;
            }

            $nextStart = $end - $overlap;
            $start = $nextStart > $start ? $nextStart : $end;
        }

        return $chunks;
    }

    /**
     * @return array{content:string, token_count:int}
     */
    private function makeChunk(string $content): array
    {
        $words = preg_split('/\s+/u', $content, -1, PREG_SPLIT_NO_EMPTY);

        return [
            'content' => $content,
            'token_count' => is_array($words) ? count($words) : 0,
        ];
    }
}
