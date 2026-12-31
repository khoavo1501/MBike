<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Models\Address;
use App\Modules\Account\Models\StaffProfile;
use Illuminate\Database\Seeder;

class AccountDemoSeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::where('username', AdminSeeder::DEFAULT_USERNAME)->first();

        $manager = User::firstOrCreate(
            ['username' => 'mg001'],
            [
                'email' => null,
                'full_name' => 'Trần Minh Quản lý',
                'phone' => '0900000002',
                'password' => env('MANAGER_SEED_PASSWORD', 'Manager123!'),
                'status' => UserStatus::Active,
                'must_change_password' => false,
            ],
        );

        if (! $manager->hasRole(RoleName::Manager->value)) {
            $manager->assignRole(RoleName::Manager->value);
        }

        StaffProfile::firstOrCreate(
            ['user_id' => $manager->id],
            [
                'manager_id' => null,
                'created_by' => $admin?->id,
                'created_at' => now(),
            ],
        );

        $staff = User::firstOrCreate(
            ['username' => 'st001'],
            [
                'email' => null,
                'full_name' => 'Lê Hoàng Nhân viên',
                'phone' => '0900000003',
                'password' => env('STAFF_SEED_PASSWORD', 'Staff123!'),
                'status' => UserStatus::Active,
                'must_change_password' => false,
            ],
        );

        if (! $staff->hasRole(RoleName::Staff->value)) {
            $staff->assignRole(RoleName::Staff->value);
        }

        StaffProfile::firstOrCreate(
            ['user_id' => $staff->id],
            [
                'manager_id' => $manager->id,
                'created_by' => $manager->id,
                'created_at' => now(),
            ],
        );

        $customer1 = User::firstOrCreate(
            ['email' => 'customer@mbike.local'],
            [
                'full_name' => 'Khách hàng mẫu',
                'phone' => '0901234567',
                'password' => 'Password123!',
                'status' => UserStatus::Active,
                'email_verified_at' => now(),
            ],
        );

        if (! $customer1->hasRole(RoleName::Customer->value)) {
            $customer1->assignRole(RoleName::Customer->value);
        }

        Address::firstOrCreate(
            [
                'user_id' => $customer1->id,
                'street' => '123 Lê Lợi',
            ],
            [
                'receiver_name' => 'Khách hàng mẫu',
                'receiver_phone' => '0901234567',
                'province' => 'Thành phố Hồ Chí Minh',
                'district' => 'Quận 1',
                'ward' => 'Phường Bến Nghé',
                'is_default' => true,
                'created_at' => now(),
            ],
        );

        Address::firstOrCreate(
            [
                'user_id' => $customer1->id,
                'street' => '45 Nguyễn Huệ',
            ],
            [
                'receiver_name' => 'Khách hàng mẫu (Văn phòng)',
                'receiver_phone' => '0901234568',
                'province' => 'Thành phố Hồ Chí Minh',
                'district' => 'Quận 1',
                'ward' => 'Phường Bến Nghé',
                'is_default' => false,
                'created_at' => now(),
            ],
        );

        $customer2 = User::firstOrCreate(
            ['email' => 'customer2@mbike.local'],
            [
                'full_name' => 'Nguyễn Thu Hà',
                'phone' => '0912345678',
                'password' => 'Password123!',
                'status' => UserStatus::Active,
                'email_verified_at' => now(),
            ],
        );

        if (! $customer2->hasRole(RoleName::Customer->value)) {
            $customer2->assignRole(RoleName::Customer->value);
        }

        Address::firstOrCreate(
            [
                'user_id' => $customer2->id,
                'street' => '88 Tràng Tiền',
            ],
            [
                'receiver_name' => 'Nguyễn Thu Hà',
                'receiver_phone' => '0912345678',
                'province' => 'Thành phố Hà Nội',
                'district' => 'Quận Hoàn Kiếm',
                'ward' => 'Phường Tràng Tiền',
                'is_default' => true,
                'created_at' => now(),
            ],
        );
    }
}
