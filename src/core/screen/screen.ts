// The viewport and its breakpoints, without a framework: the Vue `useScreen` and the React `useScreen` both read the
// one window-size source below, so every component of an app sees the same size and one listener serves them all.

export interface IScreenSize extends Array<number> {}
export interface IScreen {
    get size(): number[]
    get isExtraSmall(): boolean
    get isSmall(): boolean
    get isMedium(): boolean
    get isLarge(): boolean
    get isExtraLarge(): boolean
    get isExtraExtraLarge(): boolean
    get layout(): string
    updateSize(newSize: IScreenSize): void
    isSize(size: string): boolean
}

/**
 * The breakpoints, by minimum width. One shared object: an app overrides a breakpoint by assigning its key (the Vue
 * screen plugin's `sizes` option does), and every screen of either layer reads the new width on its next read.
 */
export const SCREEN_SIZES = {
    xs: 0,
    sm: 576,
    md: 768,
    lg: 992,
    xl: 1200,
    xxl: 1400,
} as Record<string, number>

/**
 * The viewport as [width, height]. Guarded, so the module works outside a DOM (SSR, a Node script importing
 * the UI barrel) instead of throwing on `window`: without one it reports [0, 0], the smallest breakpoint —
 * the same mobile-first assumption the CSS starts from.
 */
export function getWindowSize(): IScreenSize {
    return typeof window === "undefined" ? [0, 0] : [window.innerWidth, window.innerHeight]
}

/**
 * The breakpoints of `size`: a size, or a function that reads it, so a getter follows a size a framework keeps.
 * `updateSize` assigns the shared window-size source unless another is given.
 */
export function screenOf(
    size: IScreenSize | (() => IScreenSize),
    updateSize: (newSize: IScreenSize) => void = (newSize = getWindowSize()) => windowSizeSource().set(newSize)
): IScreen {
    const read = typeof size === "function" ? size : () => size
    return {
        get size() {
            return read()
        },
        get isExtraSmall() {
            return this.size[0]! >= SCREEN_SIZES.xs!
        },
        get isSmall() {
            return this.size[0]! >= SCREEN_SIZES.sm!
        },
        get isMedium() {
            return this.size[0]! >= SCREEN_SIZES.md!
        },
        get isLarge() {
            return this.size[0]! >= SCREEN_SIZES.lg!
        },
        get isExtraLarge() {
            return this.size[0]! >= SCREEN_SIZES.xl!
        },
        get isExtraExtraLarge() {
            return this.size[0]! >= SCREEN_SIZES.xxl!
        },
        get layout() {
            return this.isExtraExtraLarge ? "xxl" : this.isExtraLarge ? "xl" : this.isLarge ? "lg" : this.isMedium ? "md" : this.isSmall ? "sm" : "xs"
        },
        isSize(sizeToCheck: string) {
            return this.size[0]! >= SCREEN_SIZES[sizeToCheck]!
        },
        updateSize,
    }
}

/** the window's size, shared by everything that shows it */
export type WindowSizeSource = {
    /**
     * the current size: the same array until the size is assigned again. While nothing subscribes it reads the window
     * again, so a size assigned then gives way to the window's.
     */
    get(): IScreenSize
    /** assigns the size and tells every listener */
    set(size: IScreenSize): void
    /**
     * calls `listener` with each size assigned from now on; returns the unsubscribe. The first listener starts the
     * window's resize and orientationchange subscription, debounced by 250 ms, and the last one to leave stops it.
     */
    subscribe(listener: (size: IScreenSize) => void): () => void
}

const RESIZE_DEBOUNCE = 250

function debounce(fn: () => void, wait: number): { (): void; cancel(): void } {
    let timer: ReturnType<typeof setTimeout> | undefined
    const debounced = () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(fn, wait)
    }
    debounced.cancel = () => clearTimeout(timer)
    return debounced
}

function createWindowSizeSource(): WindowSizeSource {
    let current = getWindowSize()
    // one entry per subscription, so the same function subscribed twice is two subscribers
    const listeners = new Set<{ listener: (size: IScreenSize) => void }>()
    let detach: (() => void) | undefined

    const set = (size: IScreenSize) => {
        current = size
        // a copy: a listener subscribed during this notification hears the next one
        ;[...listeners].forEach(({ listener }) => listener(size))
    }
    // with nobody subscribed nothing keeps `current` up to date: read the window again, keeping the array while the
    // size is the same, so a reader comparing snapshots sees no change. Without a window there is nothing to read, and
    // an assigned size stays.
    const refresh = () => {
        const size = getWindowSize()
        if (size[0] !== current[0] || size[1] !== current[1]) current = size
    }
    function attach(): (() => void) | undefined {
        if (typeof window === "undefined") return undefined
        // every event assigns a new array, as a resize always did, so a watcher of the size hears each one
        const update = debounce(() => set(getWindowSize()), RESIZE_DEBOUNCE)
        window.addEventListener("resize", update)
        window.addEventListener("orientationchange", update)
        return () => {
            update.cancel()
            window.removeEventListener("resize", update)
            window.removeEventListener("orientationchange", update)
        }
    }

    return {
        get() {
            if (!listeners.size && typeof window !== "undefined") refresh()
            return current
        },
        set,
        subscribe(listener) {
            if (!listeners.size) {
                refresh()
                detach = attach()
            }
            const entry = { listener }
            listeners.add(entry)
            return () => {
                if (!listeners.delete(entry) || listeners.size) return
                detach?.()
                detach = undefined
            }
        },
    }
}

// The window size is global state, so every consumer shares ONE source — a per-component subscription would only
// update for whoever owns the resize listener. Created lazily, so importing this module stays side-effect free.
let source: WindowSizeSource | undefined

/** the app's one window-size source, created on first use; safe without a window, where it reports [0, 0] */
export function windowSizeSource(): WindowSizeSource {
    return (source ??= createWindowSizeSource())
}
