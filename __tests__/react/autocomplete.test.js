import { describe, test, expect, vi, afterEach } from "vitest"
import { createElement as h, Activity, StrictMode, useLayoutEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { createPortal, flushSync } from "react-dom"
import { useAutocomplete } from "../../src/react"

// What only React's autocomplete shows, and the shared scenarios (`__tests__/contract/autocomplete.test.js`) cannot:
// the callback refs and the portal the placement measures, the per-frame follow and what stops it, and StrictMode.

globalThis.IS_REACT_ACT_ENVIRONMENT = false
const flush = async () => {
    for (let turn = 0; turn < 4; turn++) await new Promise((resolve) => setTimeout(resolve))
    flushSync(() => {})
}
// jsdom has no layout engine: the control's box is stubbed (a 232px control, 38px tall)
const rect = (left, width, top = 0) => ({ width, height: 38, top, left, right: left + width, bottom: top + 38, x: left, y: top, toJSON: () => ({}) })

let cleanup = []
afterEach(() => {
    cleanup.splice(0).forEach((stop) => stop())
    document.body.innerHTML = ""
    vi.restoreAllMocks()
})

/**
 * A headless combobox as an app renders it: the input in an `.input-group`, the listbox portalled to <body>. `top`
 * is where the control sits; `props` and `callbacks` go to the hook, `value` is the owner's state.
 */
function renderCombobox({ props = {}, callbacks = {}, strict = true, top = () => 0 } = {}) {
    const probe = { state: undefined, setValue: undefined }
    function Combobox() {
        const [value, setValue] = useState(props.value)
        probe.setValue = setValue
        const ac = useAutocomplete(
            { debounceTime: 0, ...props, value },
            {
                ...callbacks,
                onChange: (item) => (setValue(item), callbacks.onChange?.(item)),
            }
        )
        probe.state = ac
        return h(
            "div",
            { className: "input-group", ref: (el) => el && (el.getBoundingClientRect = () => rect(0, 232, top())) },
            h("input", {
                ref: ac.inputRef,
                role: "combobox",
                "aria-controls": ac.listboxId,
                "aria-expanded": ac.isOpen,
                "aria-activedescendant": ac.isOpen && ac.selectedIndex >= 0 ? ac.optionId(ac.selectedIndex) : undefined,
                value: ac.q,
                onChange: (e) => ac.handleInput(e.target.value),
            }),
            createPortal(
                h(
                    "div",
                    { ref: ac.resultRef, className: "panel", style: ac.resultStyle },
                    h(
                        "div",
                        { role: "listbox", id: ac.listboxId },
                        (ac.items ?? []).map((item, i) =>
                            h(
                                "div",
                                {
                                    key: i,
                                    id: ac.optionId(i),
                                    role: "option",
                                    "aria-selected": i == ac.selectedIndex,
                                    onClick: () => ac.handleSelect(item, i),
                                },
                                item
                            )
                        )
                    )
                ),
                document.body
            )
        )
    }
    const host = document.createElement("div")
    document.body.appendChild(host)
    const root = createRoot(host)
    flushSync(() => root.render(strict ? h(StrictMode, null, h(Combobox)) : h(Combobox)))
    let done = false
    const unmount = () => {
        if (!done) flushSync(() => root.unmount())
        done = true
    }
    cleanup.push(unmount)
    return {
        probe,
        input: () => host.querySelector("input"),
        panel: () => document.body.querySelector(":scope > .panel"),
        unmount,
        async search(term = "") {
            await probe.state.handleSearch(term)
            await flush()
        },
    }
}

describe("the result panel", () => {
    test("is placed fixed against the control's .input-group, through the refs, and shows while open", async () => {
        const page = renderCombobox({ props: { data: ["alpha", "beta"] } })
        await flush()
        expect(page.panel().style.position).toBe("fixed")
        expect(page.panel().style.visibility).toBe("hidden")

        await page.search()

        expect(page.panel().style.visibility).toBe("visible")
        expect(page.panel().style.minWidth).toBe("232px")
        expect(page.panel().style.top).toBe("38px")
        expect(page.panel().style.left).toBe("0px")
        expect(page.panel().querySelectorAll('[role="option"]')).toHaveLength(2)
    })

    test("opens above a control near the bottom, measured through the panel's ref", async () => {
        const page = renderCombobox({ props: { data: ["alpha", "beta"] }, top: () => 700 })
        Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => 208 })
        cleanup.push(() => delete HTMLElement.prototype.offsetHeight)

        await page.search()

        expect(page.panel().style.top).toBe("auto")
        expect(page.panel().style.bottom).toBe("68px")
    })

    test("follows its control once per frame while open; closing and unmounting stop the frames", async () => {
        const frames = new Map()
        let next = 0
        vi.stubGlobal("requestAnimationFrame", (cb) => (frames.set(++next, cb), next))
        vi.stubGlobal("cancelAnimationFrame", (id) => frames.delete(id))
        cleanup.push(() => vi.unstubAllGlobals())
        const runFrame = () => {
            const pending = [...frames.entries()]
            frames.clear()
            pending.forEach(([, cb]) => cb())
            flushSync(() => {})
        }
        let top = 0
        const page = renderCombobox({ props: { data: ["alpha"] }, top: () => top })
        await page.search()
        expect(frames.size).toBe(1)

        top = 100 // the control moved without a scroll or a resize
        runFrame()
        expect(page.panel().style.top).toBe("138px")
        expect(frames.size).toBe(1)

        page.probe.state.closeResults()
        await flush()
        expect(frames.size).toBe(0)

        await page.search()
        expect(frames.size).toBe(1)
        page.unmount()
        expect(frames.size).toBe(0)
    })
})

describe("the listbox", () => {
    test("every instance has its own listbox id, and each option an id under it", async () => {
        const first = renderCombobox({ props: { data: ["a"] } })
        const second = renderCombobox({ props: { data: ["a"] } })
        const ids = [first, second].map((page) => page.input().getAttribute("aria-controls"))

        expect(new Set(ids).size).toBe(2)
        ids.forEach((id) => expect(document.getElementById(id).getAttribute("role")).toBe("listbox"))
        expect(first.probe.state.optionId(2)).toBe(`${first.probe.state.listboxId}-2`)
    })

    test("the arrow keys highlight a result for assistive technology, and scroll it into view", async () => {
        const scrollIntoView = vi.fn()
        Element.prototype.scrollIntoView = scrollIntoView
        cleanup.push(() => delete Element.prototype.scrollIntoView)
        const page = renderCombobox({ props: { data: ["item 0", "item 1"], confirmSelection: true } })
        await page.search()

        page.probe.state.moveSelection(1)
        page.probe.state.moveSelection(1)
        await flush()

        const option = document.getElementById(page.probe.state.optionId(1))
        expect(page.input().getAttribute("aria-activedescendant")).toBe(option.id)
        expect(option.getAttribute("aria-selected")).toBe("true")
        expect(scrollIntoView).toHaveBeenCalledTimes(2)
        expect(scrollIntoView.mock.contexts[1]).toBe(option)
        expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest" })
    })
})

describe("the owner's selection", () => {
    test("a click on an option selects it, and the input shows its text once the owner holds it", async () => {
        const onSelect = vi.fn()
        const page = renderCombobox({ props: { data: ["alpha", "beta"] }, callbacks: { onSelect } })
        await page.search()

        document.getElementById(page.probe.state.optionId(1)).click()
        await flush()

        expect(onSelect).toHaveBeenCalledWith("beta")
        expect(page.probe.state.selectedItem).toBe("beta")
        expect(page.input().value).toBe("beta")
    })

    test("typing into the controlled input searches with the typed text", async () => {
        const search = vi.fn(async (term) => [`${term}!`])
        const page = renderCombobox({ props: { search } })

        page.probe.state.handleInput("be")
        await flush()

        expect(search).toHaveBeenCalledWith("be")
        expect(page.input().value).toBe("be")
        expect(page.probe.state.items).toEqual(["be!"])
    })
})

describe("StrictMode", () => {
    test("the selection's text is set, and sent as qInput, once on mount", async () => {
        const onQInput = vi.fn()
        const page = renderCombobox({ props: { data: ["alpha"], value: "alpha" }, callbacks: { onQInput } })
        await flush()

        expect(page.input().value).toBe("alpha")
        expect(onQInput.mock.calls).toEqual([["alpha"]])
    })

    test("a click outside still pending at unmount selects nothing", async () => {
        const onSelect = vi.fn()
        const page = renderCombobox({ props: { data: ["alpha"], autoSelect: true }, callbacks: { onSelect } })
        await page.search("a")
        page.probe.state.closeGently()

        page.unmount()
        await new Promise((resolve) => setTimeout(resolve, 300))

        expect(onSelect).not.toHaveBeenCalled()
    })

    test("a click outside closes the panel once its delay passed, with autoSelect selecting the first result", async () => {
        const onSelect = vi.fn()
        const page = renderCombobox({ props: { data: ["alpha"], autoSelect: true }, callbacks: { onSelect } })
        await page.search("a")

        page.probe.state.closeGently()
        await new Promise((resolve) => setTimeout(resolve, 300))
        await flush()

        expect(onSelect.mock.calls).toEqual([["alpha"]])
        expect(page.input().getAttribute("aria-expanded")).toBe("false")
    })

    test("an action called after unmount, from a stale closure, calls back nothing", async () => {
        const onChange = vi.fn()
        const page = renderCombobox({ props: { data: ["alpha"], value: "alpha" }, callbacks: { onChange } })
        await flush()
        const { reset } = page.probe.state

        page.unmount()
        reset()

        expect(onChange).not.toHaveBeenCalled()
    })

    test("the actions keep one identity across renders", async () => {
        const page = renderCombobox({ props: { data: ["alpha"] } })
        const before = page.probe.state
        await page.search()
        const after = page.probe.state

        expect(after).not.toBe(before)
        for (const key of [
            "handleInput",
            "handleSelect",
            "handleSearch",
            "handleEscape",
            "moveSelection",
            "closeGently",
            "setQ",
            "inputRef",
            "resultRef",
            "optionId",
        ]) {
            expect(after[key], key).toBe(before[key])
        }
    })
})

describe("the hook's lifetime", () => {
    test("an owner's layout effect on the first commit can already select, and is called back", async () => {
        const onSelect = vi.fn()
        function Preset() {
            const ac = useAutocomplete({ data: ["alpha"], debounceTime: 0 }, { onSelect })
            useLayoutEffect(() => ac.handleSelect("alpha", 0), [ac.handleSelect])
            return null
        }
        const root = createRoot(document.createElement("div"))
        flushSync(() => root.render(h(StrictMode, null, h(Preset))))
        cleanup.push(() => flushSync(() => root.unmount()))

        expect(onSelect).toHaveBeenCalledWith("alpha")
    })

    test("an <Activity> that hides and shows the combobox again starts it from the owner's value", async () => {
        const probe = {}
        function Combobox() {
            probe.state = useAutocomplete({ data: ["alpha"], value: "alpha", debounceTime: 0 })
            return null
        }
        let show
        function Host() {
            const [visible, setVisible] = useState(true)
            show = setVisible
            return h(Activity, { mode: visible ? "visible" : "hidden" }, h(Combobox))
        }
        const root = createRoot(document.createElement("div"))
        flushSync(() => root.render(h(Host)))
        cleanup.push(() => flushSync(() => root.unmount()))
        await flush()
        expect(probe.state.q).toBe("alpha")

        probe.state.setQ("typed")
        await flush()
        flushSync(() => show(false))
        await flush()
        flushSync(() => show(true))
        await flush()

        expect(probe.state.q).toBe("alpha")
    })

    test("an <Activity> that hides the combobox mid-search shows it again closed, not loading, without the answer", async () => {
        const probe = {}
        let answer
        const search = () => new Promise((resolve) => (answer = resolve))
        function Combobox() {
            probe.state = useAutocomplete({ search, debounceTime: 0 })
            return null
        }
        let show
        function Host() {
            const [visible, setVisible] = useState(true)
            show = setVisible
            return h(Activity, { mode: visible ? "visible" : "hidden" }, h(Combobox))
        }
        const root = createRoot(document.createElement("div"))
        flushSync(() => root.render(h(Host)))
        cleanup.push(() => flushSync(() => root.unmount()))
        await flush()

        const done = probe.state.handleSearch("a")
        await flush()
        expect(probe.state.isLoading).toBe(true)

        flushSync(() => show(false))
        await flush()
        answer(["a 1"])
        await done
        flushSync(() => show(true))
        await flush()

        expect(probe.state.isOpen).toBe(false)
        expect(probe.state.isLoading).toBe(false)
        expect(probe.state.items).toBeUndefined()
    })
})
