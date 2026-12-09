import { describe, test, expect, beforeEach, vi } from "vitest"
import { createApp, defineComponent, h, nextTick } from "vue"
import { useAutocomplete } from "../../../src/vue/ui/autocomplete/autocomplete"
import Autocomplete from "../../../src/vue/ui/autocomplete/Autocomplete.vue"

// What the Vue layer does with the DOM: the anchor, the measuring, the scroll containers, following the control, the
// teleport, the ARIA wiring and the id sequence. The behaviour every layer shares is __tests__/contract/autocomplete.test.js,
// and the geometry from numbers alone __tests__/core/autocomplete-placement.test.js.

// jsdom has no layout engine: getBoundingClientRect is stubbed with the numbers measured live in the browser
// (control 232px, input 151px, row height 38px). The panel is `position: fixed`, so every expected offset
// below is in viewport coordinates.
const rect = (left, width, top = 0) => ({ width, height: 38, top, left, right: left + width, bottom: top + 38, x: left, y: top, toJSON: () => ({}) })
const box = ({ top, left, width, height }) => ({ top, left, width, height, right: left + width, bottom: top + height })

function setViewportWidth(width) {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true, writable: true })
}
function setViewportHeight(height) {
    Object.defineProperty(window, "innerHeight", { value: height, configurable: true, writable: true })
}
// `controlLeft`/`controlTop` are where the control sits IN THE VIEWPORT; the input sits `inputOffsetLeft`/
// `inputOffsetTop` into it (e.g. past a prepend button). `clip` wraps the control in a scroll container with
// that viewport box — a scrollable modal body. `fixed` puts a `position: fixed` layer between the two — a modal
// rendered in place — and `fixed.clip` makes that layer a scroll container of its own.
function stubControl({
    wrapInInputGroup = true,
    controlWidth = 232,
    inputWidth = 151,
    inputOffsetLeft = 81,
    controlLeft = 0,
    controlTop = 0,
    inputOffsetTop = 0,
    clip,
    fixed,
} = {}) {
    const input = document.createElement("input")
    input.getBoundingClientRect = () => rect(controlLeft + inputOffsetLeft, inputWidth, controlTop + inputOffsetTop)

    const parent = document.createElement("div")
    if (wrapInInputGroup) {
        parent.className = "input-selector input-group text-nowrap"
    } // else: a plain wrapper, not the control
    parent.appendChild(input)
    parent.getBoundingClientRect = () => rect(controlLeft, controlWidth, controlTop)
    let outer = parent
    if (fixed) {
        const layer = document.createElement("div")
        layer.style.position = "fixed"
        if (fixed.clip) {
            layer.style.overflowY = "auto"
            layer.getBoundingClientRect = () => box(fixed.clip)
        }
        layer.appendChild(outer)
        outer = layer
    }
    if (clip) {
        const scroller = document.createElement("div")
        scroller.style.overflowY = "auto"
        scroller.getBoundingClientRect = () => box(clip)
        scroller.appendChild(outer)
        document.body.appendChild(scroller)
    } else {
        document.body.appendChild(outer)
    }
    return input
}

function mountComposable(props = { data: [] }, emit = () => {}) {
    const host = document.createElement("div")
    document.body.appendChild(host)
    let out
    const app = createApp(
        defineComponent({
            setup() {
                out = useAutocomplete(props, { emit })
                return () => h("div")
            },
        })
    )
    app.mount(host)
    return { app, get: () => out }
}
// The panel's own box, which the vertical guard measures: `height` is what it wants, and `limit` an inline
// max-height in px it already carries from an earlier placement. Like a real panel, it renders at that limit
// and measures at what it wants once the limit is lifted.
function stubPanel({ height = 208, limit } = {}) {
    const el = document.createElement("div")
    if (limit != null) {
        el.style.maxHeight = `${limit}px`
    }
    Object.defineProperty(el, "offsetHeight", {
        get: () => (el.style.maxHeight.endsWith("px") ? Math.min(height, parseFloat(el.style.maxHeight)) : height),
        configurable: true,
    })
    document.body.appendChild(el)
    return el
}
/** mount, attach a stubbed control (and panel), and hand back the resolved style */
async function styleFor({ panel, ...control } = {}) {
    const { get } = mountComposable()
    get().inputEl.value = stubControl(control)
    if (panel) {
        get().resultEl.value = stubPanel(panel)
        get().items.value = [] // results painting is what re-measures the panel
    }
    await nextTick()
    await nextTick() // the measurement waits for the flush to end
    return { style: get().resultStyle.value, out: get() }
}
/** the real component with `count` results in a viewport with `below` px of room under the control */
async function mountAtRoom({ count, below, ...props }) {
    const host = document.createElement("div")
    document.body.appendChild(host)
    const exposed = {}
    createApp({
        render: () =>
            h(Autocomplete, { data: Array.from({ length: count }, (_, i) => `item ${i}`), debounceTime: 0, ...props, ref: (r) => (exposed.ac = r) }),
    })
        .directive("clickOutside", {})
        .mount(host)
    await nextTick()
    const input = host.querySelector("input")
    input.getBoundingClientRect = () => rect(0, 232, 768 - below - 8 - 38)
    return { input, ac: exposed.ac, panel: exposed.ac.resultEl }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 10))
const press = async (input, key) => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key }))
    await settle()
}

// jsdom's own defaults, set explicitly so the guards' numbers are pinned
beforeEach(() => {
    setViewportWidth(1024)
    setViewportHeight(768)
})

describe("autocomplete result panel sizing", () => {
    test("sizes to its content with the CONTROL as the floor, not the bare input", async () => {
        // regression: width was hard-set to the input's own box (151px), so every result wrapped onto two
        // lines inside a 232px control.
        const { style } = await styleFor()

        expect(style.position).toBe("fixed")
        expect(style.width).toBe("max-content")
        expect(style.minWidth).toBe("232px")
        expect(style.left).toBe("0px") // the whole control's left edge, not the input's offset within it
        expect(style.right).toBe("auto")
        expect(style.top).toBe("38px") // the control's bottom edge
    })

    test("falls back to the input's own box when the input sits in no .input-group", async () => {
        const { style } = await styleFor({ wrapInInputGroup: false })

        expect(style.minWidth).toBe("151px")
        expect(style.left).toBe("81px") // the input's own left edge in the viewport
    })

    test("aligns to an .rg-anchor around the .input-group: a multi-value field's whole box", async () => {
        // the add-field of a multi-value control is an .input-group inside the field that also holds the chips; the
        // panel belongs under that whole field, not under the add-field squeezed in after the last chip
        const { get } = mountComposable()
        const input = stubControl({ controlLeft: 300, controlWidth: 150 })
        const group = input.parentElement
        const field = document.createElement("div")
        field.className = "rg-field rg-field--multi rg-anchor"
        field.getBoundingClientRect = () => rect(40, 500, 10)
        group.replaceWith(field)
        field.appendChild(group)
        get().inputEl.value = input
        await nextTick()
        await nextTick()

        const style = get().resultStyle.value
        expect(style.minWidth).toBe("500px")
        expect(style.left).toBe("40px")
        expect(style.top).toBe("48px") // the field's bottom edge: 10 + 38
    })

    test("visibility follows the open state", async () => {
        const { style, out } = await styleFor()

        expect(style.visibility).toBe("hidden")
        out.openResults()
        await nextTick()
        expect(out.resultStyle.value.visibility).toBe("visible")
    })
})

describe("autocomplete result panel right-edge guard", () => {
    test("a flipped panel without an .input-group lands on the input's own right edge", async () => {
        setViewportWidth(360)
        const { style } = await styleFor({ wrapInInputGroup: false, controlWidth: 300, controlLeft: 125 })

        expect(style.left).toBe("auto")
        expect(style.right).toBe("3px") // 360 − (125 + input offset 81 + width 151)
    })
})

describe("autocomplete result panel bottom-edge guard", () => {
    test("flips above the control when the results would fall off the bottom", async () => {
        // an autocomplete near the foot of a modal rendered its results off screen
        const { style } = await styleFor({ controlTop: 700, panel: { height: 208 } })

        expect(style.top).toBe("auto")
        expect(style.bottom).toBe("68px") // the panel's bottom edge on the control's top edge: 768 − 700
        expect(style.maxHeight).toBe("min(var(--rg-dropdown-max-height, 13rem), 692px)") // 700 − 8
    })

    test("a panel already limited below still discovers the roomier side above it", async () => {
        const { style } = await styleFor({ controlTop: 700, panel: { height: 300, limit: 22 } })

        expect(style.top).toBe("auto")
        expect(style.bottom).toBe("68px")
    })

    test("a limit rounded down below the room does not count as a fit", async () => {
        // the room below is 22.22px: the limit rounds to 22, and a panel measured at 22 would look like it fits
        const { style } = await styleFor({ controlTop: 699.78, panel: { height: 300, limit: 22 } })

        expect(style.top).toBe("auto")
    })

    test("measuring leaves the panel's own limit in place", async () => {
        const { out } = await styleFor({ controlTop: 700, panel: { height: 300, limit: 22 } })

        expect(out.resultEl.value.style.maxHeight).toBe("22px")
    })

    test("a flipped panel stays above while the room below grows past its old limit", async () => {
        const { get } = mountComposable()
        let top = 700
        const input = stubControl()
        input.parentElement.getBoundingClientRect = () => rect(0, 232, top)
        get().inputEl.value = input
        get().resultEl.value = stubPanel({ height: 300, limit: 22 })
        get().openResults()
        await nextTick()
        expect(get().resultStyle.value.top).toBe("auto")

        top = 680 // a page scroll: 42px below now, which the panel's old limit of 22 would fit in
        await new Promise((resolve) => setTimeout(resolve, 50)) // a few animation frames

        expect(get().resultStyle.value.top).toBe("auto")
        expect(get().resultStyle.value.bottom).toBe("88px")
    })

    test("a keystroke during a search keeps the previous measurement", async () => {
        // the second keystroke finds the results gone and the loading row up: 42px, which would drop the panel below
        let height = 300
        const { get } = mountComposable()
        get().inputEl.value = stubControl({ controlTop: 660 })
        const panel = stubPanel()
        Object.defineProperty(panel, "offsetHeight", { get: () => height })
        get().resultEl.value = panel
        get().items.value = ["a"]
        await settle()
        expect(get().resultStyle.value.top).toBe("auto")

        height = 42
        get().items.value = undefined
        get().openResults()
        await nextTick()

        expect(get().resultStyle.value.top).toBe("auto")
    })

    test("a panel bound to a component, not an element, measures as nothing", async () => {
        const { get } = mountComposable()
        get().resultEl.value = {} // a component instance has no style
        get().items.value = []
        await settle()

        expect(() => get().openResults()).not.toThrow()
    })

    test("measures the results once the loading row is hidden", async () => {
        // two rows of 42px with 92px below: with the loading row still counted the panel reads 126px and flips
        const { input, ac, panel } = await mountAtRoom({ count: 2, below: 92 })
        Object.defineProperty(panel, "offsetHeight", {
            get: () => [...panel.querySelectorAll(".list-group-item")].filter((x) => x.style.display != "none").length * 42,
        })

        input.dispatchEvent(new FocusEvent("focus"))
        await settle()
        await settle()
        await ac.search("")
        await settle()

        expect(panel.style.bottom).toBe("auto")
    })
})

describe("autocomplete result panel inside a scroll container", () => {
    // the reported case: a selector at the foot of a scrollable modal body. A fixed panel is not clipped by the
    // body, so its placement is the viewport's — the body only decides whether the control is still shown.
    const modalBody = { top: 100, left: 0, width: 600, height: 300 }

    test("is placed against the viewport, not cut at the scroll container's edge", async () => {
        const { style } = await styleFor({ controlTop: 360, clip: modalBody, panel: { height: 208 } })

        expect(style.position).toBe("fixed")
        expect(style.top).toBe("398px") // below the control, running past the body's bottom edge at 400
        expect(style.maxHeight).toBe("min(var(--rg-dropdown-max-height, 13rem), 362px)") // 768 − 398 − 8
    })

    test("hides while its control is scrolled out of the scroll container", async () => {
        const { out } = await styleFor({ controlTop: 420, clip: modalBody })
        out.openResults()
        await nextTick()

        expect(out.resultStyle.value.visibility).toBe("hidden")
    })

    test("shows while any part of its control is still inside the scroll container", async () => {
        const { out } = await styleFor({ controlTop: 380, clip: modalBody })
        out.openResults()
        await nextTick()

        expect(out.resultStyle.value.visibility).toBe("visible")
    })

    test("follows its control while open, whatever moved it — no scroll event needed", async () => {
        const { get } = mountComposable()
        let top = 360
        const input = stubControl({ clip: modalBody })
        input.parentElement.getBoundingClientRect = () => rect(0, 232, top)
        get().inputEl.value = input
        get().openResults()
        await nextTick()
        expect(get().resultStyle.value.top).toBe("398px")

        top = 200
        // a message appeared above the field, a section expanded — the control moved without a scroll or resize
        await new Promise((resolve) => setTimeout(resolve, 50)) // a few animation frames
        expect(get().resultStyle.value.top).toBe("238px")
    })

    test("shows inside a fixed modal rendered in place, whatever scroll container the modal sits in", async () => {
        // a DefaultModal rendered inside a card or a scrollable list lower on the page: the modal is fixed, so
        // that container never clips it — the control is on screen although it lies outside the container's box
        const listBelow = { top: 500, left: 0, width: 600, height: 200 }
        const { out } = await styleFor({ controlTop: 200, clip: listBelow, fixed: {} })
        out.openResults()
        await nextTick()

        expect(out.resultStyle.value.visibility).toBe("visible")
    })

    test("still hides while its control is scrolled out of a fixed modal that scrolls its own content", async () => {
        // a Bootstrap `.modal` is both: fixed, and the scroll container for its dialog
        const listBelow = { top: 500, left: 0, width: 600, height: 200 }
        const { out } = await styleFor({ controlTop: 420, clip: listBelow, fixed: { clip: modalBody } })
        out.openResults()
        await nextTick()

        expect(out.resultStyle.value.visibility).toBe("hidden")
    })

    test("shows when the control itself is fixed, whatever scroll container it sits in", async () => {
        const { get } = mountComposable()
        const input = stubControl({ controlTop: 200, clip: { top: 500, left: 0, width: 600, height: 200 } })
        input.parentElement.style.position = "fixed" // a toolbar search pinned to the viewport
        get().inputEl.value = input
        get().openResults()
        await nextTick()

        expect(get().resultStyle.value.visibility).toBe("visible")
    })
})

describe("Autocomplete component", () => {
    test("renders its result panel on <body>, outside every ancestor that could clip it", async () => {
        const host = document.createElement("div")
        host.style.overflow = "hidden"
        document.body.appendChild(host)
        createApp({ render: () => h(Autocomplete, { data: ["alpha", "beta"] }) })
            .directive("clickOutside", {})
            .mount(host)
        await nextTick()

        expect(host.querySelector("input.rg-autocomplete")).not.toBeNull()
        expect(host.querySelector(".autocomplete-items")).toBeNull()
        expect(document.body.querySelector(":scope > .autocomplete-items")).not.toBeNull()
    })

    test("ties the input to its teleported results for assistive technology", async () => {
        const host = document.createElement("div")
        document.body.appendChild(host)
        const exposed = {}
        createApp({ render: () => h(Autocomplete, { data: ["alpha", "beta"], debounceTime: 0, ref: (r) => (exposed.ac = r) }) })
            .directive("clickOutside", {})
            .mount(host)
        await nextTick()
        const input = host.querySelector("input")
        const listbox = document.getElementById(input.getAttribute("aria-controls"))

        expect(input.getAttribute("role")).toBe("combobox")
        expect(input.getAttribute("aria-autocomplete")).toBe("list")
        expect(input.getAttribute("aria-expanded")).toBe("false")
        expect(listbox.getAttribute("role")).toBe("listbox")
        expect(listbox.closest(".autocomplete-items").parentElement).toBe(document.body)

        await exposed.ac.search("") // the default search matches on "starts with"; an empty term lists both
        await new Promise((resolve) => setTimeout(resolve, 10))
        const options = listbox.querySelectorAll('[role="option"]')
        expect(input.getAttribute("aria-expanded")).toBe("true")
        expect(options.length).toBe(2)
        expect(input.hasAttribute("aria-activedescendant")).toBe(false)

        input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }))
        await nextTick()
        expect(input.getAttribute("aria-activedescendant")).toBe(options[0].id)
        expect(options[0].getAttribute("aria-selected")).toBe("true")
        expect(options[1].getAttribute("aria-selected")).toBe("false")
    })

    test("hands a custom result the highlighted parts, and renders a footer that can close the panel", async () => {
        const host = document.createElement("div")
        document.body.appendChild(host)
        const exposed = {}
        const seen = []
        createApp({
            render: () =>
                h(
                    Autocomplete,
                    { data: ["Alpha", "Albert", "beta"], debounceTime: 0, ref: (r) => (exposed.ac = r) },
                    {
                        default: ({ item, parts }) => {
                            seen.push({ item, parts })
                            return h("span", { class: "custom" }, item)
                        },
                        footer: ({ q, items, close }) =>
                            h("button", { class: "create", onClick: close }, `Create "${q}" (${items?.length ?? 0})`),
                    }
                ),
        })
            .directive("clickOutside", {})
            .mount(host)
        await nextTick()
        const input = host.querySelector("input")
        const panel = document.getElementById(input.getAttribute("aria-controls")).closest(".autocomplete-items")

        input.value = "al"
        input.dispatchEvent(new Event("input"))
        await settle()

        expect(panel.querySelectorAll(".custom")).toHaveLength(2)
        expect(seen.at(-1).parts).toEqual([
            { text: "Al", match: true },
            { text: "bert", match: false },
        ])
        const create = panel.querySelector(".rg-autocomplete__footer > .create")
        expect(create.textContent).toBe('Create "al" (2)')

        create.click()
        await nextTick()
        expect(input.getAttribute("aria-expanded")).toBe("false")
    })

    test("the keyboard reaches the footer and comes back to the input without searching again", async () => {
        const host = document.createElement("div")
        document.body.appendChild(host)
        const search = vi.fn(async (term) => ["Alpha", "Albert"].filter((x) => x.toLowerCase().startsWith((term ?? "").toLowerCase())))
        createApp({
            render: () =>
                h(Autocomplete, { search, debounceTime: 0 }, { footer: () => [h("button", { class: "create" }, "Create"), h("button", { class: "browse" }, "Browse")] }),
        })
            .directive("clickOutside", {})
            .mount(host)
        await nextTick()
        const input = host.querySelector("input")
        const panel = document.getElementById(input.getAttribute("aria-controls")).closest(".autocomplete-items")
        const key = (el, key) => el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }))

        input.focus()
        await settle()
        const searches = search.mock.calls.length
        expect(input.getAttribute("aria-expanded")).toBe("true")

        ;["ArrowDown", "ArrowDown", "ArrowDown"].forEach((k) => key(input, k))
        await nextTick()
        expect(document.activeElement).toBe(panel.querySelector(".create"))

        key(document.activeElement, "ArrowRight")
        expect(document.activeElement).toBe(panel.querySelector(".browse"))

        key(document.activeElement, "ArrowUp")
        await settle()
        expect(document.activeElement).toBe(input)
        expect(input.getAttribute("aria-expanded")).toBe("true")
        expect(search.mock.calls.length).toBe(searches)

        key(input, "ArrowDown")
        key(document.activeElement, "Escape")
        await settle()
        expect(document.activeElement).toBe(input)
        expect(input.getAttribute("aria-expanded")).toBe("false")
        expect(search.mock.calls.length).toBe(searches)
    })

    test("renders no footer row without a footer slot", async () => {
        const host = document.createElement("div")
        document.body.appendChild(host)
        createApp({ render: () => h(Autocomplete, { data: ["alpha"] }) })
            .directive("clickOutside", {})
            .mount(host)
        await nextTick()
        const panel = document.getElementById(host.querySelector("input").getAttribute("aria-controls")).closest(".autocomplete-items")

        expect(panel.querySelector(".rg-autocomplete__footer")).toBeNull()
    })

    test("Escape closes the panel and leaves the next Escape to a surrounding modal", async () => {
        const reachedModal = vi.fn()
        document.addEventListener("keydown", reachedModal)
        const { input, ac } = await mountAtRoom({ count: 3, below: 300 })
        await ac.search("")
        await settle()
        const escape = () => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))

        escape()
        await settle()

        expect(input.getAttribute("aria-expanded")).toBe("false")
        expect(reachedModal).not.toHaveBeenCalled()

        escape()
        document.removeEventListener("keydown", reachedModal)

        expect(reachedModal).toHaveBeenCalledTimes(1)
    })

    test("the arrow keys scroll the panel to the row they reach", async () => {
        const scrollIntoView = vi.fn()
        Element.prototype.scrollIntoView = scrollIntoView
        const { input, ac } = await mountAtRoom({ count: 3, below: 300, confirmSelection: true })
        await ac.search("")
        await settle()

        await press(input, "ArrowDown")
        await press(input, "ArrowDown")
        delete Element.prototype.scrollIntoView

        expect(scrollIntoView).toHaveBeenCalledTimes(2)
        expect(scrollIntoView.mock.contexts[1].id).toBe(`${input.getAttribute("aria-controls")}-1`)
        expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest" })
    })

    describe("confirmSelection", () => {
        function mountConfirming(props = {}) {
            const selected = []
            return mountAtRoom({ count: 3, below: 300, confirmSelection: true, onSelect: (x) => selected.push(x), ...props }).then((out) => ({
                ...out,
                selected,
                option: (i) => document.getElementById(`${out.input.getAttribute("aria-controls")}-${i}`),
            }))
        }

        test("the arrow keys only highlight, and Enter selects the highlighted result", async () => {
            const { input, ac, selected, option } = await mountConfirming()
            await ac.search("")
            await settle()

            await press(input, "ArrowDown")
            await press(input, "ArrowDown")
            expect(selected).toEqual([])
            expect(input.getAttribute("aria-activedescendant")).toBe(option(1).id)
            expect(option(1).getAttribute("aria-selected")).toBe("true")
            expect(input.value).toBe("")

            await press(input, "Enter")

            expect(selected).toEqual(["item 1"])
        })

        test("a click selects without the arrow keys", async () => {
            const { ac, selected, option } = await mountConfirming()
            await ac.search("")
            await settle()

            option(2).click()
            await settle()

            expect(selected).toEqual(["item 2"])
        })
    })

    test("gives every instance its own listbox id, across apps too", async () => {
        // two instances in one app, and a second app on the same page (an embedded widget)
        const mountApp = (count) => {
            const host = document.createElement("div")
            document.body.appendChild(host)
            createApp({ render: () => Array.from({ length: count }, () => h(Autocomplete, { data: [] })) })
                .directive("clickOutside", {})
                .mount(host)
            return host
        }
        const hosts = [mountApp(2), mountApp(1)]
        await nextTick()
        const ids = hosts.flatMap((host) => [...host.querySelectorAll("input")].map((input) => input.getAttribute("aria-controls")))

        expect(ids).toHaveLength(3)
        expect(new Set(ids).size).toBe(3)
        ids.forEach((id) => expect(document.querySelectorAll(`#${id}`)).toHaveLength(1))
    })

    test("shares its id sequence with every skin built on useAutocomplete, an ejected copy included", async () => {
        // an app that ejected Autocomplete still renders the library's own through scaffolded slices
        const skin = mountComposable().get()
        const host = document.createElement("div")
        document.body.appendChild(host)
        createApp({ render: () => h(Autocomplete, { data: [] }) })
            .directive("clickOutside", {})
            .mount(host)
        await nextTick()

        expect(host.querySelector("input").getAttribute("aria-controls")).not.toBe(skin.listboxId)
        expect(skin.optionId(2)).toBe(`${skin.listboxId}-2`)
    })
})
