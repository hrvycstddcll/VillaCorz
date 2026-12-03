# VillaCorz Admin Interface

## Direction

A calm, operational ledger for hospitality administrators: prioritize reservations,
guest actions, revenue, and offer performance without competing visual chrome.
The interface should feel precise and composed, with hierarchy carried by type,
spacing, and restrained structure.

## Palette and depth

- Surfaces: white and neutral page canvas; no tinted or gradient cards.
- Text: slate/ink hierarchy.
- Accent: VillaCorz blue `#006dfc`, reserved for primary actions, focus, and links.
- State: emerald, rose, and amber only for meaningful deltas or statuses.
- Boundaries: `rgba(0,0,0,0.06)`; cards use a whisper shadow rather than heavy elevation.
- Status in tables uses a small dot and text, not a colored pill.

## Density and hierarchy

- Spacing base: 4px; dense table rows use 8px vertical padding; sections separate
  by 32px where practical.
- Labels: uppercase, 9–10px, semibold, `0.18em` tracking.
- Dynamic numeric values: tabular numerals; mono type for compact metrics and
  ledger values.
- Each admin page has one dominant metric in serif display type (`text-5xl`,
  bold); related KPIs sit below in a compact monochrome strip, not equal-weight cards.
- Keep focus rings and interactive hit areas at or above 44px.

## Shared patterns

- `AdminPageHeader`: breadcrumb eyebrow, serif page title, brief subtitle, one
  optional dominant metric and a contextual action.
- `AdminStatStrip`: compact, monochrome secondary metrics; use semantic colors
  only for deltas. KPI links should retain relevant filters in their destination.
- `AdminCard`: rounded-2xl white surface, subtle boundary, whisper shadow.
- Admin dialogs share `adminModalStyles`: centered safe-area overlay, rounded-2xl
  white panel, subtle boundary and shadow, a 92dvh/48rem height cap, and an
  independently scrolling body. Choose panel width by content (`max-w-lg` for
  compact forms, `max-w-2xl` for offer editing, `max-w-3xl` for catalogs).
- `AdminEmptyState`: circular neutral icon treatment, serif heading, supporting
  copy, and a clear primary action.
- `AdminFilterPills`: keyboard-focusable filter controls with selected state
  communicated without colored card fills.
- `AdminTable`: semantic, keyboard-operable ledger with tabular numeric columns,
  quiet hover rows, status dots, and a mobile card alternative where needed.
- Dashboard refresh headers reserve fixed control and timestamp slots; keep the
  prior update time visible during refresh so asynchronous state changes do not
  move the action or reflow the page title.
- Room selection rows show amenities once alongside descriptive details, then
  group capacity, rating, and price/actions in a flexible secondary column;
  stack that information below on narrow screens, require valid dates before
  enabling unselected room actions, and let the emerald `Booked` action remove
  a selected room when clicked again.
- Keep each booking step's primary next action in the stepper footer; remove
  duplicate in-card next buttons.
- The compact mobile booking progress indicator is informational, so retain
  direct back navigation there while using the interactive stepper on wider
  screens.
- Room overview is a focused full-width state: temporarily hide the room list
  and booking summary, then restore both when returning to room selection.
- The four-step booking flow is Dates & Rooms, Add-ons, Guest Details, then
  Confirmation. Locks and completion indicators derive from current validated
  dates, selected available rooms, and guest details; invalidate downstream
  completion as soon as a prerequisite changes. Add-ons remain optional.

## Domain signature

Lead with the action an administrator needs to take next—pending cancellations,
unpublished reviews, contact messages, and expired payments—then connect the
financial summary to its underlying ledger. The dashboard's action center and
date-preserving KPI drill-downs are the signature pattern for this hospitality
workflow.
