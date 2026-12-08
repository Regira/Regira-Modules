import { describe, test, expect, vi, afterEach } from "vitest"
import { createElement as h, StrictMode, useLayoutEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { createMemoryRouter } from "react-router"
import { RouterProvider } from "react-router/dom"
import { useScreen, usePaging } from "../../src/react"

// What only React shows of the screen and paging: which components a resize re-renders, that every reader shares one
// window listener and the last to unmount removes it, StrictMode's double mount, and the hrefs React Router builds.
// The numbers themselves are the shared scenarios' (`__tests__/contract/paging.test.js`, `screen.test.js`).

globalThis.IS_REACT_ACT_ENVIRONMENT = false
const flush = async () => {
    for (let turn = 0; turn < 4; turn++) await new Promise((resolve) => setTimeout(resolve))
    flushSync(() => {})
}

let cleanup = []
afterEach(() => {
    cleanup.splice(0).forEach((stop) => stop())
    vi.restoreAllMocks()
    Object.defineProperty(window, "innerWidth", { value: 1024, configurable: true, writable: true })
})

/** a component that calls `use()`, counting its renders and keeping what it returned */
function probe(use) {
    const p = { state: undefined, renders: 0 }
    p.Component = function Probe() {
        p.state = use()
        p.renders++
        return null
    }
    return p
}
/** `elements` under a memory router on `path`; returns the router and the unmount */
function render(elements, { path = "/things", basename, strict = false } = {}) {
    const router = createMemoryRouter([{ path: "things", element: h("div", null, ...elements) }], { initialEntries: [path], basename })
    const root = createRoot(document.createElement("div"))
    const tree = h(RouterProvider, { router })
    flushSync(() => root.render(strict ? h(StrictMode, null, tree) : tree))
    let done = false
    const unmount = () => {
        if (done) return
        done = true
        root.unmount()
    }
    cleanup.push(unmount)
    return { router, unmount }
}
/** a real resize: the event, then the shared listener's 250 ms debounce */
async function resizeTo(width) {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true, writable: true })
    window.dispatchEvent(new Event("resize"))
    await new Promise((resolve) => setTimeout(resolve, 300))
    await flush()
}
const count = (spy, type) => spy.mock.calls.filter(([name]) => name === type).length

describe("useScreen", () => {
    test("a resize re-renders the components that read the screen, and not the others", async () => {
        const reader = probe(useScreen)
        const other = probe(() => useState(0))
        render([h(reader.Component, { key: 1 }), h(other.Component, { key: 2 })])
        await flush()
        const [readerBefore, otherBefore] = [reader.renders, other.renders]

        await resizeTo(320)

        expect(reader.state.screen.layout).toBe("xs")
        expect(reader.renders).toBe(readerBefore + 1)
        expect(other.renders).toBe(otherBefore)
    })

    test("a render between resizes hands back the same snapshot", async () => {
        const reader = probe(() => {
            const [, set] = useState(0)
            return { out: useScreen(), rerender: () => set((n) => n + 1) }
        })
        render([h(reader.Component, { key: 1 })])
        await flush()
        const { out, rerender } = reader.state
        const renders = reader.renders

        rerender()
        await flush()

        expect(reader.renders).toBe(renders + 1)
        expect(reader.state.out).toBe(out)
    })

    test("every reader shares one window listener, and the last to unmount removes it", async () => {
        const add = vi.spyOn(window, "addEventListener")
        const remove = vi.spyOn(window, "removeEventListener")
        const one = render([h(probe(useScreen).Component, { key: 1 }), h(probe(useScreen).Component, { key: 2 })])
        const other = render([h(probe(useScreen).Component, { key: 1 })])
        await flush()
        expect(count(add, "resize")).toBe(1)
        expect(count(add, "orientationchange")).toBe(1)

        one.unmount()
        expect(count(remove, "resize")).toBe(0)

        other.unmount()
        expect(count(remove, "resize")).toBe(1)
        expect(count(remove, "orientationchange")).toBe(1)
    })

    test("StrictMode's double mount leaves one listener", async () => {
        const add = vi.spyOn(window, "addEventListener")
        const remove = vi.spyOn(window, "removeEventListener")
        const reader = probe(useScreen)
        render([h(reader.Component, { key: 1 })], { strict: true })
        await flush()

        expect(count(add, "resize") - count(remove, "resize")).toBe(1)

        await resizeTo(320)
        expect(reader.state.screen.layout).toBe("xs")
    })
})

describe("usePaging", () => {
    const paging = (input = {}) => probe(() => usePaging({ pagingInfo: { page: 1, pageSize: 10 }, count: 200, ...input }))

    test("halves the budget when the viewport narrows after the first render, and restores it when it widens", async () => {
        const p = paging()
        render([h(p.Component, { key: 1 })])
        await flush()
        expect(p.state.pages).toHaveLength(9)

        await resizeTo(320)
        expect(p.state.visibleMaxPages).toBe(5)
        expect(p.state.pages).toEqual([1, 2, 3, 4, 5])

        await resizeTo(1200)
        expect(p.state.pages).toHaveLength(9)
    })

    test("a page size that is not a number counts as defaultPageSize, 10 when left out", async () => {
        const given = paging({ pagingInfo: { page: 1 }, count: 100, defaultPageSize: 25 })
        const fallback = paging({ pagingInfo: { page: 1 }, count: 100 })
        const set = paging({ pagingInfo: { page: 1, pageSize: 50 }, count: 100, defaultPageSize: 25 })
        render([h(given.Component, { key: 1 }), h(fallback.Component, { key: 2 }), h(set.Component, { key: 3 })])
        await flush()

        expect(given.state.totalPages).toBe(4)
        expect(fallback.state.totalPages).toBe(10)
        expect(set.state.totalPages).toBe(2)
    })

    test("pagedHref keeps the rest of the query, and page 1 drops the page", async () => {
        const p = paging()
        render([h(p.Component, { key: 1 })], { path: "/things?page=3&q=lamp" })
        await flush()

        expect(p.state.pagedHref(1)).toBe("/things?q=lamp")
        expect(p.state.pagedHref(2)).toBe("/things?page=2&q=lamp")
    })

    test("pagedHref drops the hash, as pagedRoute does", async () => {
        const p = paging()
        render([h(p.Component, { key: 1 })], { path: "/things?q=lamp#details" })
        await flush()

        expect(p.state.pagedHref(2)).toBe("/things?q=lamp&page=2")
    })

    test("pagedHref writes the query as URLSearchParams does: a bare key gets an =, reserved characters are encoded", async () => {
        const p = paging()
        render([h(p.Component, { key: 1 })], { path: "/things?flag&q=a%26b+c%2F%C3%A9&page=3" })
        await flush()

        // vue-router's pagedRoute gives /things?flag&q=a%26b+c/%C3%A9: the same query, decoded
        expect(p.state.pagedHref(1)).toBe("/things?flag=&q=a%26b+c%2F%C3%A9")
        expect(p.state.pagedHref(2)).toBe("/things?flag=&q=a%26b+c%2F%C3%A9&page=2")
    })

    test("pagedHref carries the router's basename", async () => {
        const p = paging()
        render([h(p.Component, { key: 1 })], { path: "/app/things?q=lamp", basename: "/app" })
        await flush()

        expect(p.state.pagedHref(2)).toBe("/app/things?q=lamp&page=2")
    })

    test("pagedHref follows a navigation", async () => {
        const p = paging()
        const { router } = render([h(p.Component, { key: 1 })])
        await flush()

        await router.navigate("/things?q=desk")
        await flush()

        expect(p.state.pagedHref(4)).toBe("/things?q=desk&page=4")
    })

    test("handleChangePage keeps one identity and calls the latest onChange once", async () => {
        const calls = []
        let setProps
        const p = probe(() => {
            const [props, set] = useState({ pagingInfo: { page: 1, pageSize: 10 }, tag: "first" })
            setProps = set
            return usePaging({ pagingInfo: props.pagingInfo, count: 200, onChange: (value) => calls.push([props.tag, value]) })
        })
        render([h(p.Component, { key: 1 })])
        await flush()
        const first = p.state.handleChangePage

        setProps({ pagingInfo: { page: 2, pageSize: 25 }, tag: "second" })
        await flush()
        p.state.handleChangePage(3)

        expect(p.state.handleChangePage).toBe(first)
        expect(calls).toEqual([["second", { page: 3, pageSize: 25 }]])
    })

    test("handleChangePage passes on a call from a child's effect, which runs before the owner's", async () => {
        const onChange = vi.fn()
        function Child({ change }) {
            useLayoutEffect(() => change(4), [change])
            return null
        }
        function Owner() {
            const paging = usePaging({ pagingInfo: { page: 1, pageSize: 10 }, count: 200, onChange })
            return h(Child, { change: paging.handleChangePage })
        }
        render([h(Owner, { key: 1 })])
        await flush()

        expect(onChange).toHaveBeenCalledExactlyOnceWith({ page: 4, pageSize: 10 })
    })

    test("handleChangePage calls nothing once the component unmounted", async () => {
        const onChange = vi.fn()
        const p = paging({ onChange })
        const { unmount } = render([h(p.Component, { key: 1 })])
        await flush()
        const { handleChangePage } = p.state

        unmount()
        handleChangePage(2)

        expect(onChange).not.toHaveBeenCalled()
    })
})
