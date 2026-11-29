<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Activity;
use App\Services\CloudinaryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Throwable;

class ActivityController extends Controller
{
    /**
     * Public catalog used by the customer add-ons step. Only enabled
     * activities are exposed.
     */
    public function index(): JsonResponse
    {
        $activities = Activity::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'description', 'price', 'image_url', 'is_active'])
            ->map(fn (Activity $activity) => $this->payload($activity));

        return response()->json([
            'success' => true,
            'data' => $activities,
        ]);
    }

    /** Admin list, including disabled activities. */
    public function adminIndex(): JsonResponse
    {
        $activities = Activity::query()
            ->orderBy('name')
            ->get()
            ->map(fn (Activity $activity) => $this->payload($activity));

        return response()->json([
            'success' => true,
            'data' => $activities,
        ]);
    }

    public function store(Request $request, CloudinaryService $cloudinary): JsonResponse
    {
        $validated = $this->validateRequest($request);

        $image = $this->uploadImage($request, $cloudinary, null);

        $activity = Activity::create([
            'name' => trim($validated['name']),
            'description' => $validated['description'] ?? null,
            'price' => $validated['price'],
            'image_url' => $image['url'] ?? null,
            'image_public_id' => $image['public_id'] ?? null,
            'is_active' => $request->has('is_active')
                ? $request->boolean('is_active')
                : true,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Activity created successfully.',
            'data' => $this->payload($activity),
        ], 201);
    }

    public function update(
        Request $request,
        Activity $activity,
        CloudinaryService $cloudinary,
    ): JsonResponse {
        $validated = $this->validateRequest($request, $activity->id);

        $image = $this->uploadImage($request, $cloudinary, $activity);

        $activity->update([
            'name' => trim($validated['name']),
            'description' => $validated['description'] ?? null,
            'price' => $validated['price'],
            'is_active' => $request->has('is_active')
                ? $request->boolean('is_active')
                : $activity->is_active,
        ] + ($image !== null ? [
            'image_url' => $image['url'],
            'image_public_id' => $image['public_id'],
        ] : []));

        return response()->json([
            'success' => true,
            'message' => 'Activity updated successfully.',
            'data' => $this->payload($activity->refresh()),
        ]);
    }

    public function updateStatus(Request $request, Activity $activity): JsonResponse
    {
        $validated = $request->validate([
            'is_active' => ['required', 'boolean'],
        ]);

        $activity->update(['is_active' => (bool) $validated['is_active']]);

        return response()->json([
            'success' => true,
            'message' => $activity->is_active
                ? 'Activity enabled. It is now visible to customers.'
                : 'Activity disabled. It is hidden from customers.',
            'data' => $this->payload($activity),
        ]);
    }

    public function destroy(Activity $activity, CloudinaryService $cloudinary): JsonResponse
    {
        if ($activity->image_public_id !== null) {
            $cloudinary->destroy($activity->image_public_id);
        }

        $activity->delete();

        return response()->json([
            'success' => true,
            'message' => 'Activity deleted successfully.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateRequest(Request $request, ?int $ignoreId = null): array
    {
        return $request->validate([
            'name' => [
                'required',
                'string',
                'max:120',
                $this->uniqueNameRule($ignoreId),
            ],
            'description' => ['nullable', 'string', 'max:2000'],
            'price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'image' => ['nullable', 'image', 'max:5120'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
    }

    private function uniqueNameRule(?int $ignoreId = null): callable
    {
        return function (string $attribute, mixed $value, callable $fail) use ($ignoreId): void {
            $query = Activity::query()
                ->whereRaw('LOWER(name) = ?', [strtolower(trim((string) $value))]);

            if ($ignoreId !== null) {
                $query->whereKeyNot($ignoreId);
            }

            if ($query->exists()) {
                $fail('The name has already been taken.');
            }
        };
    }

    /**
     * @return array{url: string, public_id: string}|null
     */
    private function uploadImage(
        Request $request,
        CloudinaryService $cloudinary,
        ?Activity $activity = null,
    ): ?array {
        if (! $request->hasFile('image')) {
            return null;
        }

        try {
            $uploaded = $cloudinary->upload(
                $request->file('image'),
                'villacorz/activities',
            );
        } catch (Throwable $exception) {
            report($exception);

            throw ValidationException::withMessages([
                'image' => 'Unable to upload the activity image. Please try again.',
            ]);
        }

        if ($activity !== null && $activity->image_public_id !== null) {
            $cloudinary->destroy($activity->image_public_id);
        }

        return $uploaded;
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(Activity $activity): array
    {
        return [
            'id' => $activity->id,
            'name' => $activity->name,
            'description' => $activity->description,
            'price' => (float) $activity->price,
            'image_url' => $activity->image_url,
            'is_active' => (bool) $activity->is_active,
            'created_at' => $activity->created_at?->toIso8601String(),
            'updated_at' => $activity->updated_at?->toIso8601String(),
        ];
    }
}
