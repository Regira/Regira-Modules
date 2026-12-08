import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"

// The window-size source is the app's one subscription to the window: shared by every reader of either layer, started
// by the first subscriber and stopped by the last. A module-wide singleton, so each test imports a fresh module.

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

    test("the first subscriber starts one resize and one orientationchange listener; the last one to leave stops them", () => {
        const add = vi.spyOn(window, "addEventListener")
        const remove = vi.spyOn(window, "removeEventListener")
        const source = windowSizeSource()

        const first = source.subscribe(() => {})
        const second = source.subscribe(() => {})
        expect(listenersOf(add, "resize")).toBe(1)
        expect(listenersOf(add, "orientationchange")).toBe(1)

        first()
        first() // leaving twice counts once
        expect(remove).not.toHaveBeenCalled()

        second()
        expect(listenersOf(remove, "resize")).toBe(1)
        expect(listenersOf(remove, "orientationchange")).toBe(1)

        source.subscribe(() => {})
        expect(listenersOf(add, "resize")).toBe(2)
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

    test("a resize pending when the last subscriber leaves assigns nothing", () => {
        vi.useFakeTimers()
        const source = windowSizeSource()
        const heard = vi.fn()
        const leave = source.subscribe(heard)

        resizeTo(800)
        leave()
        vi.advanceTimersByTime(300)

        expect(heard).not.toHaveBeenCalled()
    })

    test("unsubscribed, it reads the window again, keeping the same array while the size is the same", () => {
        const source = windowSizeSource()
        const before = source.get()
        expect(source.get()).toBe(before)

        window.innerWidth = 700
        expect(source.get()[0]).toBe(700)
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

    test("one function subscribed twice is two subscribers: leaving once keeps the window listener", () => {
        const remove = vi.spyOn(window, "removeEventListener")
        const source = windowSizeSource()
        const listener = vi.fn()
        const first = source.subscribe(listener)
        source.subscribe(listener)

        first()
        source.set([500, 400])

        expect(remove).not.toHaveBeenCalled()
        expect(listener).toHaveBeenCalledTimes(1)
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
