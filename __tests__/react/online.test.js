import { test, expect, vi, beforeEach, afterEach } from "vitest"
import { createElement as h, StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"

// What only React shows of useOnline: which components a change re-renders, and what unmounting stops. What the state
// does is the shared scenario `__tests__/contract/online.test.js`. Each test imports the modules afresh.

globalThis.IS_REACT_ACT_ENVIRONMENT = false
const flush = async () => {
    for (let turn = 0; turn < 4; turn++) await new Promise((resolve) => setTimeout(resolve))
    flushSync(() => {})
}

let core, useOnline
let cleanup = []
beforeEach(async () => {
    vi.resetModules()
    core = await import("../../src/core/online/online")
    ;({ useOnline } = await import("../../src/react"))
})
afterEach(() => {
    cleanup.splice(0).forEach((stop) => stop())
    vi.restoreAllMocks()
})

function render(element) {
    const host = document.createElement("div")
    const root = createRoot(host)
    flushSync(() => root.render(element))
    cleanup.push(() => root.unmount())
    return { host, unmount: () => root.unmount() }
}

test("a browser offline event re-renders every component that uses it, and only those, under StrictMode", async () => {
    const renders = { a: 0, b: 0, other: 0 }
    const Status = ({ id }) => (renders[id]++, h("span", null, useOnline().isOnline ? "on" : "off"))
    const Other = () => (renders.other++, null)
    const { host } = render(h(StrictMode, null, h(Status, { id: "a" }), h(Status, { id: "b" }), h(Other)))
    expect(host.textContent).toBe("onon")
    const before = { ...renders }

    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    window.dispatchEvent(new Event("offline"))
    await flush()

    expect(host.textContent).toBe("offoff")
    expect(renders.a).toBeGreaterThan(before.a)
    expect(renders.b).toBeGreaterThan(before.b)
    expect(renders.other).toBe(before.other)
})

test("setOnline keeps one identity, and a set to the same value re-renders nothing", async () => {
    let renders = 0
    const seen = []
    const Status = () => {
        renders++
        const online = useOnline()
        seen.push(online.setOnline)
        return null
    }
    render(h(Status))
    const before = renders

    seen[0](true)
    await flush()
    expect(renders).toBe(before)

    seen[0](false)
    await flush()
    expect(renders).toBeGreaterThan(before)
    expect(new Set(seen).size).toBe(1)
})

test("unmounting ends the subscription", () => {
    const source = core.sharedOnline()
    const subscribe = source.subscribe
    let listening = 0
    vi.spyOn(source, "subscribe").mockImplementation((listener) => {
        listening++
        const stop = subscribe(listener)
        return () => (listening--, stop())
    })
    const Status = () => (useOnline(), null)
    const { unmount } = render(h(StrictMode, null, h(Status)))
    expect(listening).toBe(1)

    unmount()
    expect(listening).toBe(0)
})
