<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Http\Requests\StoreAddressRequest;
use App\Modules\Account\Http\Requests\UpdateAddressRequest;
use App\Modules\Account\Http\Resources\AddressResource;
use App\Modules\Account\Services\AddressService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AddressController extends Controller
{
    public function __construct(
        private readonly AddressService $addressService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $addresses = $this->addressService->list($request->user());

        return $this->success(AddressResource::collection($addresses)->resolve($request));
    }

    public function store(StoreAddressRequest $request): JsonResponse
    {
        $address = $this->addressService->create($request->user(), $request->validated());

        return $this->created(new AddressResource($address), 'Thêm địa chỉ giao hàng thành công.');
    }

    public function update(UpdateAddressRequest $request, int $id): JsonResponse
    {
        $address = $this->addressService->update($request->user(), $id, $request->validated());

        return $this->success(new AddressResource($address), 'Cập nhật địa chỉ giao hàng thành công.');
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $this->addressService->delete($request->user(), $id);

        return $this->success(null, 'Xóa địa chỉ giao hàng thành công.');
    }

    public function setDefault(Request $request, int $id): JsonResponse
    {
        $address = $this->addressService->setDefault($request->user(), $id);

        return $this->success(new AddressResource($address), 'Đặt địa chỉ mặc định thành công.');
    }
}
