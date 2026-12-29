<?php

namespace App\Modules\Order\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->receiver_phone)) {
            $this->merge(['receiver_phone' => trim($this->receiver_phone)]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'address_id' => [
                'sometimes',
                'required',
                'integer',
                Rule::exists('addresses', 'id')->where('user_id', $this->user()?->id),
            ],
            'receiver_phone' => ['sometimes', 'required', 'string', 'max:20', 'regex:/^[0-9+\-\s().]{8,20}$/'],
            'payment_method' => ['sometimes', 'required', 'string', Rule::in(['cod', 'stripe'])],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if (! $this->hasAny(['address_id', 'receiver_phone', 'payment_method'])) {
                $validator->errors()->add('order', 'Cần cung cấp ít nhất một thông tin muốn cập nhật.');
            }
        }];
    }
}
