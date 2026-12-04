import type { RevenueComparisonPeriod } from '../services/types'
import { money } from './format'

export type RevenueVerdict = 'good' | 'bad' | 'mixed' | 'stable' | 'unclear'

export type RevenueComparisonInsight = {
    verdict: RevenueVerdict
    verdictLabel: string
    magnitudeLabel: string
    whatChanged: string
    why: string
    meaning: string
    recommendation: string
    differenceLabel: string
}

export type RevenueViewInsight = {
    summary: string
    assessment: string
    meaning: string
    recommendation: string
}

const dateFormatter = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeZone: 'Asia/Manila',
})

const numberFormatter = new Intl.NumberFormat('en-PH')

export const formatRevenuePeriod = (period: { from: string; to: string }) => {
    const from = Date.parse(`${period.from}T12:00:00Z`)
    const to = Date.parse(`${period.to}T12:00:00Z`)

    if (!Number.isFinite(from) || !Number.isFinite(to)) {
        return `${period.from} to ${period.to}`
    }

    return `${dateFormatter.format(new Date(from))} to ${dateFormatter.format(new Date(to))}`
}

const countText = (value: number) =>
    `${numberFormatter.format(value)} paid ${value === 1 ? 'transaction' : 'transactions'}`

const signedPercentText = (percent: number | null) =>
    percent === null ? null : `${percent > 0 ? '+' : ''}${percent.toFixed(1)}%`

const averageValue = (revenue: number, paidCount: number) =>
    paidCount > 0 ? revenue / paidCount : 0

const magnitudeFor = (percent: number | null) => {
    if (percent === null) return 'No percentage baseline'
    const absolute = Math.abs(percent)
    if (absolute >= 25) return 'Large movement'
    if (absolute >= 10) return 'Meaningful movement'
    if (absolute > 0) return 'Small movement'
    return 'No movement'
}

const differenceLabelFor = (
    current: RevenueComparisonPeriod,
    previous: RevenueComparisonPeriod,
    difference: number,
    percent: number | null,
) => {
    if (current.revenue === 0 && previous.revenue === 0) {
        return 'No paid revenue in either period'
    }

    if (previous.revenue === 0) {
        return `${money(current.revenue)} in Period A with no prior paid baseline`
    }

    if (difference === 0) {
        return 'Same paid revenue as Period B'
    }

    const amount = money(Math.abs(difference))
    const percentText = signedPercentText(percent)
    const direction = difference > 0 ? 'higher' : 'lower'

    return percentText
        ? `${amount} ${direction} than Period B (${percentText})`
        : `${amount} ${direction} than Period B`
}

const verdictFor = (
    current: RevenueComparisonPeriod,
    previous: RevenueComparisonPeriod,
    difference: number,
    countDelta: number,
    averageDelta: number,
): { verdict: RevenueVerdict; verdictLabel: string } => {
    if (current.revenue === 0 && previous.revenue === 0) {
        return { verdict: 'unclear', verdictLabel: 'Not enough paid activity' }
    }

    if (difference === 0) {
        return { verdict: 'stable', verdictLabel: 'No change' }
    }

    const mixedDrivers =
        countDelta !== 0 &&
        averageDelta !== 0 &&
        Math.sign(countDelta) !== Math.sign(averageDelta)

    if (difference > 0) {
        return {
            verdict: mixedDrivers ? 'mixed' : 'good',
            verdictLabel: mixedDrivers
                ? 'Good overall, mixed drivers'
                : 'Good result',
        }
    }

    return {
        verdict: mixedDrivers ? 'mixed' : 'bad',
        verdictLabel: mixedDrivers
            ? 'Needs attention, mixed drivers'
            : 'Needs attention',
    }
}

const whyFor = (
    current: RevenueComparisonPeriod,
    previous: RevenueComparisonPeriod,
    difference: number,
    currentAverage: number,
    previousAverage: number,
) => {
    const countDelta = current.paid_count - previous.paid_count
    const averageDelta = Math.round(currentAverage) - Math.round(previousAverage)

    if (current.revenue === 0 && previous.revenue === 0) {
        return 'Neither period recorded a paid transaction, so there is no revenue driver to compare.'
    }

    if (previous.revenue === 0) {
        return 'Period B had no paid transactions, so the change reflects new paid activity rather than a like-for-like trend.'
    }

    if (difference === 0 && countDelta === 0 && averageDelta === 0) {
        return 'Paid transaction count and average paid transaction value were both unchanged.'
    }

    if (countDelta === 0 && averageDelta === 0) {
        return 'Paid transaction count and average paid transaction value were effectively unchanged.'
    }

    if (countDelta === 0) {
        return `Paid transaction count was unchanged at ${numberFormatter.format(current.paid_count)}, so the change came from the average paid transaction value moving from ${money(previousAverage)} to ${money(currentAverage)}.`
    }

    if (averageDelta === 0) {
        if (difference > 0) {
            return `The increase came from more paid transactions; the average paid transaction value was unchanged.`
        }
        if (difference < 0) {
            return `The decrease came from fewer paid transactions; the average paid transaction value was unchanged.`
        }
        return `The change came from paid transactions moving from ${numberFormatter.format(previous.paid_count)} to ${numberFormatter.format(current.paid_count)}; the average paid transaction value was unchanged.`
    }

    if (Math.sign(countDelta) === Math.sign(averageDelta)) {
        return `The ${difference > 0 ? 'increase' : 'decrease'} came from both paid transaction volume and average paid transaction value moving ${difference > 0 ? 'higher' : 'lower'}.`
    }

    if (difference > 0) {
        return countDelta > 0
            ? `The increase came from more paid transactions, even though the average paid transaction value fell from ${money(previousAverage)} to ${money(currentAverage)}.`
            : `The increase came from a higher average paid transaction value, even though there were fewer paid transactions.`
    }

    return countDelta < 0
        ? `The decrease came from fewer paid transactions, even though the average paid transaction value rose from ${money(previousAverage)} to ${money(currentAverage)}.`
        : `The decrease came from a lower average paid transaction value, even though there were more paid transactions.`
}

const meaningFor = (
    verdict: RevenueVerdict,
    difference: number,
    countDelta: number,
    averageDelta: number,
) => {
    if (verdict === 'unclear') {
        return 'There is not enough paid activity in the comparison to judge whether performance improved or declined.'
    }

    if (verdict === 'stable') {
        return 'Paid revenue was unchanged. This may mean demand was steady, but it does not show whether the business is profitable.'
    }

    if (difference > 0) {
        const driver =
            countDelta > 0 && averageDelta > 0
                ? 'More guests completed payments and spent more per transaction, which may indicate stronger demand and a better offer mix.'
                : countDelta > 0
                  ? 'More guests completed payments, which may indicate stronger demand, even though the average paid value fell.'
                  : 'Guests spent more per paid transaction, which may reflect a better offer, add-on uptake, or room mix.'

        return `This is a positive sign for paid cash inflow. ${driver} Paid revenue is not profit.`
    }

    const driver =
        countDelta < 0 && averageDelta < 0
            ? 'Fewer guests completed payments and the average paid value also fell, which may indicate weaker demand or payment drop-off.'
            : countDelta < 0
              ? 'Fewer guests completed payments, which may indicate weaker demand or payment drop-off, even though the average paid value rose.'
              : 'The average paid value fell, which may reflect discounts, a different room mix, or fewer add-ons.'

    return `This is a warning sign for paid cash inflow. ${driver} Paid revenue is not profit.`
}

const recommendationFor = (
    verdict: RevenueVerdict,
    difference: number,
    countDelta: number,
    averageDelta: number,
) => {
    if (verdict === 'unclear') {
        return 'Collect another period with paid transactions before making an operational decision.'
    }

    if (verdict === 'stable') {
        return 'No action is required from this comparison alone; keep monitoring the next period.'
    }

    if (difference > 0) {
        if (countDelta > 0 && averageDelta < 0) {
            return 'Keep the offer that brought in more paid transactions, but review discounts and add-ons so the average paid value does not keep falling.'
        }

        if (countDelta > 0) {
            return 'Keep promoting the offers and dates that drove the extra paid transactions, and check whether the same demand can be repeated next period.'
        }

        return 'Review which room upgrades, add-ons, or rate changes raised the average paid value, and keep those visible to guests.'
    }

    if (countDelta < 0 && averageDelta > 0) {
        return 'Review why fewer guests completed payments even though the average value rose, then follow up on pending or abandoned payments.'
    }

    if (countDelta < 0) {
        return 'Review traffic-to-booking and booking-to-payment drop-off, then follow up on pending or abandoned payments.'
    }

    return 'Check discounts, room mix, and add-on uptake to see why the average paid transaction value dropped.'
}

export const buildRevenueComparisonInsight = (
    current: RevenueComparisonPeriod,
    previous: RevenueComparisonPeriod,
): RevenueComparisonInsight => {
    const difference = current.revenue - previous.revenue
    const percent =
        previous.revenue === 0
            ? current.revenue > 0
                ? null
                : 0
            : (difference / Math.abs(previous.revenue)) * 100
    const currentAverage = averageValue(current.revenue, current.paid_count)
    const previousAverage = averageValue(previous.revenue, previous.paid_count)
    const countDelta = current.paid_count - previous.paid_count
    const averageDelta = Math.round(currentAverage) - Math.round(previousAverage)
    const { verdict, verdictLabel } = verdictFor(
        current,
        previous,
        difference,
        countDelta,
        averageDelta,
    )
    const comparisonText =
        previous.revenue === 0 && current.revenue > 0
            ? 'Period B had no paid revenue, so a percentage change cannot be calculated.'
            : difference === 0
              ? 'Paid revenue was unchanged.'
              : `That is ${money(Math.abs(difference))} ${difference > 0 ? 'higher' : 'lower'}${percent === null ? '' : ` (${signedPercentText(percent)})`}.`

    return {
        verdict,
        verdictLabel,
        magnitudeLabel: magnitudeFor(percent),
        whatChanged: `Period A (${formatRevenuePeriod(current)}) earned ${money(current.revenue)} from ${countText(current.paid_count)}; Period B (${formatRevenuePeriod(previous)}) earned ${money(previous.revenue)} from ${countText(previous.paid_count)}. ${comparisonText}`,
        why: whyFor(current, previous, difference, currentAverage, previousAverage),
        meaning: meaningFor(verdict, difference, countDelta, averageDelta),
        recommendation: recommendationFor(verdict, difference, countDelta, averageDelta),
        differenceLabel: differenceLabelFor(current, previous, difference, percent),
    }
}

export const buildRevenueViewInsight = (
    current: RevenueComparisonPeriod,
): RevenueViewInsight => {
    const average = averageValue(current.revenue, current.paid_count)

    return {
        summary: `Period A (${formatRevenuePeriod(current)}) earned ${money(current.revenue)} from ${countText(current.paid_count)}, averaging ${money(average)} per paid transaction.`,
        assessment: 'No comparison period is selected, so this view does not show whether performance improved or declined.',
        meaning: 'This shows paid cash inflow, not profit.',
        recommendation: 'Choose a comparison period to judge whether this result is good or bad.',
    }
}
