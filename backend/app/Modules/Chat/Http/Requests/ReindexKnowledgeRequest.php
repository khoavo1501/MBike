<?php

namespace App\Modules\Chat\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReindexKnowledgeRequest extends FormRequest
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
            'document_id' => ['nullable', 'integer', 'exists:knowledge_documents,id'],
            'source_type' => ['nullable', 'in:product,faq,policy,manual'],
            'force' => ['sometimes', 'boolean'],
        ];
    }
}
