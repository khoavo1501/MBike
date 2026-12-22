<?php

namespace App\Modules\Catalog\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

class StoreBrandRequest extends FormRequest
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
        return ['name' => ['required', 'string', 'max:255', 'unique:brands,name'], 'slug' => ['required', 'string', 'max:255', 'unique:brands,slug'], 'logo_url' => ['nullable', 'url', 'max:2048'], 'description' => ['nullable', 'string']];
    }
}
