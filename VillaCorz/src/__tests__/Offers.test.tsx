import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Offers from '../assets/components/pages/Offers'
import { getAmenities } from '../services/amenityService'
import { getDashboard } from '../services/dashboardService'
import { deleteService, getServices, updateServiceStatus } from '../services/serviceService'
import type { DashboardSummary, Service } from '../services/types'

vi.mock('../services/amenityService', () => ({
    createAmenity: vi.fn(),
    deleteAmenity: vi.fn(),
    getAmenities: vi.fn(),
    updateAmenity: vi.fn(),
}))

vi.mock('../services/dashboardService', () => ({
    getDashboard: vi.fn(),
}))

vi.mock('../services/serviceService', () => ({
    deleteService: vi.fn(),
    getServices: vi.fn(),
    updateServiceStatus: vi.fn(),
}))

const services = [
    {
        id: 1,
        name: 'Villa A',
        kind: 'exclusive',
        status: 'active',
        price: '12000',
        description: 'A private villa with a pool.',
        images: [],
        pax: null,
        rating_average: '4.8',
        weekday_discount_type: null,
        weekend_discount_type: null,
    },
    {
        id: 2,
        name: 'Room B',
        kind: 'room',
        status: 'active',
        price: '4500',
        description: 'A cosy room for two.',
        images: [],
        pax: null,
        rating_average: '4.6',
        weekday_discount_type: null,
        weekend_discount_type: null,
    },
    {
        id: 3,
        name: 'Villa C',
        kind: 'exclusive',
        status: 'active',
        price: '15000',
        description: 'A hillside villa with a view.',
        images: [],
        pax: null,
        rating_average: '4.9',
        weekday_discount_type: null,
        weekend_discount_type: null,
    },
] as unknown as Service[]

const summary = {
    offer_metrics: [],
    availability: {},
} as unknown as DashboardSummary

const renderOffers = async () => {
    vi.mocked(getServices).mockResolvedValue({ data: { data: services } } as never)
    vi.mocked(getDashboard).mockResolvedValue({ data: { data: summary } } as never)
    vi.mocked(getAmenities).mockResolvedValue({ data: { data: [] } } as never)
    render(
        <MemoryRouter>
            <Offers />
        </MemoryRouter>,
    )
    return screen.findByRole('list', { name: /offer catalogue/i })
}

beforeEach(() => {
    vi.clearAllMocks()
})

const press = (element: HTMLElement) => {
    fireEvent.pointerDown(element, {
        button: 0,
        pointerId: 1,
        clientX: 10,
        timeStamp: 10,
    })
    fireEvent.pointerUp(element, {
        button: 0,
        pointerId: 1,
        clientX: 10,
        timeStamp: 20,
    })
}

it('provides an admin entry point for publishing website updates', async () => {
    await renderOffers()

    expect(screen.getByRole('button', { name: 'Post update' })).toBeInTheDocument()
})

it('opens an offer overview from its card and keeps editing inside the overview', async () => {
    const list = await renderOffers()
    const card = within(list).getByRole('listitem', { name: 'Villa A summary' })

    expect(within(card).queryByRole('button', { name: 'Edit Villa A' })).not.toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: 'View Villa A overview' }))

    const overview = await screen.findByRole('dialog', { name: 'Villa A' })
    expect(within(overview).getByText('A private villa with a pool.')).toBeInTheDocument()
    fireEvent.click(within(overview).getByRole('button', { name: 'Edit offer' }))

    const dialog = await screen.findByRole('dialog', { name: /edit offer/i })
    expect(within(dialog).getByLabelText(/offer name/i)).toHaveValue('Villa A')
})

it('archives an offer from its card', async () => {
    vi.mocked(updateServiceStatus).mockResolvedValue({ data: { data: {} } } as never)
    const list = await renderOffers()
    const card = within(list).getByRole('listitem', { name: 'Room B summary' })

    fireEvent.click(within(card).getByText('Room B actions', { selector: 'span' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Archive offer' }))

    const dialog = await screen.findByRole('dialog', { name: /archive/i })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive offer' }))

    await waitFor(() =>
        expect(updateServiceStatus).toHaveBeenCalledWith(services[1], 'inactive'),
    )
})

it('opens offer actions above the trigger when space below is limited', async () => {
    const list = await renderOffers()
    const card = within(list).getByRole('listitem', { name: 'Room B summary' })
    const summary = within(card)
        .getByText('Room B actions', { selector: 'span' })
        .closest('summary')

    if (!summary) {
        throw new Error('Offer actions trigger was not rendered.')
    }

    const menu = summary.parentElement?.querySelector<HTMLElement>(
        '[data-offer-actions-menu]',
    )

    if (!menu) {
        throw new Error('Offer actions menu was not rendered.')
    }

    vi.spyOn(summary, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, window.innerHeight - 44, 44, 44),
    )
    vi.spyOn(menu, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 192, 142),
    )

    fireEvent.click(summary)

    await waitFor(() => expect(menu).toHaveClass('bottom-full', 'mb-1'))
    expect(card).not.toHaveClass('overflow-hidden')
})

it('confirms deletion from an offer card', async () => {
    vi.mocked(deleteService).mockResolvedValue({ data: { data: {} } } as never)
    const list = await renderOffers()
    const card = within(list).getByRole('listitem', { name: 'Room B summary' })

    fireEvent.click(within(card).getByText('Room B actions', { selector: 'span' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Delete offer' }))

    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /delete permanently/i }))

    await waitFor(() => expect(deleteService).toHaveBeenCalledWith(2))
})

it('shows offer essentials without the performance panel', async () => {
    const list = await renderOffers()
    const card = within(list).getByRole('listitem', { name: 'Villa A summary' })

    expect(within(card).getByText('Active')).toBeInTheDocument()
    expect(within(card).getByText('Base price')).toBeInTheDocument()
    expect(within(card).queryByText('30-day performance')).not.toBeInTheDocument()
    expect(within(card).queryByText('Bookings')).not.toBeInTheDocument()
})

it('opens availability from the room actions menu', async () => {
    const list = await renderOffers()
    const card = within(list).getByRole('listitem', { name: 'Room B summary' })

    fireEvent.click(within(card).getByText('Room B actions', { selector: 'span' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Check availability' }))

    expect(await screen.findByRole('dialog', { name: 'Room B availability' })).toBeInTheDocument()
})

it('filters performance by status with a RubberSegment', async () => {
    await renderOffers()

    const promotion = screen.getByRole('radio', { name: /On promotion/i })
    press(promotion)

    await waitFor(() => expect(promotion).toHaveAttribute('aria-checked', 'true'))
})

it('renders a readable, full-width sort control', async () => {
    await renderOffers()

    const trigger = screen.getByRole('combobox', { name: 'Sort by' })
    const root = trigger.closest('.glide-select')

    expect(root).toHaveClass('glide-select--fill')
    expect(root).toHaveAttribute('data-size', 'lg')
    expect(root).toHaveStyle({
        '--gs-chip': '44px',
        '--gs-font': '14px',
    })
})
