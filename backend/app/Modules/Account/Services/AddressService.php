<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Models\Address;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class AddressService
{
    /**
     * @return Collection<int, Address>
     */
    public function list(User $user): Collection
    {
        return $user->addresses()
            ->orderByDesc('is_default')
            ->orderByDesc('id')
            ->get();
    }

    /**
     * @param  array{receiver_name: string, receiver_phone: string, province: string, district?: ?string, ward: string, street: string, is_default?: bool}  $data
     */
    public function create(User $user, array $data): Address
    {
        return DB::transaction(function () use ($user, $data): Address {
            $hasExisting = $user->addresses()->exists();
            $isDefault = ! $hasExisting || (bool) ($data['is_default'] ?? false);

            if ($isDefault && $hasExisting) {
                $user->addresses()->update(['is_default' => false]);
            }

            return $user->addresses()->create([
                'receiver_name' => $data['receiver_name'],
                'receiver_phone' => $data['receiver_phone'],
                'province' => $data['province'],
                'district' => $data['district'] ?? null,
                'ward' => $data['ward'],
                'street' => $data['street'],
                'is_default' => $isDefault,
                'created_at' => now(),
            ]);
        });
    }

    /**
     * @param  array{receiver_name: string, receiver_phone: string, province: string, district?: ?string, ward: string, street: string, is_default?: bool}  $data
     */
    public function update(User $user, int $addressId, array $data): Address
    {
        return DB::transaction(function () use ($user, $addressId, $data): Address {
            $address = $user->addresses()->findOrFail($addressId);
            $makeDefault = array_key_exists('is_default', $data) ? (bool) $data['is_default'] : $address->is_default;

            if ($makeDefault) {
                $user->addresses()->where('id', '!=', $address->id)->update(['is_default' => false]);
            }

            $address->forceFill([
                'receiver_name' => $data['receiver_name'],
                'receiver_phone' => $data['receiver_phone'],
                'province' => $data['province'],
                'district' => $data['district'] ?? null,
                'ward' => $data['ward'],
                'street' => $data['street'],
                'is_default' => $makeDefault,
            ])->save();

            return $address->refresh();
        });
    }

    public function delete(User $user, int $addressId): void
    {
        DB::transaction(function () use ($user, $addressId): void {
            $address = $user->addresses()->findOrFail($addressId);
            $wasDefault = $address->is_default;

            $address->delete();

            if ($wasDefault) {
                $fallback = $user->addresses()->latest('id')->first();

                if ($fallback) {
                    $fallback->forceFill(['is_default' => true])->save();
                }
            }
        });
    }

    public function setDefault(User $user, int $addressId): Address
    {
        return DB::transaction(function () use ($user, $addressId): Address {
            $address = $user->addresses()->findOrFail($addressId);

            $user->addresses()->where('id', '!=', $address->id)->update(['is_default' => false]);
            $address->forceFill(['is_default' => true])->save();

            return $address->refresh();
        });
    }
}
