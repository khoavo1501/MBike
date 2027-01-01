<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([
            RoleSeeder::class,
            AdminSeeder::class,
            PromoSeeder::class,
            CatalogSeeder::class,
            InventorySeeder::class,
            KnowledgeSeeder::class,
        ]);

        $customer = User::firstOrCreate(
            ['email' => 'customer@mbike.local'],
            [
                'full_name' => 'Khách hàng mẫu',
                'phone' => '0901234567',
                'password' => 'Password123!',
                'email_verified_at' => now(),
            ],
        );

        if (! $customer->hasRole(RoleName::Customer->value)) {
            $customer->assignRole(RoleName::Customer->value);
        }

        $this->call(OrderSeeder::class);
    }
}
