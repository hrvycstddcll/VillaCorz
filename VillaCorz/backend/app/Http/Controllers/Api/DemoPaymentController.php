<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Services\PaymentConfirmationService;
use App\Support\PaymentAccessToken;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class DemoPaymentController extends Controller
{
    public function show(string $token): View
    {
        $payment = $this->findPayment($token);

        return view('pay.show', [
            'payment' => $payment,
            'booking' => $payment->booking,
            'returnUrl' => $this->resolvedReturnUrl($payment, request()->query('return_url'))
                ?: (string) config('app.frontend_url'),
        ]);
    }

    public function confirm(
        Request $request,
        string $token,
        PaymentConfirmationService $confirmation,
    ): RedirectResponse {
        $payment = $this->findPayment($token);

        $idempotencyKey = trim((string) $request->input('idempotency_key', ''))
            ?: $payment->idempotency_key;

        $result = $confirmation->confirm($payment, 'phone', $idempotencyKey, $request);

        $returnUrl = $this->resolvedReturnUrl($payment, $request->input('return_url'));
        $redirect = $returnUrl
            ? redirect()->to($returnUrl)
            : redirect()->route('pay.show', ['token' => $token]);

        if ($result['conflict']) {
            return $redirect->with(
                'payment_error',
                $result['message'] ?? 'Those dates are no longer available.',
            );
        }

        return $redirect;
    }

    private function resolvedReturnUrl(Payment $payment, mixed $returnUrl): ?string
    {
        $safeUrl = $this->safeReturnUrl($returnUrl, $payment);
        if ($safeUrl === null) {
            return null;
        }

        $parts = parse_url($safeUrl);
        if (! is_array($parts)) {
            return null;
        }

        parse_str((string) ($parts['query'] ?? ''), $query);
        $query['access_token'] = PaymentAccessToken::make($payment);

        $path = (string) ($parts['path'] ?? '/');
        $queryString = http_build_query($query);
        $fragment = isset($parts['fragment']) ? '#'.$parts['fragment'] : '';

        return $this->origin($parts).$path.($queryString !== '' ? '?'.$queryString : '').$fragment;
    }

    /**
     * @param  array<string, mixed>  $parts
     */
    private function origin(array $parts): string
    {
        $scheme = strtolower((string) ($parts['scheme'] ?? 'https'));
        $host = (string) ($parts['host'] ?? '');
        $port = isset($parts['port']) ? ':'.$parts['port'] : '';

        return $scheme.'://'.$host.$port;
    }

    private function safeReturnUrl(mixed $returnUrl, Payment $payment): ?string
    {
        if (! is_string($returnUrl) || $returnUrl === '') {
            return null;
        }

        $parts = parse_url($returnUrl);
        $frontendParts = parse_url((string) config('app.frontend_url'));

        if (! is_array($parts) || ! is_array($frontendParts)) {
            return null;
        }

        if (! isset($parts['scheme'], $parts['host'])
            || ! in_array(strtolower($parts['scheme']), ['http', 'https'], true)) {
            return null;
        }

        $frontendHost = strtolower((string) ($frontendParts['host'] ?? ''));
        $returnHost = strtolower($parts['host']);
        $localNetworkHost = $this->localNetworkPaymentHost($payment);

        if ($returnHost === $frontendHost && $localNetworkHost !== null) {
            $parts['host'] = $localNetworkHost;
        } elseif ($returnHost !== $frontendHost && $returnHost !== $localNetworkHost) {
            return null;
        }

        if (($parts['port'] ?? null) !== ($frontendParts['port'] ?? null)) {
            return null;
        }

        $path = (string) ($parts['path'] ?? '/');

        if (! str_starts_with($path, '/payment/') && $path !== '/bookings') {
            return null;
        }

        $query = isset($parts['query']) ? '?'.$parts['query'] : '';
        $fragment = isset($parts['fragment']) ? '#'.$parts['fragment'] : '';

        return $this->origin($parts).$path.$query.$fragment;
    }

    private function localNetworkPaymentHost(Payment $payment): ?string
    {
        if (! app()->environment('local')) {
            return null;
        }

        $frontendHost = parse_url((string) config('app.frontend_url'), PHP_URL_HOST);
        $paymentHost = parse_url($payment->publicQrUrl(), PHP_URL_HOST);

        if (! is_string($frontendHost)
            || ! $this->isLoopbackHost($frontendHost)
            || ! is_string($paymentHost)
            || ! $this->isPrivateIpv4Host($paymentHost)) {
            return null;
        }

        return strtolower($paymentHost);
    }

    private function isLoopbackHost(string $host): bool
    {
        $host = strtolower(trim($host, '[]'));

        if ($host === 'localhost' || $host === '::1') {
            return true;
        }

        $ip = filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4);

        return is_string($ip) && (int) explode('.', $ip)[0] === 127;
    }

    private function isPrivateIpv4Host(string $host): bool
    {
        $ip = filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4);
        if (! is_string($ip)) {
            return false;
        }

        [$first, $second] = array_map('intval', explode('.', $ip));

        return $first === 10
            || ($first === 172 && $second >= 16 && $second <= 31)
            || ($first === 192 && $second === 168);
    }

    private function findPayment(string $token): Payment
    {
        return Payment::query()
            ->where('qr_token_hash', hash('sha256', $token))
            ->with(['booking.rooms'])
            ->firstOrFail();
    }
}
