import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import Contact from '../assets/components/pages/Contact'

const apiPost = vi.hoisted(() => vi.fn())

vi.mock('../services/api', () => ({
    default: { post: apiPost },
}))

vi.mock('../assets/components/ui/CssComponents/PixelCard', () => ({
    default: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}))

vi.mock('../assets/components/ui/CssComponents/WarpText', () => ({
    default: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}))

vi.mock('react-leaflet', () => ({
    MapContainer: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    TileLayer: () => null,
    CircleMarker: () => null,
    Popup: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Polyline: () => null,
    useMap: () => ({ fitBounds: vi.fn(), setView: vi.fn() }),
}))

vi.mock('gsap', () => {
    const tween = { kill: vi.fn() }
    return {
        default: {
            registerPlugin: vi.fn(),
            matchMedia: () => ({ add: vi.fn(), revert: vi.fn() }),
            from: () => tween,
            fromTo: () => tween,
        },
    }
})

vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: {} }))
vi.mock('gsap/SplitText', () => ({ SplitText: { create: vi.fn() } }))

const axiosError = (data: unknown) =>
    Object.assign(new Error('API error'), {
        isAxiosError: true,
        response: { data },
    })

const fillForm = () => {
    fireEvent.change(screen.getByLabelText(/full name/i), {
        target: { value: 'Juan Dela Cruz' },
    })
    fireEvent.change(screen.getByLabelText(/email address/i), {
        target: { value: 'juan@example.com' },
    })
    fireEvent.change(screen.getByLabelText(/^message$/i), {
        target: { value: 'Do you have rooms available next weekend?' },
    })
}

describe('Contact form', () => {
    beforeEach(() => {
        apiPost.mockReset()
    })

    it('submits the message and shows success feedback', async () => {
        apiPost.mockResolvedValue({ data: { message: 'Message sent.' } })
        render(<Contact />)

        fillForm()
        fireEvent.click(screen.getByRole('button', { name: /send message/i }))

        await waitFor(() => {
            expect(apiPost).toHaveBeenCalledWith('/contact', {
                name: 'Juan Dela Cruz',
                email: 'juan@example.com',
                message: 'Do you have rooms available next weekend?',
            })
        })
        expect(await screen.findByRole('status')).toHaveTextContent('Message sent.')
        expect(screen.getByLabelText(/full name/i)).toHaveValue('')
    })

    it('shows backend validation errors', async () => {
        apiPost.mockRejectedValue(
            axiosError({ errors: { email: ['Please enter a valid email.'] } }),
        )
        render(<Contact />)

        fillForm()
        fireEvent.click(screen.getByRole('button', { name: /send message/i }))

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Please enter a valid email.',
        )
    })

    it('disables the submit button while sending', async () => {
        apiPost.mockReturnValue(new Promise(() => {}))
        render(<Contact />)

        fillForm()
        fireEvent.click(screen.getByRole('button', { name: /send message/i }))

        const submitButton = screen.getByRole('button', {
            name: /sending message/i,
        })
        expect(submitButton).toBeDisabled()
    })
})
