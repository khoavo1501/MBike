<?php

namespace App\Modules\Chat\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreKnowledgeDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255'],
            'source_type' => ['required', 'in:product,faq,policy,manual'],
            'product_id' => ['nullable', 'integer', 'required_if:source_type,product', 'exists:products,id'],
            'content' => ['required', 'string', 'min:1'],
            'status' => ['sometimes', 'in:active,archived'],
        ];
    }

    protected function prepareForValidation(): void
    {
        foreach (['title', 'content'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => trim($this->input($field))]);
            }
        }
    }
}
