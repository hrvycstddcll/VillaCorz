import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import HomeUpdates from '../assets/components/updates/HomeUpdates'
import { fetchPublicUpdates } from '../features/updates/api/updatesApi'

vi.mock('../features/updates/api/updatesApi', () => ({
    fetchPublicUpdates: vi.fn(),
}))

beforeEach(() => {
    vi.clearAllMocks()
})

it('shows published offers and announcements on the home page', async () => {
    vi.mocked(fetchPublicUpdates).mockResolvedValue({
        data: {
            success: true,
            data: [
                {
                    id: 1,
                    title: 'Weekend getaway',
                    category: 'offer',
                    content: 'Save on your next stay.',
                    image_url: null,
                    is_published: true,
                    published_at: '2026-12-01T10:00:00+08:00',
                    created_at: '2026-12-01T10:00:00+08:00',
                    updated_at: '2026-12-01T10:00:00+08:00',
                },
            ],
        },
    } as never)

    const { container } = render(
        <MemoryRouter>
            <HomeUpdates />
        </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Weekend getaway' })).toBeInTheDocument()
    expect(screen.queryByText('Save on your next stay.')).not.toBeInTheDocument()
    expect(container.querySelector('aside')).toHaveClass('home-update-preview')
    expect(screen.queryByText('VC')).not.toBeInTheDocument()
    const previewButton = screen.getByRole('button', {
        name: 'Read post: Weekend getaway',
    })
    expect(previewButton).toHaveClass('bg-[#0066ff]', 'text-white', 'shadow-lg')
    expect(previewButton.querySelector('.lucide-arrow-right')).not.toBeInTheDocument()

    fireEvent.click(previewButton)
    const dialog = await screen.findByRole('dialog', { name: 'Weekend getaway' })
    expect(dialog).toHaveTextContent('Save on your next stay.')
    expect(dialog).toHaveTextContent('· Public')
    expect(dialog).not.toHaveTextContent(/\uFFFD/)
    expect(screen.getByRole('link', { name: /view services/i })).toHaveAttribute(
        'href',
        '/services',
    )

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
})

it('does not render an empty updates section', async () => {
    vi.mocked(fetchPublicUpdates).mockResolvedValue({
        data: { success: true, data: [] },
    } as never)

    const { container } = render(
        <MemoryRouter>
            <HomeUpdates />
        </MemoryRouter>,
    )

    await waitFor(() => {
        expect(fetchPublicUpdates).toHaveBeenCalledTimes(1)
    })
    expect(container.querySelector('aside')).not.toBeInTheDocument()
})
