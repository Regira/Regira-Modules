import { describe, test, expect } from "vitest"
import { resultPlacement, RESULT_MAX_HEIGHT, VIEWPORT_GUTTER } from "../../src/core/ui/autocomplete"

// Where an autocomplete's result panel goes, from numbers: the anchor's viewport box (a 232px control, 38px tall, as
// measured live in the browser), the viewport, and the height the panel wants. The panel is `position: fixed`, so every
// offset is in viewport coordinates. That the framework layers read these numbers from the DOM is __tests__/vue/ui/autocomplete.test.js.

const anchor = ({ left = 0, top = 0, width = 232, height = 38 } = {}) => ({ left, top, width, right: left + width, bottom: top + height })
const place = ({ rect = anchor(), width = 1024, height = 768, resultHeight = 0, isOpen = false, anchorVisible = true } = {}) =>
    resultPlacement({ anchorRect: rect, viewport: { width, height }, resultHeight, isOpen, anchorVisible })

describe("sizing", () => {
    test("sizes to its content with the anchor as the floor, below its left edge", () => {
        const style = place()

        expect(style.position).toBe("fixed")
        expect(style.width).toBe("max-content")
        expect(style.minWidth).toBe("232px")
        expect(style.left).toBe("0px")
        expect(style.right).toBe("auto")
        expect(style.top).toBe("38px")
        expect(style.bottom).toBe("auto")
    })

    test("clamps its own width so the panel cannot become a new source of page overflow", () => {
        // 1024 viewport − control at x=0 − the 8px gutter
        expect(place().maxWidth).toBe("min(90vw, 32rem, 1016px)")
        expect(VIEWPORT_GUTTER).toBe(8)
    })

    test("is visible only while open, and while its anchor is shown", () => {
        expect(place().visibility).toBe("hidden")
        expect(place({ isOpen: true }).visibility).toBe("visible")
        expect(place({ isOpen: true, anchorVisible: false }).visibility).toBe("hidden")
    })

    test("rounds the anchor's box", () => {
        const style = place({ rect: anchor({ left: 10.4, top: 20.6, width: 231.6 }) })

        expect(style.minWidth).toBe("232px")
        expect(style.left).toBe("10px")
        expect(style.top).toBe("59px")
    })

    test("before the anchor renders it sits at the origin, with no floor", () => {
        const style = resultPlacement({
            anchorRect: undefined,
            viewport: { width: 1024, height: 768 },
            resultHeight: 0,
            isOpen: false,
            anchorVisible: true,
        })

        expect(style.top).toBe("0px")
        expect(style.left).toBe("0px")
        expect(style.minWidth).toBe("0px")
        expect(style.maxWidth).toBe("min(90vw, 32rem)")
        expect(style.maxHeight).toBeUndefined()
    })
})

describe("right-edge guard", () => {
    test("caps the panel at the room left beside an anchor near the right edge", () => {
        // 360px phone, a 232px control starting at x=120 — max-content would otherwise run off the screen
        const style = place({ width: 360, rect: anchor({ left: 120 }) })

        expect(style.left).toBe("120px") // still left-aligned: the control's own width fits
        expect(style.right).toBe("auto")
        expect(style.maxWidth).toBe("min(90vw, 32rem, 232px)") // 360 − 120 − 8
    })

    test("flips to right-alignment when even the anchor's width cannot fit to the right", () => {
        // a 140px control flush against the right gutter: left-aligned it would spill, so it opens leftwards
        const style = place({ width: 360, rect: anchor({ left: 215, width: 140 }) })

        expect(style.left).toBe("auto")
        expect(style.right).toBe("5px") // on the control's right edge: 360 − 355
        expect(style.maxWidth).toBe("min(90vw, 32rem, 347px)") // 355 (control right) − 8
        expect(style.minWidth).toBe("140px") // the "never narrower than its control" floor is untouched
    })

    test("stays left-aligned when the left side has no more room than the right", () => {
        // a 290px control in a 300px viewport: neither side fits it, and the left one is no roomier
        const style = place({ width: 300, rect: anchor({ left: 5, width: 290 }) })

        expect(style.left).toBe("5px")
        expect(style.maxWidth).toBe("min(90vw, 32rem, 287px)") // 300 − 5 − 8
    })

    test("places the closed panel too, so it is ready the moment it opens", () => {
        const style = place({ width: 360, rect: anchor({ left: 215, width: 140 }) })

        expect(style.visibility).toBe("hidden")
        expect(style.position).toBe("fixed")
        expect(style.left).toBe("auto")
        expect(style.maxWidth).toBe("min(90vw, 32rem, 347px)")
    })

    test("leaves the clamp off entirely with no viewport to measure", () => {
        const style = place({ width: 0, rect: anchor({ left: 215, width: 140 }) })

        expect(style.maxWidth).toBe("min(90vw, 32rem)")
        expect(style.left).toBe("215px")
    })
})

describe("bottom-edge guard", () => {
    test("keeps the results below the anchor when they fit there", () => {
        const style = place({ resultHeight: 208 })

        expect(style.top).toBe("38px")
        expect(style.bottom).toBe("auto")
        expect(style.maxHeight).toBe(`min(${RESULT_MAX_HEIGHT}, 722px)`) // 768 − 38 − 8
    })

    test("flips above the anchor when the results would fall off the bottom", () => {
        // an autocomplete near the foot of a modal rendered its results off screen
        const style = place({ resultHeight: 208, rect: anchor({ top: 700 }) })

        expect(style.top).toBe("auto")
        expect(style.bottom).toBe("68px") // the panel's bottom edge on the control's top edge: 768 − 700
        expect(style.maxHeight).toBe(`min(${RESULT_MAX_HEIGHT}, 692px)`) // 700 − 8
    })

    test("a flipped panel sits on the anchor's own top edge", () => {
        // an input 20px into its control, with no .input-group to anchor to
        const style = place({ resultHeight: 208, rect: anchor({ top: 720, width: 151 }) })

        expect(style.bottom).toBe("48px") // 768 − 720
    })

    test("stays below and scrolls when below is cramped but still the roomier side", () => {
        const style = place({ height: 200, resultHeight: 208, rect: anchor({ top: 40 }) })

        expect(style.top).toBe("78px")
        expect(style.maxHeight).toBe(`min(${RESULT_MAX_HEIGHT}, 114px)`) // 200 − 78 − 8
    })

    test("leaves a panel that genuinely fits a cramped room below", () => {
        const style = place({ resultHeight: 22, rect: anchor({ top: 700 }) })

        expect(style.top).toBe("738px")
        expect(style.bottom).toBe("auto")
    })

    test("a panel that wants exactly the room below stays there", () => {
        const style = place({ resultHeight: 200, rect: anchor({ top: 522 }) }) // 768 − 560 − 8

        expect(style.top).toBe("560px")
    })

    test("a panel a fraction taller than the room below does not fit there", () => {
        // the room below is 22.22px: a panel of 22.5 does not fit, though the limit it would get rounds to 22
        const style = place({ resultHeight: 22.5, rect: anchor({ top: 699.78 }) })

        expect(style.top).toBe("auto")
    })

    test("leaves the vertical guard off entirely with no viewport to measure", () => {
        const style = place({ height: 0, resultHeight: 208, rect: anchor({ top: 700 }) })

        expect(style.top).toBe("738px")
        expect(style.maxHeight).toBeUndefined()
    })
})
