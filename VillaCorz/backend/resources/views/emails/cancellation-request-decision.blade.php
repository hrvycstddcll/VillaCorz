<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Cancellation Request Update</title>
</head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,sans-serif;color:#0f172a;">
    @php($booking = $cancelRequest->booking)
    @php($status = $cancelRequest->status)
    @php($requestLabel = $cancelRequest->request_type === 'completed_refund' ? 'refund request' : 'cancellation request')
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;">
        <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;">VillaCorz</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;">{{ ucfirst($requestLabel) }} {{ $status }}</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">
            Your {{ $requestLabel }} for booking <strong>{{ $booking?->reference }}</strong> has been {{ $status }}.
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <tr><td style="padding:8px 0;color:#64748b;">Booking</td><td style="padding:8px 0;font-weight:600;">{{ $booking?->reference }}</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;">Status</td><td style="padding:8px 0;font-weight:600;">{{ ucfirst($status) }}</td></tr>
            @if($cancelRequest->refund_status)
            <tr><td style="padding:8px 0;color:#64748b;">Refund status</td><td style="padding:8px 0;font-weight:600;">{{ str_replace('_', ' ', ucfirst($cancelRequest->refund_status)) }}</td></tr>
            @endif
            @if($cancelRequest->refund_amount !== null)
            <tr><td style="padding:8px 0;color:#64748b;">Refund amount</td><td style="padding:8px 0;font-weight:600;">PHP {{ number_format((float) $cancelRequest->refund_amount, 2) }}</td></tr>
            @endif
        </table>
        @if($cancelRequest->decision_notes)
        <div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border-radius:8px;">
            <p style="margin:0 0 4px;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;">Admin note</p>
            <p style="margin:0;font-size:14px;line-height:1.6;white-space:pre-wrap;">{{ $cancelRequest->decision_notes }}</p>
        </div>
        @endif
        <p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#475569;">
            If you need help, please reply to this email or contact VillaCorz support.
        </p>
    </div>
</body>
</html>
