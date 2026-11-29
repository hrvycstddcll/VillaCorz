<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Amenity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AmenityController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => Amenity::query()
                ->orderBy('name')
                ->get(['id', 'name']),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'max:80',
                $this->uniqueNameRule(),
            ],
        ]);

        $amenity = Amenity::create([
            'name' => trim($validated['name']),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Amenity created successfully.',
            'data' => $amenity,
        ], 201);
    }

    public function update(Request $request, Amenity $amenity): JsonResponse
    {
        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'max:80',
                $this->uniqueNameRule($amenity->id),
            ],
        ]);

        $amenity->update([
            'name' => trim($validated['name']),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Amenity updated successfully.',
            'data' => $amenity,
        ]);
    }

    public function destroy(Amenity $amenity): JsonResponse
    {
        $inUse = $amenity->services()->count();

        if ($inUse > 0) {
            return response()->json([
                'success' => false,
                'message' => "Amenity is used by {$inUse} offer(s). Remove it from those offers first.",
            ], 409);
        }

        $amenity->delete();

        return response()->json([
            'success' => true,
            'message' => 'Amenity deleted successfully.',
        ]);
    }

    private function uniqueNameRule(?int $ignoreId = null): callable
    {
        return function (string $attribute, mixed $value, callable $fail) use ($ignoreId): void {
            $query = Amenity::query()
                ->whereRaw('LOWER(name) = ?', [strtolower(trim((string) $value))]);

            if ($ignoreId !== null) {
                $query->whereKeyNot($ignoreId);
            }

            if ($query->exists()) {
                $fail('The name has already been taken.');
            }
        };
    }
}
