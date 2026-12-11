import { RESULT_MAX_HEIGHT, resultPlacement, type AnchorRect, type ResultStyle } from "./autocomplete"

// What an autocomplete's framework layer reads from the DOM to place its result panel. No framework here, and nothing
// runs on import: each function is called with an element a framework layer rendered, so there is a document then. The
// one that may run before (getViewport) answers without a window.

/**
 * the box the panel aligns to: the nearest `.rg-anchor` around the input (a multi-value field, whose chips and add-field
 * share one border), else the whole `.input-group` when the input sits in one, else the input
 */
export function getAnchor(input?: HTMLElement): HTMLElement | undefined {
    return (input?.closest?.(".rg-anchor") as HTMLElement | null) || (input?.closest?.(".input-group") as HTMLElement | null) || input
}
/** the fixed panel's containing block: the viewport without its scrollbars; zero without a window */
export function getViewport(): { width: number; height: number } {
    if (typeof window === "undefined") {
        return { width: 0, height: 0 }
    }
    const root = document.documentElement
    return { width: root?.clientWidth || window.innerWidth || 0, height: root?.clientHeight || window.innerHeight || 0 }
}
/**
 * whether any part of `rect` is still shown by every scroll container (overflow other than visible) around `el`.
 * The walk ends at a `position: fixed` ancestor: nothing above it in the tree clips it (a modal rendered in
 * place inside a card or a scrollable list), though it can still clip its own content. A fixed `el` has no
 * clipping ancestor at all.
 */
export function isVisibleInScrollParents(el: HTMLElement, rect: Pick<AnchorRect, "top" | "bottom" | "left" | "right">): boolean {
    if (getComputedStyle(el).position === "fixed") {
        return true
    }
    for (let parent = el.parentElement; parent && parent !== document.body && parent !== document.documentElement; parent = parent.parentElement) {
        const { overflowX, overflowY, position } = getComputedStyle(parent)
        if (overflowX !== "visible" || overflowY !== "visible") {
            const clip = parent.getBoundingClientRect()
            if (rect.bottom <= clip.top || rect.top >= clip.bottom || rect.right <= clip.left || rect.left >= clip.right) {
                return false
            }
        }
        if (position === "fixed") {
            break
        }
    }
    return true
}
/**
 * The height the panel wants, whatever the room around it leaves it; 0 for no panel, or one bound to a component
 * rather than an element. Measured without the limit of the room around it, and restored before anything paints: a
 * panel limited to a cramped room measures as a fit there, and would never discover the roomier side. A panel that is
 * visibility:hidden rather than display:none measures while closed too.
 */
export function measureResult(el?: HTMLElement | null): number {
    if (!el?.style) {
        return 0
    }
    const limit = el.style.maxHeight
    el.style.maxHeight = RESULT_MAX_HEIGHT
    const height = el.offsetHeight
    el.style.maxHeight = limit
    return height
}
/** {@link resultPlacement} for the panel of `input`, read from the DOM now */
export function placeResult(input: HTMLElement | undefined | null, { resultHeight, isOpen }: { resultHeight: number; isOpen: boolean }): ResultStyle {
    const anchor = getAnchor(input ?? undefined)
    const rect = anchor?.getBoundingClientRect?.()
    return resultPlacement({
        anchorRect: rect,
        viewport: getViewport(),
        resultHeight,
        isOpen,
        anchorVisible: !anchor || !rect || isVisibleInScrollParents(anchor, rect),
    })
}

// what the arrow keys reach in a footer: its enabled controls, in document order
const FOOTER_ACTIONS =
    'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
/** the actions in the panel's `.rg-autocomplete__footer`, in document order; none for no panel or no footer */
export function footerActions(panel?: HTMLElement | null): Array<HTMLElement> {
    const footer = panel?.querySelector?.(".rg-autocomplete__footer")
    return footer ? [...footer.querySelectorAll<HTMLElement>(FOOTER_ACTIONS)] : []
}
/**
 * focuses the footer action at `index` in `panel`, or, at `-1`, `input` — but only while the focus is still in the
 * panel: a click elsewhere that closed it keeps the focus where it went
 */
export function focusFooterAction(input: HTMLElement | undefined | null, panel: HTMLElement | undefined | null, index: number): void {
    if (index >= 0) {
        footerActions(panel)[index]?.focus()
    } else if (typeof document !== "undefined" && panel?.contains?.(document.activeElement)) {
        input?.focus()
    }
}

const nextFrame = (cb: () => void): number =>
    typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : (setTimeout(cb, 16) as unknown as number)
const cancelFrame = (id: number): void => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id))

/**
 * A fixed panel does not travel with the page: whatever moves the control — a scroll, a resize, a message appearing
 * above it, a section expanding, an image loading — has to be followed by hand. This checks the anchor's box once per
 * frame and calls `moved` when that box (or the viewport) changed, the first frame included; it stops by itself once
 * `active()` turns false. Returns the stop.
 */
export function followAnchor(input: () => HTMLElement | undefined | null, moved: () => void, active: () => boolean = () => true): () => void {
    let frame = 0
    let lastLayout = ""
    function follow(): void {
        frame = 0
        if (!active()) {
            return
        }
        const rect = getAnchor(input() ?? undefined)?.getBoundingClientRect?.()
        const { width, height } = getViewport()
        const layout = rect ? `${rect.top},${rect.left},${rect.width},${rect.height},${width},${height}` : ""
        if (layout !== lastLayout) {
            lastLayout = layout
            moved()
        }
        frame = nextFrame(follow)
    }
    frame = nextFrame(follow)
    return () => {
        if (frame) {
            cancelFrame(frame)
            frame = 0
        }
    }
}
