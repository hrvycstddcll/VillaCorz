<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow">
    <title>VillaCorz demo payment</title>
    <style>
        :root {
            --blue: #006dfc;
            --ink: #0f172a;
            --muted: #64748b;
            --line: #e2e8f0;
            --green: #047857;
            --green-bg: #ecfdf5;
            --amber: #b45309;
            --amber-bg: #fffbeb;
            --rose: #be123c;
            --rose-bg: #fff1f2;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            min-height: 100vh;
            padding: 28px 20px 48px;
            background: #f8fafc;
            color: var(--ink);
            font-family: "Plus Jakarta Sans", "Segoe UI", Roboto, Arial, sans-serif;
        }
        body.has-confirm-bar { padding-bottom: calc(116px + env(safe-area-inset-bottom)); }
        .shell { width: 100%; max-width: 1080px; margin: 0 auto; }
        .brand {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 20px;
            color: var(--muted);
        }
        .brand-mark {
            display: grid;
            width: 40px;
            height: 40px;
            place-items: center;
            border-radius: 12px;
            background: #eaf2ff;
            color: var(--blue);
            font-size: 13px;
            font-weight: 800;
            letter-spacing: -0.04em;
        }
        .brand-name { display: grid; gap: 2px; }
        .brand-name strong { color: var(--ink); font-size: 14px; letter-spacing: -0.02em; }
        .brand-name span { font-size: 11px; }
        .brand-context {
            margin-left: 4px;
            padding-left: 16px;
            border-left: 1px solid var(--line);
            font-size: 12px;
        }
        .close-page {
            display: inline-flex;
            min-height: 44px;
            align-items: center;
            justify-content: center;
            gap: 8px;
            margin-left: auto;
            padding: 0 14px;
            border: 1px solid var(--line);
            border-radius: 10px;
            background: #fff;
            color: #334155;
            font: inherit;
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
            transition: border-color 150ms ease, color 150ms ease, background-color 150ms ease;
        }
        .close-page:hover { border-color: #bfdbfe; background: #f8fafc; color: var(--blue); }
        .close-page:focus-visible { outline: 3px solid rgba(0, 109, 252, 0.35); outline-offset: 3px; }
        .close-fallback {
            margin: -8px 0 14px;
            padding: 10px 12px;
            border: 1px solid var(--line);
            border-radius: 10px;
            background: #fff;
            color: var(--muted);
            font-size: 12px;
            line-height: 1.5;
        }
        .card {
            background: #fff;
            border: 1px solid rgba(15, 23, 42, 0.07);
            border-radius: 22px;
            overflow: hidden;
            box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03), 0 18px 42px rgba(15, 23, 42, 0.06);
        }
        .card-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 20px;
            padding: 26px 30px;
            border-bottom: 1px solid var(--line);
        }
        .card-head p {
            margin: 0 0 7px;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.16em;
            text-transform: uppercase;
            color: var(--blue);
        }
        .card-head h1 { margin: 0; font-size: clamp(22px, 3vw, 30px); line-height: 1.2; letter-spacing: -0.04em; }
        .reference {
            min-width: 0;
            padding: 10px 14px;
            border-radius: 12px;
            background: #f8fafc;
            text-align: right;
        }
        .reference span {
            display: block;
            color: var(--muted);
            font-size: 9px;
            font-weight: 700;
            letter-spacing: 0.14em;
            text-transform: uppercase;
        }
        .reference strong {
            display: block;
            margin-top: 3px;
            overflow-wrap: anywhere;
            color: var(--ink);
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 13px;
            font-weight: 700;
        }
        .reference small { display: block; margin-top: 3px; color: var(--muted); font-size: 10px; }
        .card-body {
            display: grid;
            grid-template-columns: minmax(0, 1fr) minmax(270px, 0.72fr);
            align-items: start;
            gap: 30px;
            padding: 26px 30px 30px;
        }
        .details-column { min-width: 0; }
        .status {
            display: flex;
            gap: 11px;
            align-items: flex-start;
            padding: 12px 14px;
            border: 1px solid transparent;
            border-radius: 13px;
            font-size: 12px;
            line-height: 1.55;
            margin-bottom: 24px;
        }
        .status strong { display: block; font-size: 13px; margin-bottom: 2px; }
        .status.paid { border-color: #d1fae5; background: var(--green-bg); color: var(--green); }
        .status.pending { border-color: #fde68a; background: var(--amber-bg); color: var(--amber); }
        .status.expired { border-color: #ffe4e6; background: var(--rose-bg); color: var(--rose); }
        .status-icon {
            flex: 0 0 30px;
            width: 30px;
            height: 30px;
            border-radius: 50%;
            display: grid;
            place-items: center;
            background: rgba(255, 255, 255, 0.7);
            font-size: 16px;
            font-weight: 700;
        }
        .section-heading {
            margin: 0 0 13px;
            color: var(--ink);
            font-size: 15px;
            font-weight: 700;
            letter-spacing: -0.02em;
        }
        .dates {
            display: grid;
            grid-template-columns: minmax(0, 1fr) 24px minmax(0, 1fr);
            align-items: center;
            gap: 12px;
            padding: 16px;
            border-radius: 14px;
            background: #f8fafc;
        }
        .date-label, .detail dt {
            display: block;
            margin: 0 0 5px;
            color: var(--muted);
            font-size: 9px;
            font-weight: 700;
            letter-spacing: 0.13em;
            text-transform: uppercase;
        }
        .date-value { color: var(--ink); font-size: 13px; font-weight: 700; line-height: 1.45; }
        .date-zone { margin-top: 3px; color: var(--muted); font-size: 10px; }
        .date-arrow { color: #94a3b8; font-size: 18px; text-align: center; }
        .details {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 16px 22px;
            margin: 22px 0 26px;
        }
        .detail { min-width: 0; }
        .detail dd { margin: 0; overflow-wrap: anywhere; color: var(--ink); font-size: 13px; font-weight: 600; line-height: 1.5; }
        .room-list { margin: 0; padding: 0; list-style: none; }
        .room {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 16px;
            padding: 13px 0;
            border-top: 1px solid var(--line);
            font-size: 13px;
        }
        .room strong { display: block; color: var(--ink); }
        .room small { display: block; margin-top: 3px; color: var(--muted); font-size: 11px; }
        .room-price { flex: 0 0 auto; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
        .payment-panel {
            padding: 20px;
            border: 1px solid var(--line);
            border-radius: 16px;
            background: #fff;
        }
        .payment-label {
            margin: 0 0 8px;
            color: var(--muted);
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.15em;
            text-transform: uppercase;
        }
        .total {
            display: flex;
            align-items: flex-end;
            justify-content: space-between;
            gap: 12px;
            margin: 0 0 18px;
            padding: 0 0 18px;
            border-bottom: 1px solid var(--line);
            color: var(--muted);
            font-size: 12px;
        }
        .total strong { color: var(--blue); font-size: clamp(22px, 3vw, 28px); letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
        .payment-note {
            margin: 0 0 16px;
            padding: 13px;
            border: 1px solid #fde68a;
            border-radius: 12px;
            background: var(--amber-bg);
            color: var(--amber);
            font-size: 12px;
            line-height: 1.55;
        }
        .payment-note strong { display: block; margin-bottom: 3px; }
        .button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            min-height: 48px;
            border: 0;
            border-radius: 10px;
            background: var(--blue);
            color: #fff;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            transition: background-color 150ms ease, transform 150ms ease;
        }
        .button:hover { background: #0057c9; }
        .button:focus-visible, .back:focus-visible { outline: 3px solid rgba(0, 109, 252, 0.35); outline-offset: 3px; }
        .button:active { transform: scale(0.98); }
        .button[disabled] { background: #cbd5e1; cursor: not-allowed; }
        .note {
            margin: 12px 0 0;
            font-size: 10px;
            line-height: 1.6;
            color: var(--amber);
            text-align: left;
        }
        .confirm-bar {
            position: fixed;
            z-index: 20;
            inset: auto 0 0;
            border-top: 1px solid rgba(15, 23, 42, 0.08);
            background: rgba(255, 255, 255, 0.96);
            box-shadow: 0 -8px 28px rgba(15, 23, 42, 0.08);
            backdrop-filter: blur(12px);
        }
        .confirm-actions {
            display: flex;
            max-width: 1080px;
            align-items: center;
            justify-content: space-between;
            gap: 20px;
            margin: 0 auto;
            padding: 12px 30px calc(12px + env(safe-area-inset-bottom));
        }
        .confirm-copy strong { display: block; color: var(--ink); font-size: 12px; }
        .confirm-copy span { display: block; margin-top: 3px; color: var(--muted); font-size: 11px; }
        .confirm-bar .button { width: auto; min-width: 260px; padding: 0 24px; }
        .paid-note {
            margin: 14px 0 0;
            padding: 13px;
            border-radius: 12px;
            background: var(--green-bg);
            color: var(--green);
            font-size: 12px;
            line-height: 1.6;
        }
        .back {
            display: inline-flex;
            min-height: 44px;
            align-items: center;
            margin-top: 12px;
            color: var(--muted);
            font-size: 12px;
            font-weight: 600;
            text-decoration: none;
        }
        .back:hover { color: var(--blue); }
        @media (max-width: 720px) {
            body { padding: 20px 14px 32px; }
            body.has-confirm-bar { padding-bottom: calc(116px + env(safe-area-inset-bottom)); }
            .card-head { align-items: flex-start; flex-direction: column; padding: 22px 20px; }
            .reference { width: 100%; text-align: left; }
            .card-body { grid-template-columns: 1fr; gap: 22px; padding: 20px; }
            .confirm-actions { padding-right: 14px; padding-left: 14px; }
        }
        @media (max-width: 420px) {
            .brand-context { display: none; }
            .details { grid-template-columns: 1fr; gap: 13px; }
            .dates { grid-template-columns: minmax(0, 1fr); gap: 10px; }
            .date-arrow { display: none; }
            .confirm-actions { align-items: stretch; flex-direction: column; gap: 8px; padding-top: 10px; }
            .confirm-copy { display: none; }
            .confirm-bar .button { min-width: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
            .button, .close-page { transition: none; }
        }
    </style>
</head>
@php
    $status = $payment->status;
    $expired = $payment->isExpired();
    $isPaid = $status === 'paid';
    $isCancelled = $status === 'cancelled';
    $contactName = $booking->contact_name ?: 'Guest';
    $nights = (int) $booking->nights;
    $guests = (int) $booking->adults + (int) $booking->kids;
    $showConfirmBar = !$isPaid && !$isCancelled && !$expired;
    $payPath = '/pay/'.rawurlencode((string) request()->route('token'));
    $requestedReturnUrl = request()->query('return_url');
    if (is_string($requestedReturnUrl) && $requestedReturnUrl !== '') {
        $payPath .= '?return_url='.rawurlencode($requestedReturnUrl);
    }
@endphp
<body class="{{ $showConfirmBar ? 'has-confirm-bar' : '' }}">
    <main class="shell">
        <header class="brand">
            <span class="brand-mark" aria-hidden="true">VC</span>
            <span class="brand-name">
                <strong>Villa Corz</strong>
                <span>Beach House</span>
            </span>
            <span class="brand-context">Reservation</span>
            <button
                class="close-page"
                type="button"
                onclick="window.close(); if (!window.closed) document.getElementById('close-tab-fallback').hidden = false;"
            >
                <span aria-hidden="true">×</span>
                Close tab
            </button>
        </header>
        <p id="close-tab-fallback" class="close-fallback" role="status" aria-live="polite" hidden>
            Your browser blocked this page from closing itself. You can close this tab using your browser controls.
        </p>

        <section class="card" aria-labelledby="payment-title">
            <header class="card-head">
                <div>
                    <p>Reservation · Demo payment</p>
                    <h1 id="payment-title">{{ $isPaid ? 'Reservation confirmed' : ($isCancelled ? 'Reservation unavailable' : ($expired ? 'Payment expired' : 'Confirm your reservation')) }}</h1>
                </div>
                <div class="reference">
                    <span>Reservation reference</span>
                    <strong>{{ $booking->reference }}</strong>
                    <small>Payment {{ $payment->reference }} · {{ number_format((float) $payment->amount, 2) }} {{ $payment->currency }}</small>
                </div>
            </header>

            <div class="card-body">
                <div class="details-column">
                    @if($isPaid)
                        <div class="status paid" role="status">
                            <span class="status-icon" aria-hidden="true">✓</span>
                            <div>
                                <strong>Payment received</strong>
                                Your stay is confirmed. Confirmation details were emailed to {{ $booking->contact_email }}.
                            </div>
                        </div>
                    @elseif($isCancelled)
                        <div class="status expired" role="alert">
                            <span class="status-icon" aria-hidden="true">!</span>
                            <div>
                                <strong>Those dates were just taken</strong>
                                {{ session('payment_error') ?: 'Another guest confirmed this room before you did. You were not charged. Please go back and choose different dates.' }}
                            </div>
                        </div>
                    @elseif($expired)
                        <div class="status expired" role="alert">
                            <span class="status-icon" aria-hidden="true">!</span>
                            <div>
                                <strong>This QR code has expired</strong>
                                Please return to the booking page and generate a new reservation.
                            </div>
                        </div>
                    @else
                        <div class="status pending" role="status">
                            <span class="status-icon" aria-hidden="true">i</span>
                            <div>
                                <strong>Demo payment only</strong>
                                Your room is not reserved until you confirm below. No real money is charged.
                            </div>
                        </div>
                    @endif

                    <section aria-labelledby="stay-details-heading">
                        <h2 class="section-heading" id="stay-details-heading">Stay details</h2>
                        <div class="dates">
                            <div>
                                <span class="date-label">Check-in</span>
                                <div class="date-value">{{ \App\Support\StayTime::formatPht($booking->check_in) }}</div>
                                <div class="date-zone">Philippine time</div>
                            </div>
                            <span class="date-arrow" aria-hidden="true">→</span>
                            <div>
                                <span class="date-label">Check-out</span>
                                <div class="date-value">{{ \App\Support\StayTime::formatPht($booking->check_out) }}</div>
                                <div class="date-zone">Philippine time</div>
                            </div>
                        </div>

                        <dl class="details">
                            <div class="detail">
                                <dt>Guest</dt>
                                <dd>{{ $contactName }}</dd>
                            </div>
                            <div class="detail">
                                <dt>Stay</dt>
                                <dd>{{ $nights }} {{ $nights === 1 ? 'night' : 'nights' }} · {{ $guests }} {{ $guests === 1 ? 'guest' : 'guests' }}</dd>
                            </div>
                            <div class="detail">
                                <dt>Email</dt>
                                <dd>{{ $booking->contact_email }}</dd>
                            </div>
                            <div class="detail">
                                <dt>Payment method</dt>
                                <dd>{{ $payment->method }}</dd>
                            </div>
                        </dl>
                    </section>

                    <section aria-labelledby="accommodation-heading">
                        <h2 class="section-heading" id="accommodation-heading">Your accommodation</h2>
                        <ul class="room-list">
                            @foreach($booking->rooms as $room)
                                <li class="room">
                                    <div>
                                        <strong>{{ $room->service_name }}</strong>
                                        <small>
                                            {{ $room->adults }} adult{{ $room->adults === 1 ? '' : 's' }}@if($room->kids > 0), {{ $room->kids }} kid{{ $room->kids === 1 ? '' : 's' }}@endif
                                        </small>
                                    </div>
                                    <span class="room-price">&#8369;{{ number_format((float) $room->line_total, 2) }}</span>
                                </li>
                            @endforeach
                        </ul>
                    </section>
                </div>

                <aside class="payment-panel" aria-label="Payment summary">
                    <p class="payment-label">Payment summary</p>
                    <div class="total">
                        <span>Total amount</span>
                        <strong>&#8369;{{ number_format((float) $payment->amount, 2) }}</strong>
                    </div>

                    @if($isPaid)
                        <p class="paid-note">
                            Paid {{ $payment->paid_at?->format('M j, Y g:i A') ?? 'just now' }}.<br>
                            Show your reservation reference when you arrive.
                        </p>
                    @elseif($isCancelled)
                        <button class="button" type="button" disabled>Dates no longer available</button>
                    @elseif($expired)
                        <button class="button" type="button" disabled>QR expired</button>
                    @else
                        <div class="payment-note">
                            <strong>Demo payment only</strong>
                            This confirms your reservation for testing. No real payment is processed.
                        </div>
                    @endif

                    <a class="back" href="{{ $returnUrl }}">← Return to your booking</a>
                </aside>
            </div>
        </section>
    </main>
    @if($showConfirmBar)
        <footer class="confirm-bar">
            <div class="confirm-actions">
                <p class="confirm-copy">
                    <strong>Ready to confirm your reservation?</strong>
                    <span>Your room is reserved after confirmation. No real payment is processed.</span>
                </p>
                <form method="POST" action="{{ $payPath }}">
                    @csrf
                    <input type="hidden" name="idempotency_key" value="{{ $payment->idempotency_key }}">
                    <button class="button" type="submit">Confirm demo payment</button>
                </form>
            </div>
        </footer>
    @endif
</body>
</html>
