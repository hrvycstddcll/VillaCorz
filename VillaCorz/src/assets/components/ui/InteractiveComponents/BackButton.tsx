import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

type BackButtonProps = {
    /** Route used when there is no in-app history to return to. */
    fallback?: string
    label?: string
    className?: string
    showIcon?: boolean
    variant?: 'primary' | 'secondary'
}

const BackButton = ({
    fallback = '/',
    label = 'Back',
    className = '',
    showIcon = true,
    variant = 'primary',
}: BackButtonProps) => {
    const navigate = useNavigate()

    const handleBack = () => {
        const historyIndex =
            (window.history.state as { idx?: number } | null)?.idx ?? 0

        if (historyIndex > 0) navigate(-1)
        else navigate(fallback)
    }

    const variantClassName =
        variant === 'secondary'
            ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            : 'bg-[#006dfc] text-white hover:bg-blue-700'

    return (
        <button
            type="button"
            onClick={handleBack}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] ${variantClassName} ${className}`.trim()}
        >
            {showIcon && <ArrowLeft className="size-4" aria-hidden="true" />}
            {label}
        </button>
    )
}

export default BackButton
