<?php

namespace Database\Seeders;

use App\Modules\Promo\Models\Banner;
use App\Modules\Promo\Models\Coupon;
use App\Modules\Promo\Models\Page;
use Illuminate\Database\Seeder;

class PromoSeeder extends Seeder
{
    public function run(): void
    {
        $banners = [
            [
                'title' => 'Bộ sưu tập Road & Gravel 2026',
                'image_url' => 'https://images.unsplash.com/photo-1511994298241-608e28f14fde?auto=format&fit=crop&w=2200&q=90',
                'link_url' => '/products?type=Road',
                'position' => 'home_hero',
                'sort_order' => 1,
                'is_active' => true,
            ],
            [
                'title' => 'Chinh phục địa hình cùng MTB Series',
                'image_url' => 'https://images.unsplash.com/photo-1571068316344-75bc76f77890?auto=format&fit=crop&w=2200&q=90',
                'link_url' => '/products?type=Mountain',
                'position' => 'home_hero',
                'sort_order' => 2,
                'is_active' => true,
            ],
        ];

        foreach ($banners as $banner) {
            Banner::query()->updateOrCreate(
                ['title' => $banner['title'], 'position' => $banner['position']],
                $banner
            );
        }

        $pages = [
            [
                'slug' => 'about',
                'title' => 'Về MBike Cycle Studio',
                'content' => "MBike Cycle Studio là hệ thống cửa hàng xe đạp thể thao chính hãng chuyên cung cấp các dòng xe Road, Mountain, Gravel và City/Hybrid.\n\nChúng tôi cam kết sản phẩm minh bạch nguồn gốc, tư vấn đúng kích cỡ khung (frame size) theo vóc dáng người lái và đồng hành bảo dưỡng định kỳ 12 tháng miễn phí.",
                'is_published' => true,
            ],
            [
                'slug' => 'faq',
                'title' => 'Câu hỏi thường gặp (FAQ)',
                'content' => "1. Làm sao chọn đúng size khung xe đạp?\nBạn có thể dùng công cụ gợi ý size hoặc nhắn trực tiếp với trợ lý AI MBike kèm chiều cao để được tư vấn khung S/M/L/XL phù hợp.\n\n2. MBike có hỗ trợ giao xe lắp sẵn không?\nVới đơn hàng nội thành, xe được căn chỉnh hoàn chỉnh trước khi giao. Đơn tỉnh được đóng thùng bảo vệ 85% kèm hướng dẫn lắp nhanh.\n\n3. Có thể thanh toán bằng hình thức nào?\nMBike hỗ trợ thanh toán khi nhận hàng (COD), thẻ quốc tế qua Stripe và thanh toán tại quầy POS.",
                'is_published' => true,
            ],
            [
                'slug' => 'warranty',
                'title' => 'Chính sách bảo hành',
                'content' => "Thời hạn bảo hành chính hãng:\n- Khung sườn hợp kim / carbon: bảo hành 24–60 tháng tùy hãng sản xuất.\n- Bộ truyền động, phanh, phuộc: bảo hành 12 tháng đối với lỗi kỹ thuật từ nhà sản xuất.\n- Miễn phí cân chỉnh phanh, đề và tra dầu định kỳ 12 tháng tại cửa hàng MBike.\n\nKhông áp dụng bảo hành cho hao mòn tự nhiên (săm, lốp, má phanh, xích) hoặc hư hỏng do tai nạn, tự ý thay đổi kết cấu.",
                'is_published' => true,
            ],
            [
                'slug' => 'return-policy',
                'title' => 'Chính sách đổi trả',
                'content' => "Điều kiện đổi trả trong vòng 07 ngày kể từ khi nhận hàng:\n- Sản phẩm còn nguyên tem mác, chưa qua sử dụng ngoài trời, không trầy xước khung/bánh.\n- Đầy đủ phụ kiện, hóa đơn và hộp đóng gói ban đầu.\n\nHỗ trợ đổi size miễn phí nếu lỗi tư vấn từ cửa hàng hoặc sản phẩm có lỗi kỹ thuật từ nhà sản xuất.",
                'is_published' => true,
            ],
        ];

        foreach ($pages as $page) {
            Page::query()->updateOrCreate(
                ['slug' => $page['slug']],
                $page
            );
        }

        $coupons = [
            [
                'code' => 'MBIKE10',
                'type' => 'percent',
                'value' => 10,
                'min_order_value' => 500000,
                'max_discount' => 500000,
                'usage_limit' => 200,
                'per_user_limit' => 1,
                'used_count' => 0,
                'starts_at' => now()->subDay(),
                'ends_at' => now()->addMonths(3),
                'is_active' => true,
            ],
            [
                'code' => 'GIAM100K',
                'type' => 'fixed',
                'value' => 100000,
                'min_order_value' => 1000000,
                'max_discount' => null,
                'usage_limit' => 100,
                'per_user_limit' => 1,
                'used_count' => 0,
                'starts_at' => now()->subDay(),
                'ends_at' => now()->addMonths(2),
                'is_active' => true,
            ],
        ];

        foreach ($coupons as $coupon) {
            Coupon::query()->updateOrCreate(
                ['code' => $coupon['code']],
                $coupon
            );
        }
    }
}
