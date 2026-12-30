<?php

namespace App\Modules\Catalog\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProductImageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $product = $this->route('product');
        $creating = $this->isMethod('post');

        return [
            'url' => [...($creating ? ['required_without:image'] : ['sometimes', 'required']), 'prohibits:image', 'url', 'max:2048'],
            'image' => ['sometimes', 'required', 'prohibits:url', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048', 'dimensions:max_width=6000,max_height=6000'],
            'variant_id' => ['sometimes', 'nullable', 'integer', Rule::exists('product_variants', 'id')->where('product_id', $product->id)->whereNull('deleted_at')],
            'is_primary' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
        ];
    }
}
