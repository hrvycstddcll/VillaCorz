import { createElement } from 'react'
import { iconForAmenity } from './amenityIconOptions'

export function AmenityGlyph({
    icon,
    className = 'size-4',
}: {
    icon: string
    className?: string
}) {
    return createElement(iconForAmenity(icon), {
        'aria-hidden': true,
        className,
    })
}
