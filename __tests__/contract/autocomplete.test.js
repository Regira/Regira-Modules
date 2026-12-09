import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"
import { createAutocomplete } from "../../src/core/ui/autocomplete"
import { frozenBox, runOn } from "./drivers"

// An autocomplete is a combobox over the results of a debounced search: the owner holds the selection (`modelValue`)
// and gets each new one as `update:modelValue`, `update:idValue` and `select`; the text is sent as `qInput`. The arrow
// keys move through the results, Enter and a click select, Escape and a click outside close the panel. Where the panel
// goes is `__tests__/core/autocomplete-placement.test.js`; what the DOM does with it stays under `__tests__/vue` and
// `__tests__/react`.

const selects = (events) => events.filter(([name]) => name == "select").map(([, arg]) => arg)
const qInputs = (events) => events.filter(([name]) => name == "qInput").map(([, arg]) => arg)
const notQInput = (events) => events.filter(([name]) => name != "qInput")
/** what an Escape key gives the handler: it records whether the key was stopped */
const escapeKey = () => ({ stopPropagation: vi.fn(), preventDefault: vi.fn() })
const advance = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
/** a search whose answers the test gives, one per call, in any order */
function deferredSearch() {
    const answers = {}
    const search = vi.fn((term) => new Promise((resolve) => (answers[term] = resolve)))
    return { search, answer: (term, result) => answers[term](result) }
}

describe("createAutocomplete", () => {
    test("needs a search or data", () => {
        expect(() => createAutocomplete({ box: frozenBox, props: () => ({}), emit: () => {} })).toThrow("prop search or data is required")
    })
})

runOn(["core", "vue", "react"], "autocomplete", (driver) => {
    let mounted = []
    beforeEach(() => {
        // the debounce and the close after a click outside wait on these; the drivers wait on none
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    })
    afterEach(() => {
        mounted.forEach((page) => page.unmount?.())
        mounted = []
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    async function autocomplete(props, dom) {
        const page = await driver.autocomplete({ props: { debounceTime: 0, ...props }, dom })
        mounted.push(page)
        const { view } = page
        return {
            ...page,
            /** the search, answered: the debounce wait has passed */
            async search(term) {
                const done = view.call("handleSearch", term)
                await advance(0)
                await done
                view.read("items")
            },
            /** what the framework layer runs after the change: its watchers and its render */
            async settle(ms = 0) {
                await advance(ms)
                view.read("q")
            },
            /** Enter, as the input sends it: the selection and the highlighted index */
            enter: () => view.call("handleSelect", view.read("selectedItem"), view.read("selectedIndex")),
        }
    }

    describe("the selection", () => {
        const rows = [
            { id: 1, title: "alpha" },
            { id: 2, title: "beta" },
        ]
        const byTitle = { idSelector: (x) => x?.id, displayItemFormatter: (x) => x?.title ?? "" }

        test("a selection sends the item, its id and `select`, in that order", async () => {
            const page = await autocomplete({ data: rows, ...byTitle })
            await page.search("")

            page.view.call("handleSelect", page.view.read("items")[1], 1)

            expect(notQInput(page.events)).toEqual([
                ["update:modelValue", rows[1]],
                ["update:idValue", 2],
                ["select", rows[1]],
            ])
            expect(page.view.read("selectedIndex")).toBe(1)
            expect(page.view.read("isOpen")).toBe(false)
        })

        test("selecting what the owner already holds sends nothing", async () => {
            const page = await autocomplete({ data: ["alpha", "beta"], modelValue: "alpha" })
            await page.search("")

            page.view.call("handleSelect", "alpha", 0)

            expect(notQInput(page.events)).toEqual([])
            expect(page.view.read("q")).toBe("alpha")
        })

        test("the text is the owner's selection: on mount, and each one the owner takes", async () => {
            const page = await autocomplete({ data: ["alpha", "beta"], modelValue: "beta" })
            expect(page.view.read("q")).toBe("beta")
            expect(page.view.read("selectedItem")).toBe("beta")

            await page.setProps({ modelValue: "alpha" })

            expect(page.view.read("q")).toBe("alpha")
            expect(page.view.read("selectedItem")).toBe("alpha")
        })

        test("the text after a select is the owner's: empty until the owner takes it, as one that keeps no selection does", async () => {
            const page = await autocomplete({ data: ["alpha", "beta"] })
            await page.search("")

            page.view.call("handleSelect", "beta", 1)
            expect(page.view.read("q")).toBe("")

            await page.setProps({ modelValue: "beta" })
            expect(page.view.read("q")).toBe("beta")
        })

        test("typing clears the selection and searches", async () => {
            const page = await autocomplete({ data: ["alpha", "beta"], modelValue: "alpha" })
            page.view.write("q", "be")

            void page.view.call("handleInput")

            expect(notQInput(page.events)).toEqual([
                ["update:modelValue", undefined],
                ["update:idValue", undefined],
                ["select", undefined],
            ])
            expect(page.view.read("isOpen")).toBe(true)
            await advance(0)
            expect(page.view.read("items")).toEqual(["beta"])
        })

        test("reset empties the text, clears the selection and closes", async () => {
            const page = await autocomplete({ data: ["alpha"], modelValue: "alpha" })
            await page.search("")

            page.view.call("reset")

            expect(page.view.read("q")).toBe("")
            expect(page.view.read("isOpen")).toBe(false)
            expect(page.view.read("selectedIndex")).toBe(-1)
            expect(selects(page.events)).toEqual([undefined])
        })
    })

    describe("the search", () => {
        test("before the first search the results are the data", async () => {
            const data = ["alpha", "beta"]
            const page = await autocomplete({ data })
            expect(page.view.read("items")).toEqual(data)
        })

        test("without a search, the data whose text starts with the term, whatever its case", async () => {
            const page = await autocomplete({ data: ["Alpha", "alpine", "beta", "an alpha"] })

            await page.search("AL")

            expect(page.view.read("items")).toEqual(["Alpha", "alpine"])
        })

        test("a search answers instead of the data, cut to maxResults", async () => {
            const search = vi.fn(async (term) => [`${term} 1`, `${term} 2`, `${term} 3`])
            const page = await autocomplete({ data: ["unused"], search, maxResults: 2 })

            await page.search("x")

            expect(search).toHaveBeenCalledWith("x")
            expect(page.view.read("items")).toEqual(["x 1", "x 2"])
        })

        test("while it searches the panel is open, loading, and shows no results", async () => {
            let answer
            const search = () => new Promise((resolve) => (answer = resolve))
            const page = await autocomplete({ data: [], search })

            const done = page.view.call("handleSearch", "a")
            await advance(0)

            expect(page.view.read("isOpen")).toBe(true)
            expect(page.view.read("isLoading")).toBe(true)
            expect(page.view.read("items")).toBeUndefined()

            answer(["a 1"])
            await done
            expect(page.view.read("isLoading")).toBe(false)
            expect(page.view.read("items")).toEqual(["a 1"])
        })

        test("searches inside the debounce wait run once, with the last term, and all of them settle", async () => {
            const search = vi.fn(async (term) => [term])
            const page = await autocomplete({ data: [], search, debounceTime: 250 })

            const first = page.view.call("handleSearch", "a")
            await advance(100)
            const second = page.view.call("handleSearch", "ab")
            await advance(249)
            expect(search).not.toHaveBeenCalled()
            await advance(1)
            await Promise.all([first, second])

            expect(search.mock.calls).toEqual([["ab"]])
            expect(page.view.read("items")).toEqual(["ab"])
        })

        test("only the newest search shows: an older one answering after it changes neither its results nor its spinner", async () => {
            const { search, answer } = deferredSearch()
            const page = await autocomplete({ data: [], search })

            const older = page.view.call("handleSearch", "a")
            await advance(0)
            const newer = page.view.call("handleSearch", "ab")
            await advance(0)
            expect(search.mock.calls).toEqual([["a"], ["ab"]])

            answer("a", ["a 1"])
            await older
            expect(page.view.read("isLoading")).toBe(true)
            expect(page.view.read("items")).toBeUndefined()

            answer("ab", ["ab 1"])
            await newer
            expect(page.view.read("isLoading")).toBe(false)
            expect(page.view.read("items")).toEqual(["ab 1"])
        })

        test("an older search answering last leaves the newer one's results", async () => {
            const { search, answer } = deferredSearch()
            const page = await autocomplete({ data: [], search })

            const older = page.view.call("handleSearch", "a")
            await advance(0)
            const newer = page.view.call("handleSearch", "ab")
            await advance(0)

            answer("ab", ["ab 1"])
            await newer
            answer("a", ["a 1"])
            await older

            expect(page.view.read("isLoading")).toBe(false)
            expect(page.view.read("items")).toEqual(["ab 1"])
        })

        test("Escape drops the search in flight: its answer fills nothing and leaves no spinner", async () => {
            const { search, answer } = deferredSearch()
            const page = await autocomplete({ data: [], search })
            const done = page.view.call("handleSearch", "a")
            await advance(0)

            page.view.call("handleEscape", escapeKey())
            expect(page.view.read("isLoading")).toBe(false)

            answer("a", ["a 1"])
            await done
            expect(page.view.read("isOpen")).toBe(false)
            expect(page.view.read("isLoading")).toBe(false)
            expect(page.view.read("items")).toBeUndefined()
        })

        test("a selection drops the search in flight", async () => {
            const { search, answer } = deferredSearch()
            const page = await autocomplete({ data: [], search })
            const done = page.view.call("handleSearch", "a")
            await advance(0)

            page.view.call("handleSelect", "chosen", 0)

            answer("a", ["a 1"])
            await done
            expect(page.view.read("isOpen")).toBe(false)
            expect(page.view.read("isLoading")).toBe(false)
            expect(page.view.read("items")).toBeUndefined()
            expect(selects(page.events)).toEqual(["chosen"])
        })

        test("a click outside drops the search in flight once it closes", async () => {
            const { search, answer } = deferredSearch()
            const page = await autocomplete({ data: [], search })
            const done = page.view.call("handleSearch", "a")
            await advance(0)

            page.view.call("closeGently")
            await advance(250)

            answer("a", ["a 1"])
            await done
            expect(page.view.read("isOpen")).toBe(false)
            expect(page.view.read("isLoading")).toBe(false)
            expect(page.view.read("items")).toBeUndefined()
        })

        test("the highlighted result is the owner's selection, by id", async () => {
            const page = await autocomplete({ data: ["alpha", "beta"], modelValue: "beta" })

            await page.search("")

            expect(page.view.read("selectedIndex")).toBe(1)
        })
    })

    describe("qInput", () => {
        test("each change of the text is sent once", async () => {
            const page = await autocomplete({ data: ["alpha"] })

            page.view.write("q", "a")
            await page.settle()
            page.view.write("q", "a")
            await page.settle()
            page.view.write("q", "al")
            await page.settle()
            page.view.call("reset")
            await page.settle()

            expect(qInputs(page.events)).toEqual(["a", "al", ""])
        })

        test("the selection's text on mount is sent too", async () => {
            const page = await autocomplete({ data: ["alpha"], modelValue: "alpha" })
            await page.settle()

            expect(qInputs(page.events)).toEqual(["alpha"])
        })
    })

    describe("the arrow keys", () => {
        const three = ["item 0", "item 1", "item 2"]

        test("select as they move", async () => {
            const page = await autocomplete({ data: three })
            await page.search("")

            page.view.call("moveSelection", 1)
            page.view.call("moveSelection", 1)

            expect(selects(page.events)).toEqual(["item 0", "item 1"])
            expect(page.view.read("selectedIndex")).toBe(1)
        })

        test("stop at either end", async () => {
            const page = await autocomplete({ data: three })
            await page.search("")

            page.view.call("moveSelection", -1)
            expect(selects(page.events)).toEqual([])

            page.view.call("moveSelection", 2)
            page.view.call("moveSelection", 1)
            page.view.call("moveSelection", 1)
            expect(selects(page.events)).toEqual(["item 1", "item 2"])
            expect(page.view.read("selectedIndex")).toBe(2)
        })

        test("after Escape they search and open, selecting nothing", async () => {
            const page = await autocomplete({ data: ["alpha", "beta"] })
            page.view.write("q", "al")
            await page.search()
            page.view.call("handleEscape", escapeKey())

            page.view.call("moveSelection", 1)
            await advance(0)

            expect(selects(page.events)).toEqual([])
            expect(page.view.read("isOpen")).toBe(true)
        })

        test("on a closed panel they move on from a selection", async () => {
            const page = await autocomplete({ data: ["item 0", "item 0 b"], modelValue: "item 0" })
            await page.search()
            page.view.call("closeResults")

            page.view.call("moveSelection", 1)

            expect(selects(page.events)).toEqual(["item 0 b"])
            expect(page.view.read("isOpen")).toBe(false)
        })

        test("while the results load they do nothing", async () => {
            const page = await autocomplete({ data: ["a"] })
            void page.view.call("handleSearch")

            expect(() => page.view.call("moveSelection", 1)).not.toThrow()
            expect(selects(page.events)).toEqual([])
            await advance(0)
        })
    })

    describe("the footer", () => {
        /** a key pressed on a footer action; it records whether the key was stopped or its default prevented */
        const footerKey = (key) => ({ key, stopPropagation: vi.fn(), preventDefault: vi.fn() })
        let rendered = []
        afterEach(() => {
            rendered.forEach((el) => el.remove())
            rendered = []
        })
        /** the input and the result panel the framework layer renders, with a footer of `actions` (a `-` disables one) */
        function render(actions = ["create", "browse"]) {
            const input = document.createElement("input")
            const result = document.createElement("div")
            result.innerHTML =
                `<div role="listbox"></div><div class="rg-autocomplete__footer">` +
                actions.map((a) => `<button type="button" data-action="${a.replace("-", "")}"${a.startsWith("-") ? " disabled" : ""}>${a}</button>`).join("") +
                `</div>`
            const outside = document.createElement("button")
            rendered.push(input, result, outside)
            document.body.append(input, result, outside)
            const dom = { input, result }
            /** what has the focus: a footer action by name, the input, or anything else */
            const focused = () => (document.activeElement === input ? "input" : (document.activeElement?.dataset?.action ?? "elsewhere"))
            return { dom, focused, outside }
        }

        test("↓ past the last result focuses the footer's first action, leaving the last result highlighted", async () => {
            const { dom, focused } = render()
            const page = await autocomplete({ data: ["item 0", "item 1"] }, dom)
            await page.search("")

            page.view.call("moveSelection", 1)
            page.view.call("moveSelection", 1)
            page.view.call("moveSelection", 1)

            expect(focused()).toBe("create")
            expect(page.view.read("footerIndex")).toBe(0)
            expect(page.view.read("selectedIndex")).toBe(1)
            expect(page.view.read("isOpen")).toBe(true)
        })

        test("with no results ↓ goes straight to the footer", async () => {
            const { dom, focused } = render()
            const page = await autocomplete({ data: ["alpha"] }, dom)
            await page.search("zz")

            page.view.call("moveSelection", 1)

            expect(focused()).toBe("create")
        })

        test("without an enabled action ↓ stops at the last result", async () => {
            const { dom, focused } = render(["-create"])
            const page = await autocomplete({ data: ["item 0"] }, dom)
            await page.search("")

            page.view.call("moveSelection", 1)
            page.view.call("moveSelection", 1)

            expect(page.view.read("footerIndex")).toBe(-1)
            expect(page.view.read("selectedIndex")).toBe(0)
            expect(focused()).toBe("elsewhere")
        })

        test("a closed panel keeps the focus on the input", async () => {
            const { dom, focused } = render()
            const page = await autocomplete({ data: ["item 0", "item 1"], modelValue: "item 0" }, dom)
            await page.search("")
            page.view.call("closeResults")

            page.view.call("moveSelection", 1)
            page.view.call("moveSelection", 1)

            expect(page.view.read("footerIndex")).toBe(-1)
            expect(focused()).toBe("elsewhere")
        })

        test("the arrow keys, Home and End move between the actions and stop at either end", async () => {
            const { dom, focused } = render(["create", "-skipped", "browse", "more"])
            const page = await autocomplete({ data: [] }, dom)
            await page.search("")
            page.view.call("moveSelection", 1)

            const seen = ["ArrowRight", "ArrowDown", "ArrowDown", "ArrowLeft", "Home", "ArrowLeft", "End"].map((key) => {
                const e = footerKey(key)
                page.view.call("handleFooterKeydown", e)
                expect(e.preventDefault).toHaveBeenCalled()
                return focused()
            })

            expect(seen).toEqual(["browse", "more", "more", "browse", "create", "create", "more"])
            expect(page.view.read("footerIndex")).toBe(2)
        })

        test("↑ goes back to the input with the panel open", async () => {
            const { dom, focused } = render()
            const page = await autocomplete({ data: ["item 0"] }, dom)
            await page.search("")
            page.view.call("moveSelection", 1)
            page.view.call("moveSelection", 1)

            page.view.call("handleFooterKeydown", footerKey("ArrowUp"))

            expect(focused()).toBe("input")
            expect(page.view.read("footerIndex")).toBe(-1)
            expect(page.view.read("isOpen")).toBe(true)
            expect(page.view.read("selectedIndex")).toBe(0)
        })

        test("Escape closes the panel, with the focus back on the input and the key stopped there", async () => {
            const { dom, focused } = render()
            const page = await autocomplete({ data: ["alpha"] }, dom)
            page.view.write("q", "zz")
            await page.search()
            page.view.call("moveSelection", 1)
            const e = footerKey("Escape")

            page.view.call("handleFooterKeydown", e)

            expect(focused()).toBe("input")
            expect(page.view.read("isOpen")).toBe(false)
            expect(page.view.read("q")).toBe("")
            expect(e.stopPropagation).toHaveBeenCalled()
        })

        test("Tab closes the panel, with the focus back on the input", async () => {
            const { dom, focused } = render()
            const page = await autocomplete({ data: [] }, dom)
            await page.search("")
            page.view.call("moveSelection", 1)
            const e = footerKey("Tab")

            page.view.call("handleFooterKeydown", e)

            expect(focused()).toBe("input")
            expect(page.view.read("isOpen")).toBe(false)
            expect(page.view.read("footerIndex")).toBe(-1)
            expect(e.preventDefault).toHaveBeenCalled()
        })

        test("Enter and Space are left to the action", async () => {
            const { dom, focused } = render()
            const page = await autocomplete({ data: [] }, dom)
            await page.search("")
            page.view.call("moveSelection", 1)

            const keys = [footerKey("Enter"), footerKey(" ")]
            keys.forEach((e) => page.view.call("handleFooterKeydown", e))

            expect(keys.map((e) => e.preventDefault.mock.calls.length)).toEqual([0, 0])
            expect(focused()).toBe("create")
            expect(page.view.read("isOpen")).toBe(true)
        })

        test("an action that closes the panel hands the focus back to the input", async () => {
            const { dom, focused } = render()
            const page = await autocomplete({ data: [] }, dom)
            await page.search("")
            page.view.call("moveSelection", 1)

            page.view.call("closeResults")

            expect(focused()).toBe("input")
            expect(page.view.read("footerIndex")).toBe(-1)
        })

        test("a click elsewhere that closes the panel keeps the focus where it went", async () => {
            const { dom, focused, outside } = render()
            const page = await autocomplete({ data: [] }, dom)
            await page.search("")
            page.view.call("moveSelection", 1)

            outside.focus()
            page.view.call("closeGently")
            await page.settle(250)

            expect(focused()).toBe("elsewhere")
            expect(document.activeElement).toBe(outside)
            expect(page.view.read("isOpen")).toBe(false)
            expect(page.view.read("footerIndex")).toBe(-1)
        })
    })

    describe("Enter", () => {
        test("with nothing to select closes the panel", async () => {
            const page = await autocomplete({ data: ["item"] })
            await page.search()

            page.view.call("handleSelect", undefined, -1)

            expect(page.view.read("isOpen")).toBe(false)
        })
    })

    describe("Escape", () => {
        test("clears text that selected nothing", async () => {
            const page = await autocomplete({ data: ["item"] })
            page.view.write("q", "it")
            await page.search()

            page.view.call("handleEscape", escapeKey())

            expect(page.view.read("q")).toBe("")
            expect(page.view.read("isOpen")).toBe(false)
        })

        test("keeps the text of the selection, and selects nothing", async () => {
            const page = await autocomplete({ data: ["item 0"], modelValue: "item 0" })
            await page.search()

            page.view.call("handleEscape", escapeKey())

            expect(page.view.read("q")).toBe("item 0")
            expect(selects(page.events)).toEqual([])
        })

        test("on an open panel takes the key: a surrounding modal keeps its own, and a native dialog its default action", async () => {
            const page = await autocomplete({ data: ["item"] })
            await page.search()
            const key = escapeKey()

            page.view.call("handleEscape", key)

            expect(key.stopPropagation).toHaveBeenCalledTimes(1)
            expect(key.preventDefault).toHaveBeenCalledTimes(1)
        })

        test("on a closed panel leaves the text and the key alone", async () => {
            const page = await autocomplete({ data: ["item"] })
            page.view.write("q", "it")
            const key = escapeKey()

            page.view.call("handleEscape", key)

            expect(page.view.read("q")).toBe("it")
            expect(key.stopPropagation).not.toHaveBeenCalled()
            expect(key.preventDefault).not.toHaveBeenCalled()
        })

        test("drops the pending close of every click outside", async () => {
            const page = await autocomplete({ data: ["alpha"], autoSelect: true })
            await page.search()
            page.view.call("closeGently")
            page.view.call("closeGently")

            page.view.call("handleEscape", escapeKey())
            page.view.write("q", "typed next")
            page.view.call("openResults")
            await page.settle(300)

            expect(selects(page.events)).toEqual([])
            expect(page.view.read("q")).toBe("typed next")
            expect(page.view.read("isOpen")).toBe(true)
        })
    })

    describe("a click outside", () => {
        test("closes the panel after 250 ms", async () => {
            const page = await autocomplete({ data: ["alpha"] })
            await page.search()

            page.view.call("closeGently")
            await page.settle(249)
            expect(page.view.read("isOpen")).toBe(true)
            await page.settle(1)

            expect(page.view.read("isOpen")).toBe(false)
        })

        test("on a closed panel does nothing", async () => {
            const page = await autocomplete({ data: ["alpha"] })
            page.view.write("q", "zz")

            page.view.call("closeGently")
            await page.settle(300)

            expect(page.view.read("q")).toBe("zz")
        })

        test("selects the one result whose text is the typed text, whatever its case", async () => {
            const page = await autocomplete({ data: ["alpha", "alphabet"] })
            page.view.write("q", "ALPHA")
            await page.search()

            page.view.call("closeGently")
            await page.settle(250)

            expect(selects(page.events)).toEqual(["alpha"])
        })

        test("without a match clears the text; with autoSelect it selects the first result instead", async () => {
            const plain = await autocomplete({ data: ["alpha", "alphabet"] })
            plain.view.write("q", "al")
            await plain.search()
            plain.view.call("closeGently")
            await plain.settle(250)

            expect(selects(plain.events)).toEqual([])
            expect(plain.view.read("q")).toBe("")

            const auto = await autocomplete({ data: ["alpha", "alphabet"], autoSelect: true })
            auto.view.write("q", "al")
            await auto.search()
            auto.view.call("closeGently")
            await auto.settle(250)

            expect(selects(auto.events)).toEqual(["alpha"])
        })

        test("with a selection keeps it, and its text", async () => {
            const page = await autocomplete({ data: ["alpha", "alphabet"], modelValue: "alphabet", autoSelect: true })
            await page.search()

            page.view.call("closeGently")
            await page.settle(250)

            expect(selects(page.events)).toEqual([])
            expect(page.view.read("q")).toBe("alphabet")
        })
    })

    describe("confirmSelection", () => {
        const three = ["item 0", "item 1", "item 2"]
        const confirming = (props = {}) => autocomplete({ data: three, confirmSelection: true, ...props })

        test("the arrow keys only highlight, and Enter selects the highlighted result", async () => {
            const page = await confirming()
            await page.search("")

            page.view.call("moveSelection", 1)
            page.view.call("moveSelection", 1)
            expect(selects(page.events)).toEqual([])
            expect(page.view.read("selectedIndex")).toBe(1)
            expect(page.view.read("q")).toBe("")

            page.enter()

            expect(selects(page.events)).toEqual(["item 1"])
        })

        test("a click selects without the arrow keys", async () => {
            const page = await confirming()
            await page.search("")

            page.view.call("handleSelect", "item 2", 2)

            expect(selects(page.events)).toEqual(["item 2"])
        })

        test("Enter selects the highlighted result over a value already selected", async () => {
            const page = await confirming({ modelValue: "item 0" })
            await page.search("")

            page.view.call("moveSelection", 1)
            page.enter()

            expect(selects(page.events)).toEqual(["item 1"])
        })

        test("Enter on a closed panel ignores a highlight left behind", async () => {
            // the search runs on the selected row's text, so a second row has to match it
            const page = await confirming({ data: ["item 0", "item 0 b"], modelValue: "item 0" })
            await page.search()
            page.view.call("moveSelection", 1)
            expect(page.view.read("selectedIndex")).toBe(1)
            page.view.call("closeResults")

            page.view.call("handleSelect", "item 0", 1)

            expect(selects(page.events)).toEqual([])
        })

        test("Enter on a closed panel ignores a highlighted row a skin passes", async () => {
            const page = await confirming({ data: ["item 0", "item 1"] })
            await page.search()
            page.view.call("moveSelection", 1)
            page.view.call("closeResults")
            const index = page.view.read("selectedIndex")

            page.view.call("handleSelect", page.view.read("items")[index], index)

            expect(selects(page.events)).toEqual([])
        })

        test("a click takes its own row, whatever index the skin's order gives it", async () => {
            const page = await confirming({ data: ["item 0", "item 1"] })
            await page.search()

            page.view.call("handleSelect", "item 1", 0)

            expect(selects(page.events)).toEqual(["item 1"])
        })

        test("Enter takes the highlight over the current selection", async () => {
            const page = await confirming({ data: ["item 0", "item 0 b"], modelValue: "item 0" })
            await page.search()
            page.view.call("moveSelection", 1)

            page.enter()

            expect(selects(page.events).at(-1)).toBe("item 0 b")
        })

        test("Enter on an emptied input selects no row with a blank title, and leaves the panel open", async () => {
            const page = await confirming({ data: ["", "item"] })
            await page.search()

            page.view.call("handleSelect", undefined, -1)

            expect(selects(page.events)).toEqual([])
            expect(page.view.read("isOpen")).toBe(true)
        })

        test("Enter without a highlight selects nothing", async () => {
            const page = await confirming()
            await page.search("")

            page.enter()

            expect(selects(page.events)).toEqual([])
        })

        test("an arrow key on a closed panel opens it instead of highlighting a row nobody sees", async () => {
            const page = await confirming()
            expect(page.view.read("isOpen")).toBe(false)

            page.view.call("moveSelection", 1)
            await page.settle()

            expect(page.view.read("isOpen")).toBe(true)
            expect(page.view.read("selectedIndex")).toBe(-1)

            page.enter()

            expect(selects(page.events)).toEqual([])
        })

        test("Enter with typed text that is one result's selects that result", async () => {
            const page = await confirming()
            page.view.write("q", "item 2")
            await page.search("")

            page.enter()

            expect(selects(page.events)).toEqual(["item 2"])
        })
    })
})

// Not on React: its driver reads the last render, and an unmounted component renders no more, so the read could not
// tell. React's own tests (`__tests__/react/autocomplete.test.js`) cover it through an <Activity> that hides the control.
runOn(["core", "vue"], "autocomplete, unmounted", (driver) => {
    beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }))
    afterEach(() => vi.useRealTimers())

    test("unmounting drops the search in flight: its answer fills nothing and leaves no spinner", async () => {
        const { search, answer } = deferredSearch()
        const page = await driver.autocomplete({ props: { debounceTime: 0, data: [], search } })
        const done = page.view.call("handleSearch", "a")
        await advance(0)

        page.unmount()
        answer("a", ["a 1"])
        await done

        expect(page.view.read("items")).toBeUndefined()
        expect(page.view.read("isLoading")).toBe(false)
        expect(page.view.read("isOpen")).toBe(false)
    })
})
