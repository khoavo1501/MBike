<?php

namespace App\Modules\Account\Http\Requests;

use App\Modules\Account\Enums\RoleName;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreStaffAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'full_name' => is_string($this->full_name) ? trim($this->full_name) : $this->full_name,
            'phone' => is_string($this->phone) && trim($this->phone) !== '' ? trim($this->phone) : null,
            'role' => is_string($this->role) ? strtolower(trim($this->role)) : $this->role,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'full_name' => ['required', 'string', 'min:2', 'max:120'],
            'phone' => ['nullable', 'string', 'max:20', 'regex:/^[0-9+\-\s().]{8,20}$/'],
            'role' => ['required', 'string', Rule::in([RoleName::Manager->value, RoleName::Staff->value])],
            'manager_id' => ['nullable', 'integer', 'exists:users,id'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'full_name.required' => 'Vui lòng nhập họ và tên.',
            'role.required' => 'Vui lòng chọn vai trò.',
            'role.in' => 'Vai trò chỉ được phép là manager hoặc staff.',
            'phone.regex' => 'Số điện thoại không hợp lệ.',
            'manager_id.exists' => 'Không tìm thấy Manager được chọn.',
        ];
    }
}
