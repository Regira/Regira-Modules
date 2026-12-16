import { describe, test, expect, vi, afterEach } from "vitest"
import { SCREEN_SIZES, getWindowSize, screenOf, windowSizeSource } from "../../src/core/screen/screen"
import { runOn } from "./drivers"

// The viewport and its breakpoints: one window size every screen of an app reads, whichever layer it is on.

/** the viewport at `width`: what the shared source's debounced resize listener assigns */
function viewport(width) {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true, writable: true })
    windowSizeSource().set([width, window.innerHeight])
}
afterEach(() => viewport(1024))

describe("screenOf", () => {
    test("names the breakpoint of a width", () => {
        expect(screenOf([320, 600]).layout).toBe("xs")
        expect(screenOf([576, 600]).layout).toBe("sm")
        expect(screenOf([800, 600]).layout).toBe("md")
        expect(screenOf([992, 600]).layout).toBe("lg")
        expect(screenOf([1200, 600]).layout).toBe("xl")
        expect(screenOf([1400, 600]).layout).toBe("xxl")
    })

    test("each breakpoint holds from its width up", () => {
        const screen = screenOf([800, 600])
        expect([screen.isExtraSmall, screen.isSmall, screen.isMedium, screen.isLarge]).toEqual([true, true, true, false])
        expect(screen.isSize("md")).toBe(true)
        expect(screen.isSize("lg")).toBe(false)
    })

    test("a function is read on each access, so the screen follows a size kept elsewhere", () => {
        let size = [320, 600]
        const screen = screenOf(() => size)
        expect(screen.layout).toBe("xs")

        size = [1200, 600]
        expect(screen.layout).toBe("xl")
        expect(screen.size).toBe(size)
    })

    test("updateSize hands the size to the function it is given", () => {
        const updateSize = vi.fn()
        screenOf([320, 600], updateSize).updateSize([800, 600])
        expect(updateSize).toHaveBeenCalledWith([800, 600])
    })
})

describe("getWindowSize", () => {
    test("reports a deterministic size where there is no window instead of throwing", () => {
        vi.stubGlobal("window", undefined)
        try {
            expect(getWindowSize()).toEqual([0, 0]) // the smallest breakpoint — the CSS's mobile-first default
        } finally {
            vi.unstubAllGlobals()
        }
    })
})

runOn(["core", "vue", "react"], "screen", (driver) => {
    test("reports the viewport's breakpoints", async () => {
        const { view } = await driver.screen()

        viewport(320)
        expect(view.read("screen.isSmall")).toBe(false)
        expect(view.read("screen.layout")).toBe("xs")

        viewport(1200)
        expect(view.read("size")[0]).toBe(1200)
        expect(view.read("screen.isSmall")).toBe(true)
        expect(view.read("screen.layout")).toBe("xl")
    })

    test("a breakpoint override reaches every screen", async () => {
        const { view } = await driver.screen()
        const sm = SCREEN_SIZES.sm
        try {
            SCREEN_SIZES.sm = 300
            viewport(320)
            expect(view.read("screen.isSmall")).toBe(true)
            expect(view.read("screen.layout")).toBe("sm")
        } finally {
            SCREEN_SIZES.sm = sm
        }
    })

    test("updateSize assigns the size every screen reads", async () => {
        const one = await driver.screen()
        const other = await driver.screen()

        one.view.call("screen.updateSize", [1000, 700])

        expect(one.view.read("size")).toEqual([1000, 700])
        expect(other.view.read("size")).toEqual([1000, 700])
        expect(other.view.read("screen.layout")).toBe("lg")
    })
})
