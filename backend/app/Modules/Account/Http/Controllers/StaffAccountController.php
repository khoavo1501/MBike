<?php

namespace App\Modules\Account\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Http\Requests\StoreStaffAccountRequest;
use App\Modules\Account\Http\Requests\UpdateAccountStatusRequest;
use App\Modules\Account\Http\Requests\UpdateStaffAccountRequest;
use App\Modules\Account\Http\Resources\UserResource;
use App\Modules\Account\Services\StaffAccountService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StaffAccountController extends Controller
{
    public function __construct(
        private readonly StaffAccountService $staffAccountService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $paginator = $this->staffAccountService->paginate($request->user(), [
            'q' => $request->query('q'),
            'role' => $request->query('role'),
            'status' => $request->query('status'),
            'per_page' => (int) $request->query('per_page', 20),
        ]);

        return $this->paginated($paginator, UserResource::class);
    }

    public function store(StoreStaffAccountRequest $request): JsonResponse
    {
        $result = $this->staffAccountService->create(
            $request->user(),
            $request->validated(),
            $request->ip(),
            $request->userAgent(),
        );

        return $this->created([
            'user' => new UserResource($result['user']),
            'temporary_password' => $result['temporary_password'],
        ], 'Tạo tài khoản nội bộ thành công.');
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $target = $this->staffAccountService->findOrFail($id);

        if (! $request->user()->can('viewStaff', $target) && $request->user()->id !== $target->id) {
            return $this->error('Bạn không có quyền xem tài khoản này.', 403);
        }

        return $this->success(new UserResource($target));
    }

    public function update(UpdateStaffAccountRequest $request, int $id): JsonResponse
    {
        $target = $this->staffAccountService->findOrFail($id);

        $updated = $this->staffAccountService->update(
            $request->user(),
            $target,
            $request->validated(),
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(new UserResource($updated), 'Cập nhật tài khoản nội bộ thành công.');
    }

    public function resetPassword(Request $request, int $id): JsonResponse
    {
        $target = $this->staffAccountService->findOrFail($id);

        $result = $this->staffAccountService->resetPassword(
            $request->user(),
            $target,
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success([
            'user' => new UserResource($result['user']),
            'temporary_password' => $result['temporary_password'],
        ], 'Đặt lại mật khẩu tạm thành công.');
    }

    public function updateStatus(UpdateAccountStatusRequest $request, int $id): JsonResponse
    {
        $target = $this->staffAccountService->findOrFail($id);
        $status = UserStatus::from($request->validated('status'));

        $updated = $this->staffAccountService->updateStatus(
            $request->user(),
            $target,
            $status,
            $request->ip(),
            $request->userAgent(),
        );

        $message = $status === UserStatus::Locked
            ? 'Đã khóa tài khoản nội bộ.'
            : 'Đã mở khóa tài khoản nội bộ.';

        return $this->success(new UserResource($updated), $message);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $target = $this->staffAccountService->findOrFail($id);

        $this->staffAccountService->delete(
            $request->user(),
            $target,
            $request->ip(),
            $request->userAgent(),
        );

        return $this->success(null, 'Đã xóa tài khoản nội bộ.');
    }
}
