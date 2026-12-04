import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import UpdatesManager from '../assets/components/updates/UpdatesManager'
import {
    createSiteUpdate,
    fetchAdminUpdates,
} from '../features/updates/api/updatesApi'

vi.mock('../features/updates/api/updatesApi', () => ({
    createSiteUpdate: vi.fn(),
    deleteSiteUpdate: vi.fn(),
    fetchAdminUpdates: vi.fn(),
    saveSiteUpdate: vi.fn(),
    setSiteUpdatePublished: vi.fn(),
}))

beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fetchAdminUpdates).mockResolvedValue({
        data: { success: true, data: [] },
    } as never)
    vi.mocked(createSiteUpdate).mockResolvedValue({
        data: {
            success: true,
            message: 'Update published successfully.',
            data: {},
        },
    } as never)
})

it('lets an admin publish a special offer', async () => {
    render(<UpdatesManager onClose={vi.fn()} />)

    const dialog = await screen.findByRole('dialog', { name: 'Website updates' })
    expect(dialog).toHaveClass(
        'max-h-[min(calc(100dvh-var(--navbar-height,4rem)-1.5rem),48rem)]',
    )
    expect(dialog.parentElement).toHaveClass(
        'z-[2147483647]',
        'pt-[calc(var(--navbar-height,4rem)+0.75rem)]',
    )

    await screen.findByText('No posts yet. Create your first update.')
    fireEvent.change(screen.getByLabelText('Title'), {
        target: { value: 'Summer weekend offer' },
    })
    fireEvent.change(screen.getByLabelText('Post type'), {
        target: { value: 'offer' },
    })
    fireEvent.change(screen.getByLabelText('Details'), {
        target: { value: 'Save on your next stay.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Publish update' }))

    await waitFor(() => {
        expect(createSiteUpdate).toHaveBeenCalledWith({
            title: 'Summer weekend offer',
            category: 'offer',
            content: 'Save on your next stay.',
            is_published: true,
            image: null,
        })
    })
    expect(await screen.findByRole('status')).toHaveTextContent(
        'Update published successfully.',
    )
})
