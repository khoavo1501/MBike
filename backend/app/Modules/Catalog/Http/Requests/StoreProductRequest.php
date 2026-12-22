<?php

namespace App\Modules\Catalog\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StoreProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (! $this->filled('slug') && is_string($this->input('name'))) {
            $this->merge(['slug' => Str::slug($this->input('name'))]);
        }
    }

    public function rules(): array
    {
        return [
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'brand_id' => ['required', 'integer', 'exists:brands,id'],
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', 'unique:products,slug'],
            'description' => ['nullable', 'string'],
            'specs' => ['nullable', 'array'],
            'bike_type' => ['nullable', 'string', 'max:80'],
            'base_price' => ['required', 'integer', 'min:0'],
            'status' => ['sometimes', Rule::in(['active', 'hidden'])],
            'is_featured' => ['sometimes', 'boolean'],
            'source_url' => ['nullable', 'url', 'max:2048'],
            'variants' => ['sometimes', 'array'],
            'variants.*.sku' => ['required_with:variants', 'string', 'max:100', 'distinct', 'unique:product_variants,sku'],
            'variants.*.frame_size' => ['nullable', 'string', 'max:30'],
            'variants.*.color' => ['nullable', 'string', 'max:80'],
            'variants.*.price' => ['required_with:variants', 'integer', 'min:0'],
            'variants.*.sale_price' => ['nullable', 'integer', 'min:0', 'lte:variants.*.price'],
        ];
    }
}
