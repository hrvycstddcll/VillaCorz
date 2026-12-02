import { Link } from 'react-router-dom'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

type AssistantRichTextProps = {
    content: string
    role?: 'user' | 'assistant'
    linkSet?: 'admin' | 'customer'
}

type InternalLink = readonly [phrase: string, href: string]

const adminLinks: InternalLink[] = [
    ['Manage Activities', '/manageActivities'],
    ['Website Manager', '/websiteManager'],
    ['Dashboard', '/dashboard'],
    ['Reports', '/reports'],
]

const customerLinks: InternalLink[] = [
    ['Account settings', '/account/settings'],
    ['My bookings', '/bookings'],
    ['Reservation', '/reservation'],
    ['Services', '/services'],
    ['Settings', '/settings'],
    ['Payment', '/services'],
    ['Contact', '/#contact'],
]

const roomNames = [
    'The Whole Villa',
    'Whole Villa',
    'Room 1',
    'Room 2',
    'Room 3',
    'Room 4',
    'Room 5',
]

const tokenPattern = /@@VILLACORZSEGMENT(\d+)@@/g

const escapeRegExp = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const preprocessAssistantContent = (
    content: string,
    linkSet: 'admin' | 'customer',
) => {
    const segments: string[] = []
    const stash = (value: string) => {
        const token = `@@VILLACORZSEGMENT${segments.length}@@`
        segments.push(value)
        return token
    }
    const restore = (value: string) => {
        let result = value

        for (let pass = 0; pass < 8; pass += 1) {
            const next = result.replace(
                tokenPattern,
                (_, index: string) => segments[Number(index)] ?? '',
            )
            if (next === result) break
            result = next
        }

        return result
    }

    let text = content.replace(/`[^`\n]+`/g, stash)
    text = text.replace(/\[[^\]\n]+\]\([^)\n]+\)/g, stash)

    const links = linkSet === 'admin' ? adminLinks : customerLinks
    const linked = new Set<string>()

    for (const [phrase, href] of links) {
        const pattern = new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'gi')
        text = text.replace(pattern, (match) => {
            const key = match.toLowerCase()
            if (linked.has(key)) return match
            linked.add(key)
            return stash(`[${match}](${href})`)
        })
    }

    text = text.replace(/\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_/g, stash)
    text = text.replace(/^(\s*)(\d+[.)])/gm, (_, indent: string, marker: string) =>
        `${indent}${stash(marker)}`,
    )
    text = text.replace(
        /\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g,
        stash,
    )
    text = text.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, stash)
    text = text.replace(/\b\d+(?:\.\d+)?%/g, stash)
    text = text.replace(/\b\d+\s*[-–]\s*\d+\b/g, stash)
    text = text.replace(
        /\b\d+\s*(?:days?|nights?|guests?|hours?|people|pax|rooms?)\b/gi,
        stash,
    )

    for (const room of roomNames) {
        const pattern = new RegExp(`\\b${escapeRegExp(room)}\\b`, 'gi')
        text = text.replace(pattern, (match) => stash(`**${match}**`))
    }

    text = text.replace(
        /(₱\s*|PHP\s*)?\b\d[\d,]*(?:\.\d{1,2})?\b/gi,
        (match) => stash(`**${match}**`),
    )

    return restore(text)
}

const getHrefInfo = (href?: string) => {
    if (!href) return null

    try {
        const url = new URL(
            href,
            typeof window === 'undefined'
                ? 'http://localhost'
                : window.location.origin,
        )
        const isInternal = url.origin === window.location.origin

        if (isInternal) {
            return {
                to: `${url.pathname}${url.search}${url.hash}`,
                external: false,
            }
        }

        if (url.protocol === 'http:' || url.protocol === 'https:') {
            return { to: url.href, external: true }
        }

        return null
    } catch {
        return null
    }
}

const linkClassName =
    'font-medium text-[#006dfc] underline decoration-[#006dfc]/40 underline-offset-2 transition-colors hover:text-[#0057c9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]'

const assistantComponents: Components = {
    p: ({ children }) => (
        <p className="text-pretty [&:not(:first-child)]:mt-2">{children}</p>
    ),
    strong: ({ children }) => (
        <strong className="font-semibold text-slate-900">{children}</strong>
    ),
    em: ({ children }) => <em className="italic text-slate-600">{children}</em>,
    ul: ({ children }) => (
        <ul className="mt-2 ml-4 list-disc space-y-1 marker:text-[#006dfc]">
            {children}
        </ul>
    ),
    ol: ({ children }) => (
        <ol className="mt-2 ml-4 list-decimal space-y-1 marker:font-medium marker:text-slate-500">
            {children}
        </ol>
    ),
    li: ({ children }) => <li className="pl-0.5">{children}</li>,
    a: ({ href, children }) => {
        const info = getHrefInfo(href)
        if (!info) return <span>{children}</span>

        if (!info.external) {
            return (
                <Link className={linkClassName} to={info.to}>
                    {children}
                </Link>
            )
        }

        return (
            <a className={linkClassName} href={info.to}>
                {children}
            </a>
        )
    },
    code: ({ children }) => (
        <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.9em] text-slate-800">
            {children}
        </code>
    ),
    blockquote: ({ children }) => (
        <blockquote className="mt-2 border-l-2 border-[#006dfc]/40 pl-3 italic text-slate-600">
            {children}
        </blockquote>
    ),
    h1: ({ children }) => (
        <h1 className="mt-2 font-jakarta-serif text-base font-semibold text-slate-900">
            {children}
        </h1>
    ),
    h2: ({ children }) => (
        <h2 className="mt-2 font-jakarta-serif text-sm font-semibold text-slate-900">
            {children}
        </h2>
    ),
    h3: ({ children }) => (
        <h3 className="mt-2 text-sm font-semibold text-slate-900">{children}</h3>
    ),
}

const AssistantRichText = ({
    content,
    role = 'assistant',
    linkSet = 'customer',
}: AssistantRichTextProps) => {
    if (role === 'user') {
        return <p className="whitespace-pre-wrap break-words">{content}</p>
    }

    return (
        <div className="min-w-0 break-words [&>p:first-child]:font-medium [&>p:first-child]:text-slate-900">
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={assistantComponents}
                skipHtml
            >
                {preprocessAssistantContent(content, linkSet)}
            </ReactMarkdown>
        </div>
    )
}

export default AssistantRichText
