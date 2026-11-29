<?php

namespace App\Support;

use Carbon\Carbon;
use Carbon\CarbonImmutable;

final class DashboardRange
{
    public const RANGES = ['week', 'month', 'year'];

    public const DEFAULT = 'month';

    public static function normalize(mixed $value): string
    {
        $range = is_string($value) ? strtolower(trim($value)) : self::DEFAULT;

        return in_array($range, self::RANGES, true) ? $range : self::DEFAULT;
    }

    public static function window(mixed $value = null): array
    {
        $range = self::normalize($value);
        $today = CarbonImmutable::now(StayTime::TIMEZONE)->startOfDay();

        [$start, $end, $prevStart, $prevEnd] = match ($range) {
            'week' => [
                $today->startOfWeek(Carbon::SUNDAY),
                $today->endOfWeek(Carbon::SATURDAY)->endOfDay(),
                $today->subWeek()->startOfWeek(Carbon::SUNDAY),
                $today->subWeek()->endOfWeek(Carbon::SATURDAY)->endOfDay(),
            ],
            'year' => [
                $today->startOfYear(),
                $today->endOfYear()->endOfDay(),
                $today->subYearNoOverflow()->startOfYear(),
                $today->subYearNoOverflow()->endOfYear()->endOfDay(),
            ],
            default => [
                $today->startOfMonth(),
                $today->endOfMonth()->endOfDay(),
                $today->subMonthNoOverflow()->startOfMonth(),
                $today->subMonthNoOverflow()->endOfMonth()->endOfDay(),
            ],
        };

        $days = CarbonImmutable::parse($start->toDateString())
            ->diffInDays(CarbonImmutable::parse($end->toDateString())) + 1;

        return [
            'range' => $range,
            'start' => $start->utc(),
            'end' => $end->utc(),
            'prev_start' => $prevStart->utc(),
            'prev_end' => $prevEnd->utc(),
            'prev_start_date' => $prevStart->toDateString(),
            'prev_end_date' => $prevEnd->toDateString(),
            'start_date' => $start->toDateString(),
            'end_date' => $end->toDateString(),
            'days' => $days,
        ];
    }
}
