import { ref, type Ref } from "vue"
import { SCREEN_SIZES, getWindowSize, screenOf, windowSizeSource, type IScreen, type IScreenSize } from "../../../core/screen/screen"

export { SCREEN_SIZES, getWindowSize, type IScreen, type IScreenSize }

type ScreenOut = {
    size: Ref<number[]>
    screen: IScreen
}

// The window size is global state, so every consumer (the screen plugin, usePaging, an app component) shares
// ONE reactive instance — a per-call ref would only ever update for whoever owns the resize listener, and the
// rest would keep reporting the size the page happened to load at. Created lazily, so importing this module stays
// side-effect free. The core's window-size source owns the (single, debounced) resize/orientationchange
// subscription and is guarded, so CALLING useScreen() where there is no window is safe too (it reports
// getWindowSize()'s [0, 0] fallback). The instance listens for the app's life, as the source's first subscriber.
let instance: ScreenOut | undefined

export function useScreen(): ScreenOut {
    if (instance) {
        return instance
    }
    const source = windowSizeSource()
    const size: Ref<IScreenSize> = ref(source.get())
    // updateSize assigns the shared source, which assigns `size` below
    const screen: IScreen = screenOf(() => size.value)

    instance = { size, screen }
    source.subscribe((newSize) => (size.value = newSize))

    return instance
}

export default useScreen
