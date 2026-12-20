<?php

namespace App\Modules\Catalog\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateBrandRequest extends FormRequest
{
    public function authorize(): bool { return true; }
    public function rules(): array
    {
        $brand = $this->route('brand');
        $id = $brand instanceof \App\Modules\Catalog\Models\Brand ? $brand->id : $brand;
        return ['name' => ['sometimes', 'string', 'max:255', Rule::unique('brands', 'name')->ignore($id)], 'slug' => ['sometimes', 'string', 'max:255', Rule::unique('brands', 'slug')->ignore($id)], 'logo_url' => ['nullable', 'url', 'max:2048'], 'description' => ['nullable', 'string']];
    }
}
