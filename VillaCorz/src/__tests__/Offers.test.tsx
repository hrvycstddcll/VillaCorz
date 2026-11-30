import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Offers from '../assets/components/pages/Offers'
import { getAmenities } from '../services/amenityService'
import { getDashboard } from '../services/dashboardService'
import { getServices } from '../services/serviceService'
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
    return screen.findByRole('table', { name: /offer catalogue performance/i })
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

it('opens the edit form when an offer row is clicked', async () => {
    const table = await renderOffers()
    const villaRow = within(table).getByText('Villa A').closest('tr')

    expect(villaRow).not.toBeNull()
    fireEvent.click(villaRow as HTMLTableRowElement)

    const dialog = await screen.findByRole('dialog', { name: /edit offer/i })
    expect(within(dialog).getByLabelText(/offer name/i)).toHaveValue('Villa A')
})

it('does not open the edit form when opening the action menu', async () => {
    const table = await renderOffers()
    const actionButton = within(table).getByRole('button', {
        name: /Actions for Room B/i,
    })

    fireEvent.click(actionButton)

    const menu = screen.getByRole('menu')
    expect(within(menu).queryByRole('menuitem', { name: /edit offer/i })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
})

it('keeps the action menu open when the page scrolls', async () => {
    const table = await renderOffers()
    const actionButton = within(table).getByRole('button', {
        name: /Actions for Room B/i,
    })

    fireEvent.click(actionButton)
    const menu = screen.getByRole('menu')
    expect(menu).toBeInTheDocument()
    expect(menu.style.visibility).toBe('visible')

    fireEvent.scroll(window)

    expect(screen.getByRole('menu')).toBeInTheDocument()
})

it('filters performance by status with a RubberSegment', async () => {
    await renderOffers()

    const promotion = screen.getByRole('radio', { name: /On promotion/i })
    press(promotion)

    await waitFor(() => expect(promotion).toHaveAttribute('aria-checked', 'true'))
})

it('expands mobile offer cards to reveal 30-day metrics', async () => {
    await renderOffers()

    const list = await screen.findByRole('list', {
        name: /offer catalogue performance mobile/i,
    })
    const card = within(list).getByRole('listitem', { name: 'Villa A summary' })
    const toggle = within(card).getByRole('button', {
        name: 'Toggle details for Villa A',
    })
    const details = card.querySelector('#offer-details-1') as HTMLElement

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(within(card).getByText('Base price')).toBeInTheDocument()
    expect(within(card).getByText('Active')).toBeInTheDocument()
    expect(details).not.toBeVisible()

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(details).toBeVisible()
    expect(within(details).getByText('Bookings')).toBeInTheDocument()
    expect(within(details).getByText('Revenue')).toBeInTheDocument()
    expect(within(details).getByText('Occupancy')).toBeInTheDocument()
    expect(within(details).getByText('Rating')).toBeInTheDocument()
})
