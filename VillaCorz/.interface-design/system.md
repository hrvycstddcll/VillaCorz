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
- **Insight panel:** Use the chart's slate surface, a subtle neutral border, 12px padding, and a restrained blue insight icon. Avoid competing with the chart or repeating selected metrics already shown nearby.
- **Backtest metrics:** Pair SARIMAX and weekday-baseline MAE/WAPE within separate labeled groups; keep rolling-window count distinct. Stack groups on narrow screens and place them in three columns when space allows. Keep the chart legend separate from the metric summaries.
