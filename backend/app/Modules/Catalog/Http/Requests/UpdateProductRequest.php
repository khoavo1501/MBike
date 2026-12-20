<?php

namespace App\Modules\Catalog\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProductRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        $product = $this->route('product');
        $id = $product instanceof \App\Modules\Catalog\Models\Product ? $product->id : $product;

        return [
            'category_id' => ['sometimes', 'integer', 'exists:categories,id'],
            'brand_id' => ['sometimes', 'integer', 'exists:brands,id'],
            'name' => ['sometimes', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', Rule::unique('products', 'slug')->ignore($id)],
            'description' => ['nullable', 'string'], 'specs' => ['nullable', 'array'],
            'bike_type' => ['nullable', 'string', 'max:80'], 'base_price' => ['sometimes', 'integer', 'min:0'],
            'is_featured' => ['sometimes', 'boolean'], 'source_url' => ['nullable', 'url', 'max:2048'],
        ];
    }
}
