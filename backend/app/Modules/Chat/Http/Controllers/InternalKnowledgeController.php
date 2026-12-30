<?php

namespace App\Modules\Chat\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Chat\Http\Requests\ReindexKnowledgeRequest;
use App\Modules\Chat\Http\Requests\StoreKnowledgeDocumentRequest;
use App\Modules\Chat\Http\Requests\UpdateKnowledgeDocumentRequest;
use App\Modules\Chat\Http\Resources\KnowledgeDocumentResource;
use App\Modules\Chat\Http\Resources\UnansweredChatMessageResource;
use App\Modules\Chat\Models\ChatMessage;
use App\Modules\Chat\Models\KnowledgeDocument;
use App\Modules\Chat\Services\AiServiceException;
use App\Modules\Chat\Services\ChunkIndexer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\ValidationException;

class InternalKnowledgeController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'source_type' => ['nullable', 'in:product,faq,policy,manual'],
            'status' => ['nullable', 'in:active,archived'],
            'q' => ['nullable', 'string', 'max:255'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = KnowledgeDocument::query()
            ->withCount('chunks')
            ->orderByDesc('updated_at')
            ->orderByDesc('id');

        if ($request->filled('source_type')) {
            $query->where('source_type', (string) $request->input('source_type'));
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        if ($request->filled('q')) {
            $needle = '%'.mb_strtolower(trim((string) $request->input('q'))).'%';
            $query->where(function ($sub) use ($needle): void {
                $sub->whereRaw('LOWER(title) LIKE ?', [$needle])
                    ->orWhereRaw('LOWER(content) LIKE ?', [$needle]);
            });
        }

        return KnowledgeDocumentResource::collection($query->paginate($this->perPage($request)));
    }

    public function store(StoreKnowledgeDocumentRequest $request): JsonResponse
    {
        $actorId = $request->user()->id;

        $document = KnowledgeDocument::query()->create([
            ...$request->validated(),
            'status' => (string) $request->validated('status', 'active'),
            'created_by' => $actorId,
            'updated_by' => $actorId,
        ]);

        $document->loadCount('chunks');

        return (new KnowledgeDocumentResource($document))
            ->response()
            ->setStatusCode(201);
    }

    public function update(UpdateKnowledgeDocumentRequest $request, int $id): KnowledgeDocumentResource
    {
        $document = KnowledgeDocument::query()->findOrFail($id);

        $data = $request->validated();
        $data['updated_by'] = $request->user()->id;

        // Chuyển sang nguồn không gắn sản phẩm thì bỏ liên kết sản phẩm cũ.
        if ($data['source_type'] !== 'product' && ! array_key_exists('product_id', $data)) {
            $data['product_id'] = null;
        }

        $document->update($data);

        return new KnowledgeDocumentResource($document->fresh()->loadCount('chunks'));
    }

    public function destroy(int $id): JsonResponse
    {
        $document = KnowledgeDocument::query()->findOrFail($id);
        $document->delete();

        return response()->json(['message' => 'Đã xóa tài liệu tri thức.']);
    }

    public function reindex(ReindexKnowledgeRequest $request, ChunkIndexer $indexer): JsonResponse
    {
        $documentId = $request->validated('document_id');
        $sourceType = $request->validated('source_type');
        $force = (bool) $request->validated('force', true);

        if ($documentId !== null) {
            $document = KnowledgeDocument::query()->findOrFail($documentId);

            if ($document->status !== 'active') {
                throw ValidationException::withMessages([
                    'document_id' => 'Chỉ có thể reindex tài liệu đang ở trạng thái active.',
                ]);
            }

            $documents = [$document];
        } else {
            $documents = KnowledgeDocument::query()
                ->where('status', 'active')
                ->when($sourceType !== null, fn ($query) => $query->where('source_type', $sourceType))
                ->orderBy('id')
                ->get()
                ->all();
        }

        try {
            $stats = $indexer->indexMany($documents, $force);
        } catch (AiServiceException $exception) {
            return response()->json([
                'message' => 'Không thể reindex kho tri thức: '.$exception->getMessage(),
            ], 502);
        }

        return response()->json([
            'data' => [
                'documents_matched' => count($documents),
                ...$stats,
            ],
        ]);
    }

    public function unanswered(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'feedback' => ['nullable', 'in:helpful,unhelpful'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = ChatMessage::query()
            ->select('chat_messages.*')
            ->selectRaw(
                '(SELECT q.content FROM chat_messages q
                  WHERE q.session_id = chat_messages.session_id
                    AND q.sender_type = ?
                    AND q.id < chat_messages.id
                  ORDER BY q.id DESC LIMIT 1) AS question',
                ['user'],
            )
            ->where('chat_messages.sender_type', 'bot')
            ->where(function ($sub): void {
                $sub->where('chat_messages.is_unanswered', true)
                    ->orWhere('chat_messages.feedback', 'unhelpful');
            });

        if ($request->filled('feedback')) {
            $query->where('chat_messages.feedback', (string) $request->input('feedback'));
        }

        $messages = $query
            ->orderByDesc('chat_messages.id')
            ->paginate($this->perPage($request));

        return UnansweredChatMessageResource::collection($messages);
    }

    private function perPage(Request $request): int
    {
        return max(1, min(100, (int) $request->integer('per_page', 20)));
    }
}
