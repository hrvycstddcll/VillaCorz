<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteUpdate;
use App\Services\CloudinaryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

class SiteUpdateController extends Controller
{
    public function index(): JsonResponse
    {
        $updates = SiteUpdate::query()
            ->where('is_published', true)
            ->whereNotNull('published_at')
            ->where('published_at', '<=', now())
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(1)
            ->get()
            ->map(fn (SiteUpdate $update) => $this->payload($update));

        return response()->json([
            'success' => true,
            'data' => $updates,
        ]);
    }

    public function adminIndex(): JsonResponse
    {
        $updates = SiteUpdate::query()
            ->orderByDesc('updated_at')
            ->get()
            ->map(fn (SiteUpdate $update) => $this->payload($update));

        return response()->json([
            'success' => true,
            'data' => $updates,
        ]);
    }

    public function store(Request $request, CloudinaryService $cloudinary): JsonResponse
    {
        $validated = $this->validateRequest($request);
        $image = $this->uploadImage($request, $cloudinary);
        $isPublished = (bool) ($validated['is_published'] ?? false);

        $update = DB::transaction(function () use (
            $request,
            $validated,
            $image,
            $isPublished,
        ): SiteUpdate {
            if ($isPublished) {
                $this->hideOtherPublishedUpdates();
            }

            return SiteUpdate::create([
                'created_by' => $request->user()->id,
                'title' => trim($validated['title']),
                'category' => $validated['category'],
                'content' => trim($validated['content']),
                'is_published' => $isPublished,
                'published_at' => $isPublished ? now() : null,
                ...($image ?? []),
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => $isPublished
                ? 'Update published successfully.'
                : 'Draft saved successfully.',
            'data' => $this->payload($update),
        ], 201);
    }

    public function update(
        Request $request,
        SiteUpdate $siteUpdate,
        CloudinaryService $cloudinary,
    ): JsonResponse {
        $validated = $this->validateRequest($request);
        $image = $this->uploadImage($request, $cloudinary);
        $isPublished = (bool) ($validated['is_published'] ?? false);
        $wasPublished = $siteUpdate->is_published;
        $previousImagePublicId = $siteUpdate->image_public_id;

        DB::transaction(function () use (
            $siteUpdate,
            $validated,
            $image,
            $isPublished,
            $wasPublished,
        ): void {
            if ($isPublished) {
                $this->hideOtherPublishedUpdates($siteUpdate->id);
            }

            $siteUpdate->update([
                'title' => trim($validated['title']),
                'category' => $validated['category'],
                'content' => trim($validated['content']),
                'is_published' => $isPublished,
                'published_at' => $isPublished
                    ? ($wasPublished ? $siteUpdate->published_at : now())
                    : null,
                ...($image ?? []),
            ]);
        });

        if ($image !== null && $previousImagePublicId !== null) {
            $cloudinary->destroy($previousImagePublicId);
        }

        return response()->json([
            'success' => true,
            'message' => 'Update saved successfully.',
            'data' => $this->payload($siteUpdate->refresh()),
        ]);
    }

    public function updateStatus(Request $request, SiteUpdate $siteUpdate): JsonResponse
    {
        $validated = $request->validate([
            'is_published' => ['required', 'boolean'],
        ]);
        $isPublished = (bool) $validated['is_published'];

        DB::transaction(function () use ($siteUpdate, $isPublished): void {
            if ($isPublished) {
                $this->hideOtherPublishedUpdates($siteUpdate->id);
            }

            $siteUpdate->update([
                'is_published' => $isPublished,
                'published_at' => $isPublished
                    ? ($siteUpdate->published_at ?? now())
                    : null,
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => $isPublished
                ? 'Update published successfully.'
                : 'Update hidden successfully.',
            'data' => $this->payload($siteUpdate->refresh()),
        ]);
    }

    public function destroy(SiteUpdate $siteUpdate, CloudinaryService $cloudinary): JsonResponse
    {
        $imagePublicId = $siteUpdate->image_public_id;
        $siteUpdate->delete();

        if ($imagePublicId !== null) {
            $cloudinary->destroy($imagePublicId);
        }

        return response()->json([
            'success' => true,
            'message' => 'Update deleted successfully.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateRequest(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'category' => ['required', 'string', Rule::in(['offer', 'update'])],
            'content' => ['required', 'string', 'max:5000'],
            'is_published' => ['sometimes', 'boolean'],
            'image' => ['nullable', 'image', 'max:5120'],
        ]);
    }

    /**
     * @return array{image_url: string, image_public_id: string}|array{}
     */
    private function uploadImage(Request $request, CloudinaryService $cloudinary): array
    {
        if (! $request->hasFile('image')) {
            return [];
        }

        try {
            $image = $cloudinary->upload(
                $request->file('image'),
                'villacorz/updates',
            );
        } catch (Throwable $exception) {
            report($exception);

            throw ValidationException::withMessages([
                'image' => 'Unable to upload the update image. Please try again.',
            ]);
        }

        return [
            'image_url' => $image['url'],
            'image_public_id' => $image['public_id'],
        ];
    }

    private function hideOtherPublishedUpdates(?int $exceptId = null): void
    {
        $query = SiteUpdate::query()->where('is_published', true);

        if ($exceptId !== null) {
            $query->whereKeyNot($exceptId);
        }

        $query->update([
            'is_published' => false,
            'published_at' => null,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(SiteUpdate $update): array
    {
        return [
            'id' => $update->id,
            'title' => $update->title,
            'category' => $update->category,
            'content' => $update->content,
            'image_url' => $update->image_url,
            'is_published' => $update->is_published,
            'published_at' => $update->published_at?->toIso8601String(),
            'created_at' => $update->created_at?->toIso8601String(),
            'updated_at' => $update->updated_at?->toIso8601String(),
        ];
    }
}
