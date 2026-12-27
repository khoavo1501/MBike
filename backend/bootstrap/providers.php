<?php

use App\Modules\Cart\Providers\CartServiceProvider;
use App\Modules\Catalog\Providers\CatalogServiceProvider;
use App\Modules\Chat\Providers\ChatServiceProvider;
use App\Modules\Complaint\Providers\ComplaintServiceProvider;
use App\Modules\Inventory\Providers\InventoryServiceProvider;
use App\Modules\Notify\Providers\NotifyServiceProvider;
use App\Modules\Order\Providers\OrderServiceProvider;
use App\Modules\Promo\Providers\PromoServiceProvider;
use App\Modules\Review\Providers\ReviewServiceProvider;
use App\Modules\Stats\Providers\StatsServiceProvider;
use App\Providers\AppServiceProvider;

return [
    AppServiceProvider::class,
    CatalogServiceProvider::class,
    InventoryServiceProvider::class,
    OrderServiceProvider::class,
    CartServiceProvider::class,
    ChatServiceProvider::class,
    NotifyServiceProvider::class,
    PromoServiceProvider::class,
    ReviewServiceProvider::class,
    ComplaintServiceProvider::class,
    StatsServiceProvider::class,
];
