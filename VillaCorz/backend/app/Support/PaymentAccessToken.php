<?php

namespace App\Support;

use App\Models\Payment;

class PaymentAccessToken
{
    public static function ttlMinutes(): int
    {
        return max(5, (int) config('payments.qr_ttl_minutes', 60));
    }

    public static function make(Payment $payment): string
    {
        $expires = now()->addMinutes(self::ttlMinutes())->getTimestamp();
        $payload = self::payload($payment, $expires);
        $signature = hash_hmac('sha256', $payload, self::key());

        return rtrim(strtr(base64_encode($payload.'|'.$signature), '+/', '-_'), '=');
    }

    public static function bookingReferenceFromToken(string $token): ?string
    {
        $parsed = self::parse($token);
        return $parsed['booking_reference'] ?? null;
    }

    /**
     * @return array{booking_reference:string,payment_reference:string,expires:int}|null
     */
    public static function parse(string $token): ?array
    {
        $decoded = base64_decode(strtr($token, '-_', '+/'), true);
        if (! is_string($decoded) || $decoded === '') {
            return null;
        }

        $parts = explode('|', $decoded);
        if (count($parts) !== 4) {
            return null;
        }

        [$bookingReference, $paymentReference, $expiresRaw, $signature] = $parts;
        if ($bookingReference === '' || $paymentReference === '' || ! ctype_digit($expiresRaw) || $signature === '') {
            return null;
        }

        $expires = (int) $expiresRaw;
        if ($expires < now()->getTimestamp()) {
            return null;
        }

        $payload = self::payloadRaw($bookingReference, $paymentReference, $expires);
        $expected = hash_hmac('sha256', $payload, self::key());
        if (! hash_equals($expected, $signature)) {
            return null;
        }

        return [
            'booking_reference' => $bookingReference,
            'payment_reference' => $paymentReference,
            'expires' => $expires,
        ];
    }

    public static function validForPayment(Payment $payment, ?string $token): bool
    {
        if (! is_string($token) || $token === '') {
            return false;
        }

        $parsed = self::parse($token);
        if ($parsed === null) {
            return false;
        }

        return hash_equals((string) $payment->booking?->reference, $parsed['booking_reference'])
            && hash_equals((string) $payment->reference, $parsed['payment_reference']);
    }

    private static function payload(Payment $payment, int $expires): string
    {
        return self::payloadRaw(
            (string) $payment->booking?->reference,
            (string) $payment->reference,
            $expires,
        );
    }

    private static function payloadRaw(string $bookingReference, string $paymentReference, int $expires): string
    {
        return $bookingReference.'|'.$paymentReference.'|'.$expires;
    }

    private static function key(): string
    {
        $key = (string) config('app.key');
        if (str_starts_with($key, 'base64:')) {
            $decoded = base64_decode(substr($key, 7), true);
            if (is_string($decoded) && $decoded !== '') {
                return $decoded;
            }
        }

        return $key;
    }
}
