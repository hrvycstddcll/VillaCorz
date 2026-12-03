<?php

namespace Database\Seeders\Concerns;

use App\Models\Service;
use App\Support\StayPolicy;
use App\Support\StayTime;
use Carbon\CarbonImmutable;

trait SeedsRealisticDemoData
{
    protected function realisticCustomers(): array
    {
        return [
            ['Maria', 'Santos', 'maria.santos@villacorz.test', '+639171234501'],
            ['Juan', 'Dela Cruz', 'juan.delacruz@villacorz.test', '+639181234502'],
            ['Ana', 'Reyes', 'ana.reyes@villacorz.test', '+639191234503'],
            ['Jose', 'Garcia', 'jose.garcia@villacorz.test', '+639201234504'],
            ['Carmen', 'Lopez', 'carmen.lopez@villacorz.test', '+639211234505'],
            ['Ricardo', 'Mendoza', 'ricardo.mendoza@villacorz.test', '+639221234506'],
            ['Lourdes', 'Aquino', 'lourdes.aquino@villacorz.test', '+639231234507'],
            ['Eduardo', 'Castillo', 'eduardo.castillo@villacorz.test', '+639241234508'],
            ['Teresa', 'Villanueva', 'teresa.villanueva@villacorz.test', '+639251234509'],
            ['Roberto', 'Fernandez', 'roberto.fernandez@villacorz.test', '+639261234510'],
            ['Isabel', 'Torres', 'isabel.torres@villacorz.test', '+639271234511'],
            ['Antonio', 'Ramos', 'antonio.ramos@villacorz.test', '+639281234512'],
        ];
    }

    protected function quoteStay(Service $service, mixed $checkIn, int $paidDays, int $guests = 2): array
    {
        $paidDays = max(1, min($paidDays, StayPolicy::maxPaidDays()));
        $windows = StayPolicy::windows($checkIn, $paidDays);
        $weekdayPrice = $this->discounted((float) $service->price, $service->weekday_discount_type, $service->weekday_discount_value);
        $weekendPrice = $this->discounted((float) ($service->weekend_price ?? $service->price), $service->weekend_discount_type, $service->weekend_discount_value);
        $pax = $service->pax !== null ? (int) $service->pax : null;
        $additionalHeads = $pax !== null ? max(0, $guests - $pax) : 0;
        $ahWeekday = max(0.0, (float) ($service->additional_head_weekday_price ?? 0));
        $ahWeekend = max(0.0, (float) ($service->additional_head_weekend_price ?? 0));
        $lineTotal = 0.0;
        $additionalHeadTotal = 0.0;
        foreach ($windows as $window) {
            $isWeekend = (bool) $window['is_weekend'];
            $dayAh = $additionalHeads * ($isWeekend ? $ahWeekend : $ahWeekday);
            $lineTotal += ($isWeekend ? $weekendPrice : $weekdayPrice) + $dayAh;
            $additionalHeadTotal += $dayAh;
        }

        return [
            'paid_days' => $paidDays,
            'weekday_price' => round($weekdayPrice, 2),
            'weekend_price' => round($weekendPrice, 2),
            'additional_heads' => $additionalHeads,
            'additional_head_weekday_price' => round($ahWeekday, 2),
            'additional_head_weekend_price' => round($ahWeekend, 2),
            'additional_head_total' => round($additionalHeadTotal, 2),
            'line_total' => round($lineTotal, 2),
        ];
    }

    protected function discounted(float $price, ?string $type, mixed $value): float
    {
        $base = max(0.0, round($price, 2));
        if (! in_array($type, ['percent', 'fixed'], true) || $value === null || $value === '' || (float) $value <= 0) {
            return $base;
        }
        $raw = $type === 'percent' ? ($base * (float) $value) / 100 : (float) $value;
        return round($base - round(min($raw, $base), 2), 2);
    }

    protected function stayCheckIn(string $date, string $time = '14:00'): CarbonImmutable
    {
        return StayTime::parseLocal($date, $time);
    }

    protected function demoRef(string $prefix, string $key): string
    {
        return $prefix.'-'.strtoupper(substr(hash('sha256', $key), 0, 12));
    }
}
