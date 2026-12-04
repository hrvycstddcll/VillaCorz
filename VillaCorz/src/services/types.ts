export type UserPhoneNumber = {
    id: number
    phone_number: string
    is_primary: boolean
    verified_at: string | null
}

export type User = {
    id: number
    firstname: string
    lastname: string
    email: string
    phone_number?: string | null
    phone_numbers?: UserPhoneNumber[]
    role: string
}

export type CustomerNotification = {
    id: string
    data: {
        title: string
        message: string
        type: string
        reference: string | null
        action_url: string
    }
    read_at: string | null
    created_at: string | null
}

export type ServiceStatus = 'active' | 'inactive'

export type ServiceKind = 'room' | 'exclusive'

export type ServiceDiscountType = 'percent' | 'fixed'

export type ServiceImage = {
    id: number
    service_id: number
    image_url: string
    public_id: string
    is_primary: boolean
    sort_order: number
    created_at: string
    updated_at: string
}

export type ServiceReviewImage = {
    id: number
    url: string
    sort_order: number
}

export type ServiceReview = {
    id: number
    service_id: number
    user_id: number | null
    rating: number
    title: string | null
    comment: string | null
    status: string
    verified: boolean
    author: string
    created_at: string | null
    images: ServiceReviewImage[]
}

export type Amenity = {
    id: number
    name: string
}

export type AmenityPayload = {
    name: string
}

export type Activity = {
    id: number
    name: string
    description: string | null
    price: string | number
    image_url: string | null
    is_active: boolean
    created_at?: string
    updated_at?: string
}

export type ActivityPayload = {
    name: string
    description: string
    price: string | number
    is_active?: boolean
    image?: File | null
}

export type SelectedAddOn = {
    activity_id: number
    name: string
    price: number
    image_url: string | null
    quantity: number
}

export type BookingAddOn = {
    id: number
    activity_id: number | null
    name: string
    image_url: string | null
    unit_price: string
    quantity: number
    line_total: string
}

export type Service = {
    id: number
    created_by: number | null
    kind: ServiceKind
    name: string
    description: string | null
    price: string | number
    weekend_price: string | number | null
    additional_head_weekday_price: string | number | null
    additional_head_weekend_price: string | number | null
    weekday_discount_type: ServiceDiscountType | null
    weekday_discount_value: string | number | null
    weekend_discount_type: ServiceDiscountType | null
    weekend_discount_value: string | number | null
    pax: number | null
    features: string[] | null
    amenities: string[] | null
    amenity_items?: Amenity[]
    status: ServiceStatus
    images: ServiceImage[]
    rating_average: number | string | null
    reviews_count: number
    created_at: string
    updated_at: string
}

export type ApiEnvelope<T> = {
    success: boolean
    message?: string
    data: T
}

export type BookingStatus = 'pending_payment' | 'confirmed' | 'expired' | 'cancelled'

export type BookingRoom = {
    service_id: number | null
    name: string
    kind: 'room' | 'exclusive'
    adults: number
    kids: number
    additional_heads: number
    weekday_price: string
    weekend_price: string
    additional_head_weekday_price: string
    additional_head_weekend_price: string
    additional_head_total: string
    line_total: string
    description: string | null
    image_url: string | null
}

export type BookingPayment = {
    reference: string
    provider: string
    method: string
    amount: string
    refunded_amount?: string
    refundable_amount?: string
    currency: string
    status: 'pending' | 'paid' | 'expired' | 'cancelled' | 'refund_pending' | 'refunded'
    qr_url: string
    qr_expires_at: string | null
    paid_at: string | null
    last_refunded_at?: string | null
    is_expired: boolean
}

export type CancellationRequest = {
    id: number
    request_type: CancellationRequestType
    status: 'pending' | 'approved' | 'rejected'
    reason: string
    requested_at: string | null
    decision_notes?: string | null
    reviewed_at?: string | null
    refund_status?: 'not_applicable' | 'refund_pending' | 'refunded' | null
    refund_amount?: string | null
    refund_method?: string | null
    refund_processed_at?: string | null
}

export type CancellationRequestType =
    | 'emergency_cancellation'
    | 'completed_refund'

export type Booking = {
    reference: string
    status: BookingStatus
    lifecycle: 'pending' | 'expired' | 'cancelled' | 'booked' | 'completed'
    completed_at: string | null
    check_in: string
    check_out: string
    paid_days?: number
    nights: number
    adults: number
    kids: number
    subtotal: string
    total: string
    currency: string
    payment_method: string | null
    confirmed_at: string | null
    confirmation_email_sent_at: string | null
    contact: {
        name: string
        email: string
        phone: string | null
    }
    rooms: BookingRoom[]
    add_ons?: BookingAddOn[]
    payment: BookingPayment | null
    cancellation_request: CancellationRequest | null
    created_at: string
}

export type DashboardMetrics = {
    revenue: number
    paid_count: number
    check_ins: number
    new_bookings: number
    new_users: number
    website_visits: number
    cancelled_bookings: number
    expired_payments: number
    pending_payments: number
    conversion_rate: number
    churn_rate: number
    dropoff_rate: number
}

export type DashboardSeriesPoint = {
    date: string
    bookings: number
    revenue: number
    visits: number
}

export type DashboardRecentBooking = {
    reference: string
    guest: string
    email: string
    stay: string[]
    status: string
    lifecycle: string
    total: number
    currency: string
    payment_status: string | null
    refunded_amount?: string | number | null
    created_at: string | null
    check_in: string | null
    check_out: string | null
}

export type DashboardComparison = {
    revenue: { current: number; previous: number; delta: number; percent: number | null }
    check_ins: { current: number; previous: number; delta: number; percent: number | null }
    new_bookings: { current: number; previous: number; delta: number; percent: number | null }
    new_users: { current: number; previous: number; delta: number; percent: number | null }
    website_visits: { current: number; previous: number; delta: number; percent: number | null }
    conversion_rate: { current: number; previous: number; delta: number; percent: number | null }
    churn_rate: { current: number; previous: number; delta: number; percent: number | null }
    dropoff_rate: { current: number; previous: number; delta: number; percent: number | null }
}

export type DashboardTopService = {
    service_id: number
    name: string
    bookings: number
    revenue: number
}

export type DashboardRange = 'week' | 'month' | 'year'

export type DashboardSummary = {
    range: DashboardRange
    start: string
    end: string
    metrics: DashboardMetrics
    comparison: DashboardComparison
    series: DashboardSeriesPoint[]
    top_services: DashboardTopService[]
    recent_bookings: DashboardRecentBooking[]
    action_center: {
        pending_cancellations: number
        unpublished_reviews: number
        expired_payments: number
        contact_messages: number
    }
    revenue_by_weekday: number[]
    offer_metrics: Array<{
        service_id: number
        name: string
        bookings: number
        revenue: number
        occupancy: number
        rating: number
    }>
    availability: Record<
        string,
        Array<{ check_in: string; check_out: string; paid_days?: number }>
    >
    operational: {
        occupancy: number
        adr: number
        revpar: number
        booked_forward_revenue: number
    }
    funnel: {
        visits: number
        bookings: number
        paid: number
        dropoff_total: number
        steps: Array<{
            key: string
            label: string
            count: number
            dropoff: number | null
            dropoff_rate: number | null
        }>
    }
    dropoff_reasons: Array<{
        key: string
        label: string
        count: number
        share: number
    }>
    demand_forecast: {
        model: 'sarimax' | 'weekday_seasonal_naive' | 'fallback'
        forecast_preset?: string
        forecast_window?: {
            start: string
            end: string
        }
        forecast: Array<{
            date: string
            label: string
            expected_room_nights: number
            expected_occupancy: number
            factor: number
            is_weekend: boolean
            is_long_weekend: boolean
            season: 'dry' | 'rainy'
            holiday: string | null
        }>
        monthly_forecast: Array<{
            date: string
            label: string
            days: number
            expected_room_nights: number
            expected_occupancy: number
        }>
        holiday_days: number
        long_weekend_days: number
        average_forecast_occupancy: number
        expected_room_nights: number
        peak_day: {
            date: string
            label: string
            expected_occupancy: number
        } | null
        accuracy: {
            window_days: number
            model: string
            folds: number
            mae: number
            mape: number | null
            wape?: number | null
            baseline_model: string
            baseline_mae: number
            baseline_wape: number | null
            points: Array<{
                date: string
                label: string
                actual_room_nights: number
                predicted_room_nights: number
                baseline_room_nights: number
            }>
        } | null
        factors: Array<{
            key: string
            label: string
            impact: string
        }>
    }
    room_recommendations: Array<{
        service_id: number
        name: string
        current_price: number
        suggested_price: number
        change_percent: number
        direction: 'increase' | 'decrease' | 'hold'
        confidence: 'low' | 'medium' | 'high'
        current_occupancy: number
        forward_occupancy: number
        demand_score: number
        reasons: string[]
    }>
}

export type DashboardForecastResult = Pick<
    DashboardSummary,
    'demand_forecast' | 'room_recommendations'
>

export type CreateBookingInput = {
    check_in: string
    paid_days: number
    check_out?: string
    rooms: Array<{ service_id: number; adults: number; kids: number }>
    contact_name: string
    contact_email: string
    contact_phone: string
    payment_method: string
    add_ons?: Array<{ activity_id: number; quantity: number }>
}

export type PaymentStatus = {
    reference: string
    booking_reference: string | null
    status: 'pending' | 'paid' | 'expired' | 'cancelled' | 'refund_pending' | 'refunded'
    booking_status: BookingStatus | null
    amount: string
    refunded_amount?: string
    refundable_amount?: string
    currency: string
    method: string
    qr_url: string
    qr_expires_at: string | null
    paid_at: string | null
    last_refunded_at?: string | null
    is_expired: boolean
    email_sent: boolean
    is_cancelled?: boolean
}

export type PaymentConfirmationResult = PaymentStatus & {
    conflict: boolean
    expired: boolean
    already_paid: boolean
    message: string | null
}

export type PublicPaymentBooking = {
    reference: string
    status: BookingStatus
    check_in: string
    check_out: string
    paid_days: number
    nights: number
    total: string
    rooms: Array<{
        name: string
        adults: number
        kids: number
        additional_heads: number
        additional_head_total: string
        line_total: string
    }>
    add_ons: Array<{
        name: string
        unit_price: string
        quantity: number
        line_total: string
    }>
    contact: {
        name: string
        email: string
        phone: string | null
    }
}

export type PaymentPublicStatus = PaymentStatus & {
    booking: PublicPaymentBooking | null
}

export type ActivityLogUser = {
    id: number
    firstname: string
    lastname: string
    email: string
    role: string
}

export type ActivityLog = {
    id: number
    user_id: number | null
    action: string
    subject_type: string | null
    subject_id: number | null
    subject_label: string | null
    description: string | null
    properties: Record<string, unknown> | null
    ip_address: string | null
    user_agent: string | null
    created_at: string
    user: ActivityLogUser | null
}

export type ActivityLogPage = {
    success: boolean
    data: ActivityLog[]
    current_page: number
    last_page: number
    per_page: number
    total: number
    from: number | null
    to: number | null
}

export type ActivityLogSummary = {
    total: number
    changes: number
    access: number
    today: number
}

export type ActivityLogCategory = 'all' | 'changes' | 'access'

export type ActivityLogQuery = {
    category?: ActivityLogCategory
    range?: DashboardRange
    search?: string
    from?: string
    to?: string
    page?: number
    per_page?: number
}

export type AdminReportKind =
    | 'revenue'
    | 'bookings'
    | 'cancellations'
    | 'reviews'
    | 'contacts'
    | 'payments'
    | 'guests'
    | 'traffic'

export type AdminReportRow = {
    id: number
    reference: string
    date: string | null
    label: string
    detail: string
    status: string
    amount: number | null
    meta?: {
        request_type?: CancellationRequestType
        booking_reference?: string | null
        booking_status?: string | null
        booking_total?: number | null
        payment_status?: string | null
        payment_amount?: number | null
        payment_method?: string | null
        payment_reference?: string | null
        gross_amount?: number | null
        refunded_amount?: number | null
        net_amount?: number | null
        refundable_amount?: number | null
        last_refunded_at?: string | null
        decision_notes?: string | null
        reviewed_at?: string | null
        reviewed_by?: string | null
        refund_status?: string | null
        refund_amount?: number | null
        refund_method?: string | null
        refund_notes?: string | null
        refund_processed_at?: string | null
        refund_actor?: string | null
        has_proof?: boolean
        proof_name?: string | null
    }
}

export type AdminReportResponse = {
    success: boolean
    data: AdminReportRow[]
    meta: {
        current_page: number
        last_page: number
        total: number
        from: number | null
        to: number | null
    }
    summary: {
        total: number
        amount: number
        gross_amount?: number
        refunded_amount?: number
    }
}

export type AdminTicketVerification = {
    exists: boolean
    valid: boolean
    reference: string
    guest_name: string | null
    check_in: string | null
    check_out: string | null
    room_names: string[]
    booking_status: BookingStatus | null
    payment_status: BookingPayment['status'] | null
}

export type RevenueComparisonPeriod = {
    from: string
    to: string
    revenue: number
    paid_count: number
    series: Array<{
        date: string
        revenue: number
        paid_count: number
    }>
}

export type RevenueComparisonResponse = {
    current: RevenueComparisonPeriod
    previous?: RevenueComparisonPeriod
}

export type AdminReportSchedule = {
    id: number
    email: string
    report: Exclude<AdminReportKind, 'activity'>
    frequency: 'weekly' | 'monthly'
    next_run_at: string
}

export type AssistantPage = 'dashboard' | 'reports' | 'offers' | 'other'

export type AssistantChatContext = {
    page: AssistantPage
    report?: AdminReportKind | 'activity'
    from?: string
    to?: string
    range?: DashboardRange
    comparison?: {
        from: string
        to: string
    }
}

export type AssistantChatMessage = {
    role: 'user' | 'assistant'
    content: string
}

export type AssistantChatRequest = {
    message: string
    context: AssistantChatContext
    history: AssistantChatMessage[]
}

export type AssistantChatResponse = {
    answer: string
    sources: {
        page: AssistantPage
        report: AdminReportKind | 'activity' | null
        window: {
            start: string
            end: string
            days: number
            capped_to_90_days: boolean
        }
    }
    generated_at: string
}

export type AssistantStatus = {
    enabled: boolean
    reachable: boolean
    model: string
}

export type DashboardGraphInsightRequest =
    | {
          chart: 'revenue'
          period: string
          grain: 'day' | 'month'
          values: {
              revenue: number
              bookings: number
              visits: number
          }
          previous?: {
              period: string
              values: {
                  revenue: number
                  bookings: number
                  visits: number
              }
          }
      }
    | {
          chart: 'backtest'
          period: string
          grain: 'day'
          values: {
              actual: number
              sarimax: number
              baseline: number
          }
      }
    | {
          chart: 'occupancy'
          period: string
          grain: 'day' | 'month'
          values: {
              occupancy: number
              paid_stay_days: number
          }
          context?: {
              holiday: string | null
              long_weekend: boolean
              season: 'dry' | 'rainy'
          }
      }

export type DashboardGraphInsightResponse = {
    insight: string
}

export type CustomerAssistantPage =
    | 'home'
    | 'services'
    | 'bookings'
    | 'settings'
    | 'payment'
    | 'other'

export type CustomerAssistantChatContext = {
    page: CustomerAssistantPage
    user_location?: {
        lat: number
        lng: number
    }
}

export type CustomerAssistantChatRequest = {
    message: string
    context: CustomerAssistantChatContext
    history: AssistantChatMessage[]
}

export type CustomerAssistantChatResponse = {
    answer: string
    sources: {
        page: CustomerAssistantPage
        generated_at: string
    }
}

export type FeaturedTestimonial = {
    id: number
    rating: number
    title: string
    quote: string
    author: string
    serviceName: string
    createdAt: string
    verified: boolean
}

export type GalleryItem = {
    id: string
    image: string
    title: string
    quote: string
    author: string
    serviceName: string
    rating: number
    createdAt: string
}
