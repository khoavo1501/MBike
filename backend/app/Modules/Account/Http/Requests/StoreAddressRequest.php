<?php

namespace App\Modules\Account\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreAddressRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'receiver_name' => is_string($this->receiver_name) ? trim($this->receiver_name) : $this->receiver_name,
            'receiver_phone' => is_string($this->receiver_phone) ? trim($this->receiver_phone) : $this->receiver_phone,
            'province' => is_string($this->province) ? trim($this->province) : $this->province,
            'district' => is_string($this->district) ? trim($this->district) : $this->district,
            'ward' => is_string($this->ward) ? trim($this->ward) : $this->ward,
            'street' => is_string($this->street) ? trim($this->street) : $this->street,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'receiver_name' => ['required', 'string', 'min:2', 'max:120'],
            'receiver_phone' => ['required', 'string', 'max:20', 'regex:/^[0-9+\-\s().]{8,20}$/'],
            'province' => ['required', 'string', 'max:100'],
            'district' => ['required', 'string', 'max:100'],
            'ward' => ['required', 'string', 'max:100'],
            'street' => ['required', 'string', 'max:255'],
            'is_default' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'receiver_name.required' => 'Vui lòng nhập tên người nhận.',
            'receiver_phone.required' => 'Vui lòng nhập số điện thoại người nhận.',
            'receiver_phone.regex' => 'Số điện thoại người nhận không hợp lệ.',
            'province.required' => 'Vui lòng nhập tỉnh/thành phố.',
            'district.required' => 'Vui lòng nhập quận/huyện.',
            'ward.required' => 'Vui lòng nhập phường/xã.',
            'street.required' => 'Vui lòng nhập địa chỉ cụ thể.',
        ];
    }
}
