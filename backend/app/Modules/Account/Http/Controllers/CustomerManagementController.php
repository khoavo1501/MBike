<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Http\Requests\UpdateAccountStatusRequest;
use App\Modules\Account\Http\Requests\UpdateCustomerRequest;
use App\Modules\Account\Http\Resources\AddressResource;
use App\Modules\Account\Http\Resources\UserResource;
use App\Modules\Account\Services\CustomerManagementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerManagementController extends Controller
{
    public function __construct(
        private readonly CustomerManagementService $customerService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $paginator = $this->customerService->paginate([
            'q' => $request->query('q'),
            'status' => $request->query('status'),
            'per_page' => (int) $request->query('per_page', 20),
        ]);

        return $this->paginated($paginator, UserResource::class);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $customer = $this->customerService->findOrFail($id);

        $data = (new UserResource($customer))->resolve($request);
        $data['addresses'] = AddressResource::collection($customer->addresses)->resolve($request);

        return $this->success($data);
    }

    public function update(UpdateCustomerRequest $request, int $id): JsonResponse
    {
        $customer = $this->customerService->findOrFail($id);

        $updated = $this->customerService->update(
            $request->user(),
            $customer,
            $request->validated(),
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(new UserResource($updated), 'Cập nhật thông tin khách hàng thành công.');
    }

    public function updateStatus(UpdateAccountStatusRequest $request, int $id): JsonResponse
    {
        $customer = $this->customerService->findOrFail($id);
        $status = UserStatus::from($request->validated('status'));

        $updated = $this->customerService->updateStatus(
            $request->user(),
            $customer,
            $status,
            $request->ip(),
            $request->userAgent(),
        );

        $message = $status === UserStatus::Locked
            ? 'Đã khóa tài khoản khách hàng.'
            : 'Đã mở khóa tài khoản khách hàng.';

        return $this->success(new UserResource($updated), $message);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $customer = $this->customerService->findOrFail($id);

        $this->customerService->delete(
            $request->user(),
            $customer,
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(null, 'Đã xóa tài khoản khách hàng.');
    }
}
