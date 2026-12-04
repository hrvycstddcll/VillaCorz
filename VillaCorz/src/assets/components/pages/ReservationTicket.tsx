import { useRef, useState, type ReactNode } from 'react'
import { CalendarDays, CheckCircle2, Download, LoaderCircle, MapPin } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { getTicketVerificationUrl } from '../../../services/ticketService'

type ReservationTicketProps = {
    bookingId: string
    guestName: string
    checkIn: string
    checkOut: string
    accommodation: string
    amount: string
}

const formatDate = (value: string) =>
    new Intl.DateTimeFormat('en-PH', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'Asia/Manila',
    }).format(new Date(value))

const roundedRect = (
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
) => {
    context.beginPath()
    context.moveTo(x + radius, y)
    context.lineTo(x + width - radius, y)
    context.arcTo(x + width, y, x + width, y + radius, radius)
    context.lineTo(x + width, y + height - radius)
    context.arcTo(x + width, y + height, x + width - radius, y + height, radius)
    context.lineTo(x + radius, y + height)
    context.arcTo(x, y + height, x, y + height - radius, radius)
    context.lineTo(x, y + radius)
    context.arcTo(x, y, x + radius, y, radius)
    context.closePath()
}

const drawLabel = (
    context: CanvasRenderingContext2D,
    label: string,
    value: string,
    x: number,
    y: number,
    valueSize = 30,
) => {
    context.fillStyle = '#64748b'
    context.font = '600 16px Arial, sans-serif'
    context.fillText(label.toUpperCase(), x, y)
    context.fillStyle = '#172b3a'
    context.font = `700 ${valueSize}px Arial, sans-serif`
    context.fillText(value, x, y + valueSize + 12, 850)
}

const loadQrImage = (svg: SVGSVGElement) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error('The ticket QR code could not be prepared.'))
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
            new XMLSerializer().serializeToString(svg),
        )}`
    })

const createTicketPng = async (
    qrSvg: SVGSVGElement,
    ticket: ReservationTicketProps,
) => {
    const qrImage = await loadQrImage(qrSvg)
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 900

    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your browser could not prepare the ticket image.')

    context.fillStyle = '#f1f5f9'
    context.fillRect(0, 0, canvas.width, canvas.height)
    roundedRect(context, 28, 28, 1544, 844, 32)
    context.save()
    context.clip()

    context.fillStyle = '#ffffff'
    context.fillRect(28, 28, 1544, 844)
    context.fillStyle = '#edf4ff'
    context.fillRect(1080, 28, 492, 844)
    context.fillStyle = '#006dfc'
    context.fillRect(28, 28, 1052, 150)

    context.fillStyle = '#ffffff'
    context.font = '700 38px Arial, sans-serif'
    context.fillText('Villa Corz', 80, 94)
    context.font = '500 19px Arial, sans-serif'
    context.fillText('RESERVATION PASS', 80, 132)

    context.fillStyle = '#ffffff'
    context.font = '700 22px Arial, sans-serif'
    context.textAlign = 'right'
    context.fillText('PAYMENT CONFIRMED', 1018, 108)
    context.textAlign = 'left'

    drawLabel(context, 'Ticket holder', ticket.guestName || 'Guest', 80, 244, 36)
    drawLabel(context, 'Check-in', formatDate(ticket.checkIn), 80, 382, 27)
    drawLabel(context, 'Check-out', formatDate(ticket.checkOut), 560, 382, 27)
    drawLabel(context, 'Accommodation', ticket.accommodation || 'Villa Corz stay', 80, 520, 27)

    context.setLineDash([8, 12])
    context.strokeStyle = '#cbd5e1'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(80, 690)
    context.lineTo(1025, 690)
    context.stroke()
    context.setLineDash([])

    context.fillStyle = '#64748b'
    context.font = '600 16px Arial, sans-serif'
    context.fillText('BOOKING REFERENCE', 80, 752)
    context.fillStyle = '#172b3a'
    context.font = '700 28px Arial, sans-serif'
    context.fillText(ticket.bookingId, 80, 802)
    context.textAlign = 'right'
    context.fillStyle = '#64748b'
    context.font = '600 16px Arial, sans-serif'
    context.fillText('TOTAL PAID', 1020, 752)
    context.fillStyle = '#006dfc'
    context.font = '700 31px Arial, sans-serif'
    context.fillText(ticket.amount, 1020, 802)
    context.textAlign = 'left'

    context.fillStyle = '#0058c9'
    context.font = '700 19px Arial, sans-serif'
    context.textAlign = 'center'
    context.fillText('SCAN TO VERIFY', 1326, 132)
    context.fillStyle = '#ffffff'
    roundedRect(context, 1196, 180, 260, 260, 20)
    context.fill()
    context.drawImage(qrImage, 1214, 198, 224, 224)
    context.fillStyle = '#172b3a'
    context.font = '700 23px Arial, sans-serif'
    context.fillText(ticket.bookingId, 1326, 502)
    context.fillStyle = '#15803d'
    roundedRect(context, 1194, 540, 264, 52, 26)
    context.fill()
    context.fillStyle = '#ffffff'
    context.font = '700 17px Arial, sans-serif'
    context.fillText('VALID RESERVATION', 1326, 574)
    context.fillStyle = '#475569'
    context.font = '500 17px Arial, sans-serif'
    context.fillText('Present this pass at check-in', 1326, 640)
    context.textAlign = 'left'
    context.restore()

    return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob)
            else reject(new Error('Your browser could not save the ticket image.'))
        }, 'image/png')
    })
}

const ReservationTicket = ({
    bookingId,
    guestName,
    checkIn,
    checkOut,
    accommodation,
    amount,
}: ReservationTicketProps) => {
    const ticketRef = useRef<HTMLElement>(null)
    const [downloading, setDownloading] = useState(false)
    const [downloadError, setDownloadError] = useState('')
    const [downloaded, setDownloaded] = useState(false)
    const verifyUrl = getTicketVerificationUrl(bookingId)

    const handleDownload = async () => {
        if (downloading) return

        setDownloading(true)
        setDownloaded(false)
        setDownloadError('')

        try {
            const qrSvg = ticketRef.current?.querySelector('svg')
            if (!qrSvg) throw new Error('The ticket QR code is not ready yet.')

            const blob = await createTicketPng(qrSvg, {
                bookingId,
                guestName,
                checkIn,
                checkOut,
                accommodation,
                amount,
            })
            const url = URL.createObjectURL(blob)
            const anchor = document.createElement('a')
            anchor.href = url
            anchor.download = `VillaCorz-${bookingId}.png`
            document.body.appendChild(anchor)
            anchor.click()
            anchor.remove()
            window.setTimeout(() => URL.revokeObjectURL(url), 1000)
            setDownloaded(true)
        } catch (error) {
            setDownloadError(
                error instanceof Error
                    ? error.message
                    : 'Unable to save the ticket image. Please try again.',
            )
        } finally {
            setDownloading(false)
        }
    }

    return (
        <section aria-labelledby="reservation-ticket-title" className="mt-5">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                    <p className="font-jakarta text-[10px] font-semibold uppercase tracking-[0.16em] text-[#006dfc]">
                        Villa Corz · Reservation pass
                    </p>
                    <h2
                        id="reservation-ticket-title"
                        className="mt-1 font-jakarta-serif text-2xl font-semibold tracking-tight text-slate-950"
                    >
                        Your stay at Villa Corz
                    </h2>
                </div>
                <button
                    type="button"
                    onClick={() => void handleDownload()}
                    disabled={downloading}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 font-jakarta text-sm font-semibold text-slate-700 transition-colors hover:border-[#006dfc]/40 hover:text-[#006dfc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] disabled:cursor-wait disabled:opacity-70"
                >
                    {downloading ? (
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                        <Download className="size-4" aria-hidden="true" />
                    )}
                    {downloading ? 'Preparing pass…' : 'Save pass as PNG'}
                </button>
            </div>

            <article
                ref={ticketRef}
                aria-label="Villa Corz reservation pass"
                className="grid overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] md:grid-cols-[minmax(0,1fr)_minmax(17rem,0.72fr)]"
            >
                <div className="min-w-0 p-5 sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0">
                            <p className="font-jakarta text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                                Reservation for
                            </p>
                            <p className="mt-1 break-words font-jakarta-serif text-2xl font-semibold tracking-tight text-slate-950">
                                {guestName || 'Guest'}
                            </p>
                        </div>
                        <span className="inline-flex min-h-9 items-center gap-2 rounded-full bg-emerald-50 px-3 font-jakarta text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="size-4" aria-hidden="true" />
                            Confirmed
                        </span>
                    </div>

                    <div className="mt-6 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
                        <TicketField
                            label="Check-in"
                            value={formatDate(checkIn)}
                            icon={<CalendarDays className="size-4 text-[#006dfc]" aria-hidden="true" />}
                        />
                        <TicketField
                            label="Check-out"
                            value={formatDate(checkOut)}
                            icon={<CalendarDays className="size-4 text-[#006dfc]" aria-hidden="true" />}
                        />
                    </div>

                    <div className="mt-5 flex min-w-0 items-start gap-3">
                        <MapPin className="mt-0.5 size-4 shrink-0 text-[#006dfc]" aria-hidden="true" />
                        <TicketField
                            label="Accommodation"
                            value={accommodation || 'Villa Corz stay'}
                        />
                    </div>

                    <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-t border-slate-200 pt-4">
                        <TicketField label="Booking reference" value={bookingId} mono />
                        <TicketField label="Total paid" value={amount} accent />
                    </div>
                </div>

                <div className="flex min-w-0 flex-col items-center justify-center border-t border-slate-200 bg-slate-50 px-5 py-6 text-center md:border-l md:border-t-0">
                    <p className="font-jakarta text-sm font-semibold text-slate-900">
                        Verify your stay
                    </p>
                    <p className="mt-1 max-w-xs font-jakarta text-xs leading-5 text-slate-500">
                        Show this code to the Villa Corz team when you arrive.
                    </p>
                    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3">
                        <QRCodeSVG
                            role="img"
                            aria-label="Ticket verification QR code"
                            value={verifyUrl}
                            size={176}
                            level="Q"
                            marginSize={3}
                        />
                    </div>
                    <p className="mt-3 break-all font-mono text-sm font-bold tabular-nums text-slate-900">
                        {bookingId}
                    </p>
                </div>
            </article>

            {downloadError && (
                <p role="alert" className="mt-3 text-sm text-rose-700">
                    {downloadError}
                </p>
            )}
            {downloaded && (
                <p role="status" className="mt-3 text-sm text-emerald-700">
                    Reservation pass downloaded.
                </p>
            )}
        </section>
    )
}

const TicketField = ({
    label,
    value,
    mono = false,
    accent = false,
    icon,
}: {
    label: string
    value: string
    mono?: boolean
    accent?: boolean
    icon?: ReactNode
}) => (
    <div className="min-w-0">
        <div className="flex items-center gap-1.5">
            {icon}
            <p className="font-jakarta text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                {label}
            </p>
        </div>
        <p
            className={`mt-1 break-words font-jakarta text-base font-bold leading-6 ${
                mono ? 'font-mono text-sm tabular-nums' : ''
            } ${accent ? 'text-[#006dfc]' : 'text-slate-900'}`}
        >
            {value}
        </p>
    </div>
)

export default ReservationTicket
