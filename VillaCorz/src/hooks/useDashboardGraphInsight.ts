import { useCallback, useEffect, useRef, useState } from 'react'
import { getDashboardGraphInsight } from '../services/dashboardService'
import type { DashboardGraphInsightRequest } from '../services/types'

export type DashboardGraphInsightState = {
    key: string
    status: 'loading' | 'ready' | 'unavailable'
    insight: string
}

export const dashboardGraphInsightKey = (
    request: DashboardGraphInsightRequest,
) => JSON.stringify(request)

const useDashboardGraphInsight = () => {
    const [state, setState] = useState<DashboardGraphInsightState | null>(null)
    const cache = useRef(new Map<string, string>())
    const controller = useRef<AbortController | null>(null)

    const requestInsight = useCallback(
        async (
            request: DashboardGraphInsightRequest,
            fallback: string,
        ) => {
            const key = dashboardGraphInsightKey(request)
            const cached = cache.current.get(key)

            controller.current?.abort()

            if (cached) {
                setState({ key, status: 'ready', insight: cached })
                return
            }

            const nextController = new AbortController()
            controller.current = nextController
            setState({ key, status: 'loading', insight: fallback })

            try {
                const { data } = await getDashboardGraphInsight(
                    request,
                    nextController.signal,
                )
                const insight = data.data.insight.trim()

                if (!insight) {
                    throw new Error('Empty graph insight response.')
                }

                if (!nextController.signal.aborted) {
                    cache.current.set(key, insight)
                    setState({ key, status: 'ready', insight })
                }
            } catch {
                if (!nextController.signal.aborted) {
                    setState({
                        key,
                        status: 'unavailable',
                        insight: fallback,
                    })
                }
            }
        },
        [],
    )

    const clearInsight = useCallback(() => {
        controller.current?.abort()
        controller.current = null
        setState(null)
    }, [])

    useEffect(
        () => () => {
            controller.current?.abort()
        },
        [],
    )

    return { state, requestInsight, clearInsight }
}

export default useDashboardGraphInsight
