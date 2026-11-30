import type { ComponentType, ReactNode } from 'react'

export type RubberSegmentSize = 'sm' | 'md' | 'lg'

export type RubberSegmentItem =
    | string
    | {
          value: string
          label: ReactNode
          icon?: ReactNode
          count?: string | number
      }

type RubberSegmentProps = {
    items: RubberSegmentItem[]
    value?: string
    defaultValue?: string
    onChange?: (value: string, index: number) => void
    trackColor?: string
    thumbColor?: string
    textColor?: string
    activeTextColor?: string
    size?: RubberSegmentSize
    radius?: number
    inset?: number
    equalSlots?: boolean
    stretch?: number
    squash?: number
    speed?: number
    glide?: number
    draggable?: boolean
    disabled?: boolean
    className?: string
    'aria-label'?: string
}

declare const RubberSegment: ComponentType<RubberSegmentProps>

export default RubberSegment
