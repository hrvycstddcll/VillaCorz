export const getTicketVerificationUrl = (
    bookingId: string,
    origin = window.location.origin,
) => {
    const url = new URL('/reports', origin)
    url.searchParams.set('report', 'payments')
    url.searchParams.set('ticket', bookingId)
    return url.toString()
}
