<?php

namespace App\Modules\Chat\Services;

use App\Modules\Catalog\Models\Product;

/**
 * Chuẩn hóa một sản phẩm Catalog thành tài liệu tri thức cho RAG.
 */
class ProductKnowledgeNormalizer
{
    private const BIKE_TYPE_LABELS = [
        'mtb' => 'Xe đạp địa hình (MTB)',
        'road' => 'Xe đạp đường trường (Road)',
        'gravel' => 'Xe đạp Gravel',
        'hybrid' => 'Xe đạp Hybrid / thành phố',
        'folding' => 'Xe đạp gấp',
        'kids' => 'Xe đạp trẻ em',
        'touring' => 'Xe đạp touring',
    ];

    /**
     * @return array{title:string, content:string}
     */
    public function normalize(Product $product): array
    {
        $product->loadMissing(['category', 'brand', 'variants']);

        $lines = [
            'Tên sản phẩm: '.$product->name,
            'Thương hiệu: '.($product->brand?->name ?? 'Đang cập nhật'),
            'Danh mục: '.($product->category?->name ?? 'Đang cập nhật'),
            'Loại xe: '.(self::BIKE_TYPE_LABELS[strtolower((string) $product->bike_type)] ?? ($product->bike_type ?: 'Đang cập nhật')),
            'Giá bán: '.$this->formatPrice((int) $product->base_price),
            'Đường dẫn sản phẩm: /products/'.$product->slug,
        ];

        $description = trim((string) $product->description);

        if ($description !== '') {
            $lines[] = 'Mô tả: '.$description;
        }

        $specs = is_array($product->specs) ? $product->specs : [];
        $specLines = [];

        foreach ($specs as $key => $value) {
            if (! is_scalar($value) || trim((string) $value) === '') {
                continue;
            }

            $specLines[] = '- '.trim((string) $key).': '.trim((string) $value);
        }

        if ($specLines !== []) {
            $lines[] = "Thông số kỹ thuật:\n".implode("\n", $specLines);
        }

        $variants = $product->variants->where('is_active', true);
        $variantLines = [];

        foreach ($variants as $variant) {
            $attributes = array_filter([
                $variant->frame_size ? 'Khung '.$variant->frame_size : null,
                $variant->color ? 'Màu '.$variant->color : null,
            ]);
            $label = $attributes !== [] ? implode(', ', $attributes) : (string) ($variant->sku ?: 'Biến thể');

            $prices = array_filter([(int) $variant->sale_price, (int) $variant->price]);
            $priceText = $prices !== [] ? $this->formatPrice(min($prices)) : 'Liên hệ';

            if ($variant->sale_price && $variant->price > $variant->sale_price) {
                $priceText .= ' (giá gốc '.$this->formatPrice((int) $variant->price).')';
            }

            $variantLines[] = '- '.$label.': '.$priceText;
        }

        if ($variantLines !== []) {
            $lines[] = "Biến thể đang bán:\n".implode("\n", $variantLines);
        }

        return [
            'title' => (string) $product->name,
            'content' => implode("\n", $lines),
        ];
    }

    private function formatPrice(int $price): string
    {
        return number_format($price, 0, ',', '.').'₫';
    }
}
