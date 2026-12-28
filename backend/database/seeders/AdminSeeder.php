<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Models\StaffProfile;
use Illuminate\Database\Seeder;

class AdminSeeder extends Seeder
{
    public const DEFAULT_USERNAME = 'ad001';

    public function run(): void
    {
        $admin = User::firstOrCreate(
            ['username' => self::DEFAULT_USERNAME],
            [
                'email' => null,
                'full_name' => 'Quản trị viên hệ thống',
                'phone' => '0900000001',
                'password' => env('ADMIN_SEED_PASSWORD', 'Admin123!'),
                'status' => UserStatus::Active,
                'must_change_password' => false,
            ],
        );

        if (! $admin->hasRole(RoleName::Admin->value)) {
            $admin->assignRole(RoleName::Admin->value);
        }

        StaffProfile::firstOrCreate(
            ['user_id' => $admin->id],
            [
                'manager_id' => null,
                'created_by' => null,
                'created_at' => now(),
            ],
        );
    }
}
