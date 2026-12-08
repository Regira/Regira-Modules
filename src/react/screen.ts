import { useMemo, useSyncExternalStore } from "react"
import { screenOf, windowSizeSource, type IScreen, type IScreenSize } from "../core/screen/screen"

export type ScreenOut = {
    /** the viewport as [width, height], for this render */
    size: IScreenSize
    /** the breakpoints of `size`; `updateSize` assigns the shared size, which re-renders every component that reads it */
    screen: IScreen
}

// what a server render and the hydration render show: the smallest breakpoint, as the CSS starts mobile-first
const serverSize: IScreenSize = [0, 0]
const serverSnapshot = () => serverSize

/**
 * The viewport and its breakpoints. Every component reads the one window-size source the Vue `useScreen` reads too:
 * the first mounted reader starts its debounced (250 ms) resize and orientationchange subscription, and the last one
 * to unmount stops it. A resize re-renders the components that read it.
 */
export function useScreen(): ScreenOut {
    const source = windowSizeSource()
    const size = useSyncExternalStore(source.subscribe, source.get, serverSnapshot)
    return useMemo(() => ({ size, screen: screenOf(size) }), [size])
}
