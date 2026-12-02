# Interface design system

## Dashboard demand forecast

- **Intent:** Help an administrator scan demand patterns first, then read the forecast summary without giving the metrics equal weight to the chart.
- **Hierarchy:** The forecast or backtest chart is the focal element and spans the content width. Place the forecast summary beneath it.
- **Layout:** Summary metrics use two columns by default and four columns at `xl` (a 2×2 layout on smaller screens and 1×4 on wide screens).
- **Palette:** Keep the existing slate surfaces and text hierarchy; reserve blue for forecast-related accents and icons.
- **Depth:** Use subtle neutral borders with restrained light shadows for summary cards.
- **Spacing:** Use the existing 4px spacing rhythm. Summary cards use 12px padding and a 12px grid gap.
- **Typography:** Use the existing Jakarta serif for metric values at 24px; keep labels uppercase and muted, with supporting text smaller and secondary.

## Dashboard charts

- **Chart sizing:** Use a 320px chart height on desktop and 240px on compact screens; use 2.5px strokes for the primary forecast and validation charts.
- **Axes:** Keep axis and tick labels at 11px with tabular numbers. Use visible but restrained slate gridlines.
- **Series:** Emphasize actual demand with a darker, thicker solid line drawn above the model comparisons. Keep forecast lines thinner and patterned; repeat the meaning in the legend and nearby helper text.
- **Tooltips:** Show full dates, the plotted values, and relevant forecast context such as paid stay-days, holidays, or season changes.
- **Point selection:** Use a compact marker and keep the tooltip pinned to the selected date while a selection is active. Avoid full-height rounded selection columns that can look like a different chart series.
- **Occupancy:** Keep the vertical scale bounded to 0–100% so different outlooks remain comparable.
- **Graph insights:** Keep a concise, data-grounded overall summary directly beneath each chart by default. Hover and keyboard focus may update the chart tooltip, but must not replace the overall summary. Switch to a point-specific insight only after explicit selection; deselection restores the overview. Preserve the deterministic summary and label AI unavailability instead of leaving the panel blank.
- **Performance reports:** Structure business insights as four labeled parts: What happened (observed values), Assessment (positive/negative/mixed only when a comparison or target supports it), Possible cause (clearly marked as unconfirmed, or state that the data cannot identify one), and Impact (direct business effect and a safe next check). Do not infer profit from revenue or present correlation as causation. Keep the report compact, readable, and on the existing slate insight surface.
- **Revenue mix and stay yield:** In service-mix reports, identify the leading service and its share of the displayed services; distinguish booking volume from average revenue per booking. In occupancy reports, state booked and unsold capacity alongside ADR and RevPAR. Treat occupancy without a seasonal target as context-dependent, and caution that discounting may trade ADR for fill.
- **Insight panel:** Use the chart's slate surface, a subtle neutral border, 12px padding, and a restrained blue insight icon. Avoid competing with the chart or repeating selected metrics already shown nearby.
- **Backtest metrics:** Pair SARIMAX and weekday-baseline MAE/WAPE within separate labeled groups; keep rolling-window count distinct. Stack groups on narrow screens and place them in three columns when space allows. Keep the chart legend separate from the metric summaries.

## Booking flow

- **Intent:** Let a guest choose dates, rooms, and one booking-wide guest count without repeating room selection or per-room guest controls.
- **Navigation:** Keep the progress stepper in normal document flow. Keep the date/guest control section sticky 80px below the fixed site header; show date and guest editors only on Dates & Rooms and use sequential Back navigation later.
- **Guest model:** Show Adults and Children 7+ as booking-wide counters. Every paid guest counts once; children under 7 stay free and require ID for age confirmation on arrival. Keep this policy note subdued.
- **Capacity and pricing:** Compare the booking-wide paid guest total with combined included pax. Fill selected rooms in selection order; assign overflow to the selected room with the highest additional-head charge over the booked dates.
- **Step surfaces:** Hide Booking Details on Dates & Rooms and Add-ons. Show it beside Payment Method on Guest Details. Place the privacy agreement with its validated continue action at the end of the form in normal document flow.
- **Spacing and depth:** Use the existing 4px rhythm, compact controls, soft slate borders, and restrained shadows. Only the booking-control section (date/guest editors or step summary/actions) sticks while scrolling.

## VillaCorz public homepage

- **Intent:** Help prospective guests explore the Matabungkay stay, see guest experiences, and contact the host. Keep the presentation grounded in the property and its people rather than generic landing-page decoration.
- **Palette and type:** Keep the existing ink navy (`#050814`), VillaCorz blue (`#006dfc`), pale coastal blue, white, and slate. Reuse the loaded Jakarta and Poppins families; do not introduce new fonts or accent hues for homepage sections.
- **About layout:** Use a single-column grid until `lg`, with `px-4 sm:px-6 lg:px-8`, and scale headings responsively instead of fixing a desktop size on mobile. Preserve the existing 4px spacing rhythm.
- **Gallery loading:** Reserve a stable section footprint with responsive minimum heights (`36rem`, `40rem`, `44rem`) and center the content. The loading wall should echo the loaded DriftWall: two columns on compact screens, three from `sm`, and four from `lg`, with varied tile heights. Disable placeholder motion for reduced-motion preferences.
- **Gallery lightbox:** Use the shared modal shell language: a restrained dark backdrop, `rounded-2xl` white surface, subtle neutral border, and the site's elevated modal shadow. Keep the image and story layout custom to the gallery, with scroll contained inside the dialog on short screens.
- **Testimonial canvas:** Place a decorative, card-shaped loading skeleton over the WebGL canvas until an image is rendered; clear it when loading settles, and respect reduced motion. Keep the skeleton non-interactive and hidden from assistive technology.
- **Contact actions:** Keep social and phone contact concise and recognizable. Link the Facebook mark to the VillaCorz page, show the supplied mobile number as a tap-to-call link, and offer a visibly secondary Messenger link below the inquiry form's submit action.
- **Footer signature:** Favor a compact, host-led composition over the default four-column footer or decorative glow blobs. Place the VillaCorz identity and location beside the clearly labeled Villa owner and Facebook contact link, with no decorative divider. Keep navigation compact, add a small linked developer-credit list near the footer bottom, avoid promotional copy, retain conditional guest/admin links, and preserve clearance for the fixed booking bar.
