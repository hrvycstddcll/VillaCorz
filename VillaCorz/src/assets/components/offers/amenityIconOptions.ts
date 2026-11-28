import type { LucideIcon } from 'lucide-react'
import {
    AirVent,
    Bath,
    BedDouble,
    Car,
    Coffee,
    CookingPot,
    Dumbbell,
    Fan,
    Flame,
    LampDesk,
    Mic2,
    Microwave,
    Music2,
    Refrigerator,
    ShowerHead,
    Sparkles,
    Speaker,
    Sun,
    Tv,
    Umbrella,
    Waves,
    Wifi,
} from 'lucide-react'
import type { AmenityIconKey } from '../../../services/types'

type AmenityIconOption = {
    value: AmenityIconKey
    label: string
    Icon: LucideIcon
}

export const amenityIconOptions: AmenityIconOption[] = [
    { value: 'tv', label: 'TV', Icon: Tv },
    { value: 'bath', label: 'Bath', Icon: Bath },
    { value: 'air-vent', label: 'Air conditioning', Icon: AirVent },
    { value: 'fan', label: 'Fan', Icon: Fan },
    { value: 'sparkles', label: 'Sparkles', Icon: Sparkles },
    { value: 'speaker', label: 'Speaker', Icon: Speaker },
    { value: 'mic', label: 'Microphone', Icon: Mic2 },
    { value: 'wifi', label: 'Wi-Fi', Icon: Wifi },
    { value: 'waves', label: 'Pool', Icon: Waves },
    { value: 'microwave', label: 'Microwave', Icon: Microwave },
    { value: 'cooking-pot', label: 'Cooking', Icon: CookingPot },
    { value: 'refrigerator', label: 'Refrigerator', Icon: Refrigerator },
    { value: 'coffee', label: 'Coffee', Icon: Coffee },
    { value: 'music', label: 'Music', Icon: Music2 },
    { value: 'sun', label: 'Sun', Icon: Sun },
    { value: 'umbrella', label: 'Umbrella', Icon: Umbrella },
    { value: 'car', label: 'Parking', Icon: Car },
    { value: 'dumbbell', label: 'Gym', Icon: Dumbbell },
    { value: 'flame', label: 'Fireplace', Icon: Flame },
    { value: 'shower', label: 'Shower', Icon: ShowerHead },
    { value: 'bed', label: 'Bed', Icon: BedDouble },
    { value: 'lamp', label: 'Lamp', Icon: LampDesk },
]

const iconMap = Object.fromEntries(
    amenityIconOptions.map(({ value, Icon }) => [value, Icon]),
) as Record<AmenityIconKey, LucideIcon>

export const isAmenityIconKey = (value: string): value is AmenityIconKey =>
    Object.prototype.hasOwnProperty.call(iconMap, value)

export const amenityIconLabel = (value: string) =>
    amenityIconOptions.find((option) => option.value === value)?.label ?? value

export const iconForAmenity = (value: string) =>
    isAmenityIconKey(value) ? iconMap[value] : Sparkles
