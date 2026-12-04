import {
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type ReactNode,
} from 'react'
import './GooeyNav.css'

export type GooeyNavChild = {
    label: string
    href: string
    /** Optional leading icon rendered inside the dropdown row. */
    icon?: ReactNode
    badgeCount?: number
    badgeLabel?: string
    /** Optional group heading; consecutive children with the same group share one. */
    group?: string
}

export type GooeyNavItem = {
    label: string
    href: string
    /** Renders the item as a dropdown trigger with a panel of links. */
    children?: GooeyNavChild[]
    /** Which edge of the trigger the dropdown panel aligns to. */
    align?: 'start' | 'end'
}

type GooeyNavProps = {
    items: GooeyNavItem[]
    initialActiveIndex?: number
    activeIndex?: number
    onChange?: (index: number, item: GooeyNavItem) => void
    /** Called instead of following the link, so the host can route in-app. */
    onNavigate?: (href: string) => void
    /** Currently open path, used to highlight the matching child link. */
    activeHref?: string
    color?: string
    activeTextColor?: string
    hoverColor?: string
    colors?: string[]
    animationTime?: number
    particleCount?: number
    timeVariance?: number
    spread?: number
    gooeyness?: number
    wobble?: number
    hoverEffect?: boolean
    className?: string
    listClassName?: string
    linkClassName?: string
    panelClassName?: string
    childLinkClassName?: string
    /**
     * Controlled dropdown index. Pass `null` for closed. When provided the host
     * owns the dropdown state and renders the panel itself (see `renderPanels`).
     */
    dropdownOpenIndex?: number | null
    /** Pointer entered a dropdown trigger. */
    onDropdownHover?: (index: number) => void
    /** Pointer left a dropdown trigger or moved onto a plain item. */
    onDropdownLeave?: () => void
    /** Trigger was activated by click or keyboard. */
    onDropdownToggle?: (index: number, open: boolean) => void
    /** Escape pressed while a dropdown was open. */
    onDropdownDismiss?: () => void
    /** Set false when the host renders the dropdown panel outside this component. */
    renderPanels?: boolean
    /** Id of the host panel, used for `aria-controls` while controlled. */
    dropdownPanelId?: string
}

const MAX_DROPS = 32
const MAX_PILLS = 4
const MARGIN = 72

const HOVER_CLOSE_DELAY = 140

const isPlainClick = (event: {
    metaKey: boolean
    ctrlKey: boolean
    shiftKey: boolean
    altKey: boolean
    button: number
}) =>
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    event.button === 0

const defaultPanelClassName =
    'absolute top-full z-50 mt-2 min-w-44 max-w-[calc(100vw-2rem)] bg-white px-2 py-1.5 shadow-[0_12px_30px_-18px_rgba(15,23,42,0.5)]'

const defaultChildLinkClassName =
    'group flex min-h-0 items-center gap-2.5 rounded-none px-1 py-2 font-poppins text-[13px] font-semibold normal-case tracking-normal text-slate-800 transition-colors duration-150 hover:bg-transparent hover:text-[#003079] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#006dfc]/60 aria-[current=page]:font-semibold aria-[current=page]:text-[#003079]'

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`

const FRAGMENT = `#version 300 es
precision highp float;

uniform vec2 uSize;
uniform float uRatio;
uniform vec4 uPills[${MAX_PILLS}];
uniform vec4 uHover;
uniform vec4 uDrops[${MAX_DROPS}];
uniform vec2 uTails[${MAX_DROPS}];
uniform vec3 uTints[${MAX_DROPS}];
uniform int uCount;
uniform float uSmooth;
uniform vec3 uPill;
uniform vec4 uHoverColor;
uniform float uShadow;

out vec4 outColor;

float sdPill(vec2 p, vec4 box) {
  vec2 extent = max(box.zw, vec2(0.0));
  float r = min(extent.x, extent.y);
  vec2 q = abs(p - box.xy) - extent + r;
  float k = 4.5;
  return pow(pow(max(q.x, 0.0), k) + pow(max(q.y, 0.0), k), 1.0 / k) + min(max(q.x, q.y), 0.0) - r;
}

float sdCapsule(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

vec4 blend(vec4 a, vec4 b, float k) {
  float h = clamp(0.5 + 0.5 * (b.w - a.w) / k, 0.0, 1.0);
  return vec4(mix(b.rgb, a.rgb, h), mix(b.w, a.w, h) - k * h * (1.0 - h));
}

vec4 field(vec2 p) {
  vec4 shape = vec4(uPill, 1e5);
  for (int i = 0; i < ${MAX_PILLS}; i++) {
    vec4 pill = uPills[i];
    if (pill.z <= 0.0) continue;
    shape = blend(shape, vec4(uPill, sdPill(p, pill)), uSmooth);
  }
  for (int i = 0; i < ${MAX_DROPS}; i++) {
    if (i >= uCount) break;
    vec4 drop = uDrops[i];
    if (drop.z <= 0.0) continue;
    float d = sdCapsule(p, drop.xy, drop.xy - uTails[i], drop.z);
    if (d > shape.w + uSmooth) continue;
    shape = blend(shape, vec4(uTints[i], d), uSmooth);
  }
  return shape;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio;
  vec4 shape = field(p);
  float d = shape.w;
  float aa = max(fwidth(d), 0.35);
  float body = clamp(0.5 - d / aa, 0.0, 1.0);

  vec2 grad = vec2(dFdx(d), -dFdy(d));
  vec2 n = length(grad) > 0.0001 ? normalize(grad) : vec2(0.0, 1.0);
  float rim = (1.0 - smoothstep(0.0, 1.6, -d)) * max(0.0, -n.y) * 0.3;
  vec3 fill = mix(shape.rgb, vec3(1.0), rim) * (1.0 - 0.06 * max(0.0, n.y) * (1.0 - smoothstep(0.0, 6.0, -d)));

  float lifted = field(p - vec2(0.0, 3.0)).w;
  float shadow = (1.0 - smoothstep(-3.0, 9.0, lifted)) * uShadow * (1.0 - body);

  float hover = clamp(0.5 - sdPill(p, uHover) / aa, 0.0, 1.0) * uHoverColor.a;

  vec4 color = vec4(0.0, 0.0, 0.0, shadow);
  color = vec4(uHoverColor.rgb * hover, hover) + color * (1.0 - hover);
  color = vec4(fill * body, body) + color * (1.0 - body);
  outColor = color;
}
`

type Rect = { x: number; y: number; w: number; h: number }

type PillState = {
    mass: number
    scale: number
    velocity: number
    outgoing: number
}

type Drop = {
    x: number
    y: number
    vx: number
    vy: number
    mass: number
    size: number
    given: number
    source: number
    index: number
    leave: number
    emerged: number
    absorbed: number
    state: 'waiting' | 'flying' | 'absorbing'
    tint: number[] | null
    start: number
    duration: number
    path: number[]
}

type Hover = {
    x: number
    y: number
    w: number
    h: number
    alpha: number
    index: number
}

type Pipeline = {
    program: WebGLProgram
    uniforms: Record<string, WebGLUniformLocation | null>
    buffer: WebGLBuffer
    position: number
}

type Engine = {
    go: (index: number) => void
    refresh: () => void
}

type Settings = {
    animationTime: number
    particleCount: number
    timeVariance: number
    spread: number
    gooeyness: number
    wobble: number
    hoverEffect: boolean
    pillRgb: number[]
    tints: number[][]
    hoverRgb: number[]
    shadow: number
}

const parse = (value: string): number[] => {
    const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(value).trim())
    if (match) {
        const hex =
            match[1].length === 3
                ? match[1].replace(/./g, (digit) => digit + digit)
                : match[1]
        return [0, 2, 4]
            .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
            .concat(1)
    }
    const rgba = /rgba?\(([^)]+)\)/i.exec(String(value))
    if (rgba) {
        const parts = rgba[1].split(',').map((part) => parseFloat(part))
        return [parts[0] / 255, parts[1] / 255, parts[2] / 255, parts[3] ?? 1]
    }
    return [1, 1, 1, 1]
}

const contrastInk = (rgb: number[]) =>
    0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] > 0.55
        ? '#18161d'
        : '#ffffff'

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

const travelEase = (t: number) => {
    const x = clamp01(t)
    return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}

const bezier = (
    a: number,
    b: number,
    c: number,
    d: number,
    t: number,
) => {
    const u = 1 - t
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
}

const UNIFORMS = [
    'uSize',
    'uRatio',
    'uPills',
    'uHover',
    'uDrops',
    'uTails',
    'uTints',
    'uCount',
    'uSmooth',
    'uPill',
    'uHoverColor',
    'uShadow',
]

const compile = (
    gl: WebGL2RenderingContext,
    type: number,
    source: string,
) => {
    const shader = gl.createShader(type)
    if (!shader) throw new Error('Failed to create shader')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    return shader
}

const build = (gl: WebGL2RenderingContext): Pipeline | null => {
    const program = gl.createProgram()
    if (!program) return null
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program)
        return null
    }
    const uniforms: Record<string, WebGLUniformLocation | null> = {}
    for (const name of UNIFORMS) {
        uniforms[name] = gl.getUniformLocation(program, name)
    }
    const buffer = gl.createBuffer()
    if (!buffer) {
        gl.deleteProgram(program)
        return null
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW,
    )
    return {
        program,
        uniforms,
        buffer,
        position: gl.getAttribLocation(program, 'aPosition'),
    }
}

const GooeyNav = ({
    items,
    initialActiveIndex = 0,
    activeIndex,
    onChange,
    onNavigate,
    activeHref,
    color = '#3d8bff',
    activeTextColor,
    hoverColor = 'rgba(24, 24, 27, 0.06)',
    colors = [],
    animationTime = 600,
    particleCount = 15,
    timeVariance = 300,
    spread = 56,
    gooeyness = 0.5,
    wobble = 0.5,
    hoverEffect = true,
    className = '',
    listClassName = '',
    linkClassName = '',
    panelClassName = '',
    childLinkClassName = '',
    dropdownOpenIndex,
    onDropdownHover,
    onDropdownLeave,
    onDropdownToggle,
    onDropdownDismiss,
    renderPanels = true,
    dropdownPanelId,
}: GooeyNavProps) => {
    const [innerIndex, setInnerIndex] = useState(initialActiveIndex)
    const current = Math.min(
        Math.max(0, activeIndex ?? innerIndex),
        Math.max(0, items.length - 1),
    )
    const baseId = useId()
    const controlledDropdown = dropdownOpenIndex !== undefined
    // Remember which active section the open panel belongs to. When the route
    // changes, the derived `openIndex` turns null and the panel closes itself.
    const [openState, setOpenState] = useState<{
        index: number
        active: number
    } | null>(null)
    const openIndex = controlledDropdown
        ? (dropdownOpenIndex ?? null)
        : openState && openState.active === current
          ? openState.index
          : null
    const hoverOpenedRef = useRef(false)
    const closeTimerRef = useRef<number | null>(null)
    const triggerRefs = useRef<(HTMLButtonElement | null)[]>([])
    const stageRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const listRef = useRef<HTMLUListElement>(null)
    const overlayRef = useRef<HTMLUListElement>(null)
    const fallbackRef = useRef<HTMLSpanElement>(null)
    const engineRef = useRef<Engine | null>(null)
    const indexRef = useRef(current)

    const settingsRef = useRef<Settings>({
        animationTime,
        particleCount,
        timeVariance,
        spread,
        gooeyness,
        wobble,
        hoverEffect,
        pillRgb: parse(color),
        tints: colors.map(parse),
        hoverRgb: parse(hoverColor),
        shadow: 0,
    })

    useEffect(() => {
        settingsRef.current = {
            animationTime,
            particleCount,
            timeVariance,
            spread,
            gooeyness,
            wobble,
            hoverEffect,
            pillRgb: parse(color),
            tints: colors.map(parse),
            hoverRgb: parse(hoverColor),
            shadow: 0,
        }
    }, [
        animationTime,
        particleCount,
        timeVariance,
        spread,
        gooeyness,
        wobble,
        hoverEffect,
        color,
        hoverColor,
        colors,
    ])

    const select = (index: number) => {
        if (index === current) return
        if (activeIndex === undefined) setInnerIndex(index)
        onChange?.(index, items[index])
    }

    const clearCloseTimer = () => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current)
            closeTimerRef.current = null
        }
    }

    const openPanel = (index: number) => {
        clearCloseTimer()
        if (controlledDropdown) {
            onDropdownHover?.(index)
            return
        }
        setOpenState({ index, active: current })
    }

    const closePanel = () => {
        clearCloseTimer()
        hoverOpenedRef.current = false
        if (controlledDropdown) {
            onDropdownDismiss?.()
            return
        }
        setOpenState(null)
    }

    const scheduleClose = () => {
        clearCloseTimer()
        if (controlledDropdown) {
            hoverOpenedRef.current = false
            onDropdownLeave?.()
            return
        }
        closeTimerRef.current = window.setTimeout(() => {
            closeTimerRef.current = null
            hoverOpenedRef.current = false
            setOpenState(null)
        }, HOVER_CLOSE_DELAY)
    }

    useEffect(() => {
        return () => {
            if (closeTimerRef.current !== null) {
                window.clearTimeout(closeTimerRef.current)
            }
        }
    }, [])

    useEffect(() => {
        if (openIndex === null) return
        // In controlled mode the host renders the panel, so it owns dismissal.
        if (controlledDropdown) return

        const handlePointerDown = (event: PointerEvent) => {
            if (stageRef.current?.contains(event.target as Node)) return
            setOpenState(null)
            hoverOpenedRef.current = false
        }

        document.addEventListener('pointerdown', handlePointerDown)
        return () =>
            document.removeEventListener('pointerdown', handlePointerDown)
    }, [openIndex, controlledDropdown])

    useLayoutEffect(() => {
        const stage = stageRef.current
        const canvas = canvasRef.current
        const list = listRef.current
        const overlay = overlayRef.current
        const fallback = fallbackRef.current
        if (!stage || !canvas || !list || !overlay || !fallback) return

        const reduced = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches
        const gl = canvas.getContext('webgl2', {
            alpha: true,
            premultipliedAlpha: true,
            antialias: false,
        })
        const pipeline = gl ? build(gl) : null
        fallback.style.display = pipeline ? 'none' : 'block'
        canvas.style.display = pipeline ? 'block' : 'none'

        const view = { width: 0, height: 0 }
        let rects: Rect[] = []
        let target = -1
        const pills = new Map<number, PillState>()
        const drops: Drop[] = []
        const hover: Hover = { x: 0, y: 0, w: 0, h: 0, alpha: 0, index: -1 }
        const pillData = new Float32Array(MAX_PILLS * 4)
        const dropData = new Float32Array(MAX_DROPS * 4)
        const tailData = new Float32Array(MAX_DROPS * 2)
        const tintData = new Float32Array(MAX_DROPS * 3)
        let raf = 0
        let last = 0
        let disposed = false

        const measure = () => {
            const box = stage.getBoundingClientRect()
            const ratio = Math.min(window.devicePixelRatio || 1, 2)
            view.width = box.width
            view.height = box.height
            const outerWidth = box.width + MARGIN * 2
            const outerHeight = box.height + MARGIN * 2
            Object.assign(canvas.style, {
                left: `${-MARGIN}px`,
                top: `${-MARGIN}px`,
                width: `${outerWidth}px`,
                height: `${outerHeight}px`,
            })
            const width = Math.max(1, Math.round(outerWidth * ratio))
            const height = Math.max(1, Math.round(outerHeight * ratio))
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width
                canvas.height = height
            }
            rects = Array.from(list.children).map((item) => {
                const rect = item.getBoundingClientRect()
                return {
                    x: rect.left - box.left,
                    y: rect.top - box.top,
                    w: rect.width,
                    h: rect.height,
                }
            })
        }

        const trace = (
            boxes: { cx: number; cy: number; hw: number; hh: number }[],
            blobs: { x: number; y: number; r: number; tx: number; ty: number }[],
            smooth: number,
        ) => {
            const field = (x: number, y: number) => {
                let d = 1e5
                const merge = (value: number) => {
                    const h = clamp01(0.5 + (0.5 * (value - d)) / smooth)
                    d = value + (d - value) * h - smooth * h * (1 - h)
                }
                for (const box of boxes) {
                    const r = Math.min(box.hw, box.hh)
                    const qx = Math.abs(x - box.cx) - box.hw + r
                    const qy = Math.abs(y - box.cy) - box.hh + r
                    const k = 4.5
                    merge(
                        Math.pow(
                            Math.pow(Math.max(qx, 0), k) +
                                Math.pow(Math.max(qy, 0), k),
                            1 / k,
                        ) +
                            Math.min(Math.max(qx, qy), 0) -
                            r,
                    )
                }
                for (const blob of blobs) {
                    const px = x - blob.x
                    const py = y - blob.y
                    const bx = -blob.tx
                    const by = -blob.ty
                    const span = bx * bx + by * by
                    const h =
                        span > 0.0001
                            ? clamp01((px * bx + py * by) / span)
                            : 0
                    const value = Math.hypot(px - bx * h, py - by * h) - blob.r
                    if (value > d + smooth) continue
                    merge(value)
                }
                return d
            }
            const step = 2
            const parts: string[] = []
            for (let y = 0; y < view.height; y += 1) {
                const cy = y + 0.5
                let previous = field(0, cy)
                let start = previous < 0 ? 0 : null
                for (let x = step; x <= view.width + step; x += step) {
                    const value = field(Math.min(x, view.width), cy)
                    if (previous < 0 !== value < 0) {
                        const cross =
                            x - step + (step * previous) / (previous - value)
                        if (value < 0) start = cross
                        else if (start !== null) {
                            parts.push(
                                `M${start.toFixed(1)},${y}H${cross.toFixed(1)}V${y + 1}H${start.toFixed(1)}Z`,
                            )
                            start = null
                        }
                    }
                    previous = value
                }
                if (start !== null) {
                    parts.push(
                        `M${start.toFixed(1)},${y}H${view.width}V${y + 1}H${start.toFixed(1)}Z`,
                    )
                }
            }
            return parts.join('')
        }

        const pill = (index: number): PillState => {
            let state = pills.get(index)
            if (!state) {
                state = { mass: 0, scale: 0, velocity: 0, outgoing: 0 }
                pills.set(index, state)
            }
            return state
        }

        const shape = (index: number, amount: number) => {
            const rect = rects[index]
            if (!rect || amount <= 0.002) return null
            const h =
                rect.h *
                Math.min(1.08, 0.42 + 0.58 * Math.sqrt(Math.max(0, amount)))
            const w = Math.max(h, rect.w * Math.max(0, amount) ** 0.75)
            return {
                x: rect.x + rect.w / 2 - w / 2,
                y: rect.y + rect.h / 2 - h / 2,
                w,
                h,
            }
        }

        const plan = (
            drop: Drop,
            index: number,
            now: number,
            fresh: boolean,
        ) => {
            const s = settingsRef.current
            const rect = rects[index]
            if (!rect) return
            const reach = Math.max(0, s.spread)
            const ex = rect.x + rect.w / 2 + (Math.random() - 0.5) * rect.w * 0.45
            const ey = rect.y + rect.h / 2 + (Math.random() - 0.5) * rect.h * 0.2
            const base = Math.max(0.15, s.animationTime / 1000)
            const variance =
                (Math.random() - 0.5) * (Math.max(0, s.timeVariance) / 1000)
            const duration = Math.max(
                0.15,
                base * (0.62 + Math.random() * 0.32) + variance * 0.6,
            )
            const out = Math.random() * Math.PI * 2
            const into = Math.random() * Math.PI * 2
            const burst = reach * (0.7 + Math.random() * 0.6)
            const swing = reach * (0.55 + Math.random() * 0.55)
            const carry = Math.min(duration / 3, 0.12)
            drop.index = index
            drop.start = now
            drop.duration = duration
            drop.path = [
                drop.x,
                drop.y,
                fresh ? drop.x + Math.cos(out) * burst * 1.6 : drop.x + drop.vx * carry,
                fresh ? drop.y + Math.sin(out) * burst * 1.6 : drop.y + drop.vy * carry,
                ex + Math.cos(into) * swing * 1.5,
                ey + Math.sin(into) * swing * 1.5,
                ex,
                ey,
            ]
        }

        const emit = (from: number, to: number, now: number) => {
            const s = settingsRef.current
            const source = pills.get(from)
            const rect = rects[from]
            if (!source || !rect || !rects[to]) return
            const available = source.mass - source.outgoing
            if (available <= 0.002) return
            const room = MAX_DROPS - drops.length
            const count = Math.min(
                room,
                Math.max(1, Math.round(Math.max(1, s.particleCount) * available)),
            )
            if (count <= 0) return
            const window = Math.max(0.15, s.animationTime / 1000) * 0.16
            for (let i = 0; i < count; i++) {
                const mass = available / count
                source.outgoing += mass
                drops.push({
                    x: rect.x + rect.w / 2 + (Math.random() - 0.5) * rect.w * 0.6,
                    y: rect.y + rect.h / 2 + (Math.random() - 0.5) * rect.h * 0.3,
                    vx: 0,
                    vy: 0,
                    mass,
                    size: 0.8 + Math.random() * 0.4,
                    given: 0,
                    source: from,
                    index: to,
                    leave: now + Math.random() * window * 1000,
                    emerged: 0,
                    absorbed: 0,
                    state: 'waiting',
                    tint: s.tints.length
                        ? s.tints[Math.floor(Math.random() * s.tints.length)]
                        : null,
                    start: 0,
                    duration: 0,
                    path: [],
                })
            }
        }

        const render = () => {
            const s = settingsRef.current
            const height = rects[target]?.h ?? rects[0]?.h ?? 36
            const smooth = height * (0.18 + 0.5 * clamp01(s.gooeyness))
            const boxes: {
                cx: number
                cy: number
                hw: number
                hh: number
            }[] = []
            const blobs: {
                x: number
                y: number
                r: number
                tx: number
                ty: number
                tint: number[] | null
            }[] = []
            for (const [index, state] of pills) {
                const box = shape(index, state.scale)
                if (box) {
                    boxes.push({
                        cx: box.x + box.w / 2,
                        cy: box.y + box.h / 2,
                        hw: box.w / 2,
                        hh: box.h / 2,
                    })
                }
            }
            for (const drop of drops) {
                if (drop.state === 'waiting') continue
                const radius =
                    0.26 *
                    height *
                    drop.size *
                    Math.min(drop.emerged, 1 - drop.absorbed)
                if (radius <= 0.05) continue
                const speed = Math.hypot(drop.vx, drop.vy)
                const length = Math.min(radius * 1.1, speed * 0.018)
                blobs.push({
                    x: drop.x,
                    y: drop.y,
                    r: radius,
                    tx: speed > 0.01 ? (drop.vx / speed) * length : 0,
                    ty: speed > 0.01 ? (drop.vy / speed) * length : 0,
                    tint: drop.tint,
                })
            }

            overlay.style.clipPath = `path('${trace(boxes, blobs, smooth) || 'M0,0Z'}')`
            overlay.style.visibility = 'visible'

            if (!pipeline || !gl) {
                const box = shape(target, 1)
                if (box) {
                    fallback.style.transform = `translate(${box.x.toFixed(2)}px, ${box.y.toFixed(2)}px)`
                    fallback.style.width = `${box.w}px`
                    fallback.style.height = `${box.h}px`
                }
                fallback.style.opacity = box ? '1' : '0'
                return
            }

            let slot = 0
            for (const box of boxes) {
                if (slot >= MAX_PILLS) break
                pillData[slot * 4] = box.cx + MARGIN
                pillData[slot * 4 + 1] = box.cy + MARGIN
                pillData[slot * 4 + 2] = box.hw
                pillData[slot * 4 + 3] = box.hh
                slot += 1
            }
            pillData.fill(0, slot * 4)
            let count = 0
            for (const blob of blobs) {
                if (count >= MAX_DROPS) break
                dropData[count * 4] = blob.x + MARGIN
                dropData[count * 4 + 1] = blob.y + MARGIN
                dropData[count * 4 + 2] = blob.r
                dropData[count * 4 + 3] = 0
                tailData[count * 2] = blob.tx
                tailData[count * 2 + 1] = blob.ty
                const tint = blob.tint || s.pillRgb
                tintData[count * 3] = tint[0]
                tintData[count * 3 + 1] = tint[1]
                tintData[count * 3 + 2] = tint[2]
                count += 1
            }

            const { program, uniforms, buffer, position } = pipeline
            gl.viewport(0, 0, canvas.width, canvas.height)
            gl.clearColor(0, 0, 0, 0)
            gl.clear(gl.COLOR_BUFFER_BIT)
            gl.useProgram(program)
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
            gl.enableVertexAttribArray(position)
            gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
            gl.uniform2f(
                uniforms.uSize,
                view.width + MARGIN * 2,
                view.height + MARGIN * 2,
            )
            gl.uniform1f(
                uniforms.uRatio,
                canvas.width / Math.max(1, view.width + MARGIN * 2),
            )
            gl.uniform4fv(uniforms.uPills, pillData)
            gl.uniform4f(
                uniforms.uHover,
                hover.x + MARGIN,
                hover.y + MARGIN,
                hover.w / 2,
                hover.h / 2,
            )
            gl.uniform4fv(uniforms.uDrops, dropData)
            gl.uniform2fv(uniforms.uTails, tailData)
            gl.uniform3fv(uniforms.uTints, tintData)
            gl.uniform1i(uniforms.uCount, count)
            gl.uniform1f(uniforms.uSmooth, smooth)
            gl.uniform3f(
                uniforms.uPill,
                s.pillRgb[0],
                s.pillRgb[1],
                s.pillRgb[2],
            )
            gl.uniform4f(
                uniforms.uHoverColor,
                s.hoverRgb[0],
                s.hoverRgb[1],
                s.hoverRgb[2],
                s.hoverRgb[3] * hover.alpha,
            )
            gl.uniform1f(uniforms.uShadow, s.shadow)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        }

        const frame = (now: number) => {
            raf = 0
            const s = settingsRef.current
            const dt = Math.min(0.05, (now - last) / 1000 || 0)
            last = now
            const emergeTime = 0.09
            const absorbTime = 0.12

            for (let i = drops.length - 1; i >= 0; i--) {
                const drop = drops[i]
                if (drop.state === 'waiting') {
                    if (now < drop.leave) continue
                    drop.state = 'flying'
                    plan(drop, drop.index, now, true)
                }
                if (drop.state === 'flying') {
                    drop.emerged = Math.min(1, drop.emerged + dt / emergeTime)
                    const source = pills.get(drop.source)
                    if (source && drop.given < drop.mass) {
                        const step = Math.min(
                            drop.mass * (dt / emergeTime),
                            drop.mass - drop.given,
                        )
                        source.mass = Math.max(0, source.mass - step)
                        source.outgoing = Math.max(0, source.outgoing - step)
                        drop.given += step
                    }
                    const t = clamp01((now - drop.start) / 1000 / drop.duration)
                    const eased = travelEase(t)
                    const [x0, y0, x1, y1, x2, y2, x3, y3] = drop.path
                    const x = bezier(x0, x1, x2, x3, eased)
                    const y = bezier(y0, y1, y2, y3, eased)
                    if (dt > 0) {
                        drop.vx = (x - drop.x) / dt
                        drop.vy = (y - drop.y) / dt
                    }
                    drop.x = x
                    drop.y = y
                    if (t >= 1) drop.state = 'absorbing'
                }
                if (drop.state === 'absorbing') {
                    const step = Math.min(1 - drop.absorbed, dt / absorbTime)
                    drop.absorbed += step
                    drop.vx *= 0.8
                    drop.vy *= 0.8
                    const host = pill(drop.index)
                    host.mass = Math.min(1, host.mass + drop.mass * step)
                    if (drop.absorbed >= 1) drops.splice(i, 1)
                }
            }

            const zeta = reduced ? 1 : 1 - 0.72 * clamp01(s.wobble)
            const omega = 26
            const steps = Math.max(1, Math.ceil(dt / (1 / 240)))
            const h = dt / steps
            for (const [index, state] of pills) {
                for (let n = 0; n < steps; n++) {
                    state.velocity +=
                        (omega * omega * (state.mass - state.scale) -
                            2 * zeta * omega * state.velocity) *
                        h
                    state.scale += state.velocity * h
                }
                if (
                    index !== target &&
                    state.mass <= 0.002 &&
                    state.outgoing <= 0.002 &&
                    Math.abs(state.scale) < 0.004
                ) {
                    pills.delete(index)
                }
            }

            if (hover.index >= 0 && rects[hover.index]) {
                const rect = rects[hover.index]
                const k = 1 - Math.exp(-dt / 0.06)
                hover.x += (rect.x + rect.w / 2 - hover.x) * k
                hover.y += (rect.y + rect.h / 2 - hover.y) * k
                hover.w += (rect.w - hover.w) * k
                hover.h += (rect.h - hover.h) * k
            }
            const hoverGoal =
                s.hoverEffect && hover.index >= 0 && hover.index !== target
                    ? 1
                    : 0
            hover.alpha += (hoverGoal - hover.alpha) * (1 - Math.exp(-dt / 0.08))

            render()

            const host = pills.get(target)
            const resting =
                drops.length === 0 &&
                pills.size === 1 &&
                !!host &&
                Math.abs(host.mass - host.scale) < 0.0008 &&
                Math.abs(host.velocity) < 0.004
            const hoverRect = rects[hover.index]
            const hovering =
                Math.abs(hoverGoal - hover.alpha) > 0.003 ||
                (!!hoverRect &&
                    Math.abs(hoverRect.x + hoverRect.w / 2 - hover.x) +
                        Math.abs(hoverRect.w - hover.w) >
                        0.1)
            if (!resting || hovering) raf = requestAnimationFrame(frame)
            else if (host) {
                host.mass = 1
                host.scale = 1
                host.velocity = 0
                hover.alpha = hoverGoal
                render()
            }
        }

        const wake = () => {
            if (raf || disposed) return
            last = performance.now()
            raf = requestAnimationFrame(frame)
        }

        const settle = (index: number) => {
            pills.clear()
            drops.length = 0
            target = index
            const state = pill(index)
            state.mass = 1
            state.scale = 1
            state.velocity = 0
            render()
        }

        const go = (index: number, animate: boolean) => {
            if (index === target) return
            if (!rects[index] || !animate || reduced || target < 0) {
                settle(index)
                return
            }
            const now = performance.now()
            target = index
            pill(index)
            for (const drop of drops) {
                drop.index = index
                if (drop.state === 'flying') plan(drop, index, now, false)
                if (drop.state === 'absorbing') {
                    drop.state = 'flying'
                    drop.mass *= 1 - drop.absorbed
                    drop.absorbed = 0
                    plan(drop, index, now, false)
                }
            }
            for (const from of [...pills.keys()]) {
                if (from !== index) emit(from, index, now)
            }
            wake()
        }

        const onOver = (event: PointerEvent) => {
            const targetNode = event.target as Element
            const item = targetNode.closest('[data-gooey-index]')
            if (!item || !list.contains(item)) return
            const index = Number((item as HTMLElement).dataset.gooeyIndex)
            const rect = rects[index]
            if (!rect) return
            if (hover.alpha < 0.01) {
                hover.x = rect.x + rect.w / 2
                hover.y = rect.y + rect.h / 2
                hover.w = rect.w
                hover.h = rect.h
            }
            hover.index = index
            wake()
        }

        const onLeave = () => {
            hover.index = -1
            wake()
        }

        const resizeObserver = new ResizeObserver(() => {
            measure()
            if (!drops.length) settle(target < 0 ? indexRef.current : target)
            else render()
        })
        resizeObserver.observe(stage)
        resizeObserver.observe(list)

        list.addEventListener('pointerover', onOver)
        list.addEventListener('pointerleave', onLeave)

        measure()
        settle(indexRef.current)
        document.fonts?.ready.then(() => {
            if (disposed) return
            measure()
            if (!drops.length) settle(target)
        })

        engineRef.current = {
            go: (index: number) => go(index, true),
            refresh: () => {
                render()
                wake()
            },
        }

        return () => {
            disposed = true
            cancelAnimationFrame(raf)
            resizeObserver.disconnect()
            list.removeEventListener('pointerover', onOver)
            list.removeEventListener('pointerleave', onLeave)
            if (gl && pipeline) {
                gl.deleteBuffer(pipeline.buffer)
                gl.deleteProgram(pipeline.program)
            }
            engineRef.current = null
        }
    }, [items.length])

    useEffect(() => {
        indexRef.current = current
        engineRef.current?.go(current)
    }, [current])

    useEffect(() => {
        engineRef.current?.refresh()
    }, [color, gooeyness])

    const activeText = activeTextColor || contrastInk(parse(color))
    const stageStyle = {
        '--gooey-nav-pill': color,
        '--gooey-nav-active-ink': activeText,
    } as CSSProperties

    return (
        <div
            ref={stageRef}
            className={`gooey-nav__stage ${className}`.trim()}
            style={stageStyle}
        >
            <canvas
                ref={canvasRef}
                className="gooey-nav__canvas"
                aria-hidden="true"
            />
            <span
                ref={fallbackRef}
                className="gooey-nav__fallback"
                aria-hidden="true"
            />
            <ul ref={listRef} className={listClassName}>
                {items.map((item, index) => {
                    const children = item.children ?? []
                    const hasChildren = children.length > 0
                    const open = openIndex === index
                    const panelId = `${baseId}-menu-${index}`
                    const controlsId = controlledDropdown
                        ? (dropdownPanelId ?? `${baseId}-menu-panel`)
                        : panelId

                    return (
                        <li
                            key={item.label}
                            data-gooey-index={index}
                            data-active={index === current ? '' : undefined}
                            className="relative"
                            onPointerEnter={(event) => {
                                if (event.pointerType !== 'mouse') return
                                if (!hasChildren) {
                                    if (openIndex !== null) scheduleClose()
                                    return
                                }
                                hoverOpenedRef.current = true
                                openPanel(index)
                            }}
                            onPointerLeave={(event) => {
                                if (!hasChildren) return
                                if (event.pointerType !== 'mouse') return
                                scheduleClose()
                            }}
                            onBlur={(event) => {
                                if (!hasChildren) return
                                if (controlledDropdown) return
                                if (
                                    event.currentTarget.contains(
                                        event.relatedTarget as Node,
                                    )
                                ) {
                                    return
                                }
                                setOpenState((value) =>
                                    value?.index === index ? null : value,
                                )
                            }}
                            onKeyDown={(event) => {
                                if (!hasChildren) return
                                if (event.key !== 'Escape' || !open) return
                                event.stopPropagation()
                                closePanel()
                                triggerRefs.current[index]?.focus()
                            }}
                        >
                            {hasChildren ? (
                                <div className={`inline-flex items-stretch !gap-0 !px-0 !py-0 ${linkClassName}`.trim()}>
                                    <a
                                        href={item.href}
                                        className="inline-flex items-center px-2.5 py-2 focus-visible:outline-none"
                                        aria-current={index === current ? 'page' : undefined}
                                        onClick={(event) => {
                                            if (!isPlainClick(event)) return
                                            event.preventDefault()
                                            hoverOpenedRef.current = false
                                            if (openIndex !== null) closePanel()
                                            select(index)
                                            if (item.href) onNavigate?.(item.href)
                                        }}
                                    >
                                        <span>{item.label}</span>
                                    </a>
                                    <button
                                        ref={(node) => {
                                            triggerRefs.current[index] = node
                                        }}
                                        type="button"
                                        className="-ml-1 inline-flex items-center py-2 pr-2.5 pl-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#006dfc]/60"
                                        aria-haspopup="menu"
                                        aria-expanded={open}
                                        aria-controls={controlsId}
                                        aria-label={`${item.label} menu`}
                                        onClick={(event) => {
                                            if (!isPlainClick(event)) return
                                            event.preventDefault()
                                            hoverOpenedRef.current = false
                                            if (controlledDropdown) {
                                                onDropdownToggle?.(index, !open)
                                                return
                                            }
                                            if (open) closePanel()
                                            else openPanel(index)
                                        }}
                                        onKeyDown={(event) => {
                                            if (event.key === 'ArrowDown' && !open) {
                                                event.preventDefault()
                                                if (controlledDropdown) onDropdownToggle?.(index, true)
                                                else openPanel(index)
                                            }
                                        }}
                                    >
                                        <svg
                                            aria-hidden="true"
                                            viewBox="0 0 20 20"
                                            fill="currentColor"
                                            className={`size-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
                                        >
                                            <path
                                                fillRule="evenodd"
                                                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                                                clipRule="evenodd"
                                            />
                                        </svg>
                                    </button>
                                </div>
                            ) : (
                                <a
                                    href={item.href}
                                    className={linkClassName}
                                    aria-current={
                                        index === current ? 'page' : undefined
                                    }
                                    onClick={(event) => {
                                        if (!isPlainClick(event)) return
                                        event.preventDefault()
                                        if (openIndex !== null) closePanel()
                                        select(index)
                                        if (item.href) onNavigate?.(item.href)
                                    }}
                                >
                                    {item.label}
                                </a>
                            )}

                            {hasChildren && renderPanels && (
                                <div
                                    id={panelId}
                                    inert={!open}
                                    aria-hidden={!open}
                                    className={`${defaultPanelClassName} ${
                                        item.align === 'end'
                                            ? 'right-0'
                                            : 'left-0'
                                    } origin-top transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${
                                        open
                                            ? 'pointer-events-auto translate-y-0 opacity-100'
                                            : 'pointer-events-none -translate-y-1 opacity-0'
                                    } ${panelClassName}`.trim()}
                                >
                                    <ul className="flex flex-col gap-0.5">
                                        {children.map((child, childIndex) => {
                                            const showGroup =
                                                Boolean(child.group) &&
                                                child.group !==
                                                    children[childIndex - 1]
                                                        ?.group

                                            return (
                                                <li
                                                    key={`${child.href}-${childIndex}`}
                                                >
                                                    {showGroup && (
                                                        <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-400">
                                                            {child.group}
                                                        </p>
                                                    )}
                                                    <a
                                                        href={child.href}
                                                        aria-current={
                                                            child.href ===
                                                            activeHref
                                                                ? 'page'
                                                                : undefined
                                                        }
                                                        className={`${defaultChildLinkClassName} ${childLinkClassName}`.trim()}
                                                        onClick={(event) => {
                                                            if (
                                                                !isPlainClick(
                                                                    event,
                                                                )
                                                            ) {
                                                                return
                                                            }
                                                            event.preventDefault()
                                                            closePanel()
                                                            select(index)
                                                            onNavigate?.(
                                                                child.href,
                                                            )
                                                        }}
                                                    >
                                                        {child.icon}
                                                        <span className="flex min-w-0 flex-col">
                                                            <span className="truncate">
                                                                {child.label}
                                                            </span>
                                                        </span>
                                                        {child.badgeCount !== undefined &&
                                                            child.badgeCount > 0 && (
                                                                <>
                                                                    <span
                                                                        aria-hidden="true"
                                                                        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white"
                                                                    >
                                                                        {child.badgeCount > 99
                                                                            ? '99+'
                                                                            : child.badgeCount}
                                                                    </span>
                                                                    <span className="sr-only">
                                                                        {child.badgeCount}{' '}
                                                                        {child.badgeLabel ??
                                                                            'notifications'}
                                                                    </span>
                                                                </>
                                                            )}
                                                    </a>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                </div>
                            )}
                        </li>
                    )
                })}
            </ul>
            <ul
                ref={overlayRef}
                className={`${listClassName} gooey-nav__list--active`.trim()}
                aria-hidden="true"
            >
                {items.map((item) => {
                    const hasChildren = Boolean(item.children?.length)
                    return (
                        <li key={item.label} className="relative">
                            {hasChildren ? (
                                <div className={`inline-flex items-stretch !gap-0 !px-0 !py-0 ${linkClassName}`.trim()}>
                                    <span className="inline-flex items-center px-2.5 py-2">
                                        <span>{item.label}</span>
                                    </span>
                                    <span className="-ml-1 inline-flex items-center py-2 pr-2.5 pl-1">
                                        <svg
                                            aria-hidden="true"
                                            viewBox="0 0 20 20"
                                            fill="currentColor"
                                            className="size-3.5 shrink-0"
                                        >
                                            <path
                                                fillRule="evenodd"
                                                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                                                clipRule="evenodd"
                                            />
                                        </svg>
                                    </span>
                                </div>
                            ) : (
                                <span className={linkClassName}>
                                    {item.label}
                                </span>
                            )}
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}

export default GooeyNav
