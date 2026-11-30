import type { ComponentType, ReactNode } from 'react'

export type GlideSelectSize = 'sm' | 'md' | 'lg'

export type GlideSelectOption = {
    value: string
    label: ReactNode
    tag?: string
    disabled?: boolean
}

type GlideSelectProps = {
    options?: (string | GlideSelectOption)[]
    value?: string
    defaultValue?: string
    onChange?: (value: string, option: GlideSelectOption) => void
    placeholder?: string
    showTags?: boolean
    accentColor?: string
    surfaceColor?: string
    highlightColor?: string
    textColor?: string
    size?: GlideSelectSize
    radius?: number
    menuWidth?: number
    placement?: 'top' | 'bottom'
    align?: 'left' | 'right'
    popDuration?: number
    glideDuration?: number
    rememberPosition?: boolean
    disabled?: boolean
    ariaLabel?: string
    className?: string
}

declare const GlideSelect: ComponentType<GlideSelectProps>

export default GlideSelect
