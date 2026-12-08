import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"

// The window-size source is the app's one subscription to the window: shared by every reader of either layer, and
// started by the first subscriber. A module-wide singleton, so each test imports a fresh module.

let windowSizeSource
beforeEach(async () => {
    vi.resetModules()
    ;({ windowSizeSource } = await import("../../src/core/screen/screen"))
    Object.defineProperty(window, "innerWidth", { value: 1024, configurable: true, writable: true })
})
afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

const listenersOf = (spy, type) => spy.mock.calls.filter(([name]) => name === type).length
function resizeTo(width) {
    window.innerWidth = width
    window.dispatchEvent(new Event("resize"))
}

describe("windowSizeSource", () => {
    test("is one shared source, created on first use", () => {
        expect(windowSizeSource()).toBe(windowSizeSource())
    })

    test("importing and reading it subscribes to nothing", () => {
        const add = vi.spyOn(window, "addEventListener")
        expect(windowSizeSource().get()).toEqual([1024, window.innerHeight])
        expect(add).not.toHaveBeenCalled()
    })

    test("the first subscriber starts one resize and one orientationchange listener, which the others share", () => {
        const add = vi.spyOn(window, "addEventListener")
        const source = windowSizeSource()

        const first = source.subscribe(() => {})
        first()
        source.subscribe(() => {})

        expect(listenersOf(add, "resize")).toBe(1)
        expect(listenersOf(add, "orientationchange")).toBe(1)
    })

    test("a burst of resizes assigns the size once, 250 ms after the last", () => {
        vi.useFakeTimers()
        const source = windowSizeSource()
        const heard = []
        source.subscribe((size) => heard.push(size[0]))

        resizeTo(800)
        vi.advanceTimersByTime(200)
        resizeTo(600)
        window.dispatchEvent(new Event("orientationchange"))
        vi.advanceTimersByTime(249)
        expect(heard).toEqual([])

        vi.advanceTimersByTime(1)
        expect(heard).toEqual([600])
        expect(source.get()[0]).toBe(600)
    })

    test("a subscriber that left hears no pending resize", () => {
        vi.useFakeTimers()
        const source = windowSizeSource()
        const heard = vi.fn()
        const leave = source.subscribe(heard)

        resizeTo(800)
        leave()
        vi.advanceTimersByTime(300)

        expect(heard).not.toHaveBeenCalled()
    })

    test("set hands every subscriber the size", () => {
        const source = windowSizeSource()
        const one = vi.fn()
        const other = vi.fn()
        source.subscribe(one)
        source.subscribe(other)

        source.set([500, 400])

        expect(one).toHaveBeenCalledWith([500, 400])
        expect(other).toHaveBeenCalledWith([500, 400])
        expect(source.get()).toEqual([500, 400])
    })

    test("a listener subscribed during a notification hears the next one, not this one", () => {
        const source = windowSizeSource()
        const late = vi.fn()
        source.subscribe(() => source.subscribe(late))

        source.set([500, 400])
        expect(late).not.toHaveBeenCalled()

        source.set([600, 400])
        expect(late).toHaveBeenCalledWith([600, 400])
    })

    test("without a window it reports [0, 0] and subscribes without throwing", async () => {
        vi.stubGlobal("window", undefined)
        vi.resetModules()
        const { windowSizeSource } = await import("../../src/core/screen/screen")
        const source = windowSizeSource()

        expect(source.get()).toEqual([0, 0])
        expect(source.get()).toBe(source.get())
        const leave = source.subscribe(() => {})
        leave()
    })

    test("without a window, a size assigned while subscribed stays", async () => {
        vi.stubGlobal("window", undefined)
        vi.resetModules()
        const { windowSizeSource } = await import("../../src/core/screen/screen")
        const source = windowSizeSource()
        source.subscribe(() => {})

        source.set([800, 600])

        expect(source.get()).toEqual([800, 600])
        expect(source.get()).toBe(source.get())
    })
})
