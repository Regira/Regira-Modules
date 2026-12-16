import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"
import { createElement as h } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { runOn } from "./drivers"
import { flush, reactView } from "./react-driver"

// The app's one online state: it starts from the browser, follows its online and offline events, an app may set it,
// and every use sees the same. Each test imports the modules afresh, so each starts a new shared state: a driver here
// imports its layer on first use, after `vi.resetModules()`.

const mounted = []
beforeEach(() => vi.resetModules())
afterEach(() => {
    mounted.splice(0).forEach((unmount) => unmount())
    vi.restoreAllMocks()
})

/** a use of the online state on the named layer: `isOnline` to read, `setOnline` to write */
const uses = {
    async core() {
        const { sharedOnline } = await import("../../src/core/online/online")
        const source = sharedOnline()
        return { isOnline: () => source.get(), setOnline: source.set }
    },
    async vue() {
        const { useOnlineChecker } = await import("../../src/vue/online")
        const { isOnline } = useOnlineChecker()
        return { isOnline: () => isOnline.value, setOnline: (value) => void (isOnline.value = value) }
    },
    async react() {
        const { useOnline } = await import("../../src/react/online")
        let state
        const Probe = () => ((state = useOnline()), null)
        const root = createRoot(document.createElement("div"))
        flushSync(() => root.render(h(Probe)))
        mounted.push(() => root.unmount())
        const view = reactView(() => state)
        return { isOnline: () => view.read("isOnline"), setOnline: (value) => view.call("setOnline", value) }
    },
}

const goOffline = () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    window.dispatchEvent(new Event("offline"))
}

runOn(["core", "vue", "react"], "online", (driver) => {
    const use = () => uses[driver.name]()

    test("starts from the browser", async () => {
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
        expect((await use()).isOnline()).toBe(false)
    })

    test("a navigator without onLine, as on a server, counts as online", async () => {
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(undefined)
        expect((await use()).isOnline()).toBe(true)
    })

    test("follows the browser's offline and online events", async () => {
        const online = await use()
        expect(online.isOnline()).toBe(true)

        goOffline()
        await flush()
        expect(online.isOnline()).toBe(false)

        vi.spyOn(navigator, "onLine", "get").mockReturnValue(true)
        window.dispatchEvent(new Event("online"))
        await flush()
        expect(online.isOnline()).toBe(true)
    })

    test("an app may set it, and every use sees the same", async () => {
        const one = await use()
        const other = await use()

        one.setOnline(false) // e.g. a request that got no answer
        await flush()
        expect(other.isOnline()).toBe(false)

        other.setOnline(true)
        await flush()
        expect(one.isOnline()).toBe(true)
    })
})

describe("the layers share it", () => {
    test("what one layer sets, the others read", async () => {
        const core = await uses.core()
        const vue = await uses.vue()
        const react = await uses.react()

        vue.setOnline(false)
        await flush()
        expect([core.isOnline(), react.isOnline()]).toEqual([false, false])

        react.setOnline(true)
        await flush()
        expect([core.isOnline(), vue.isOnline()]).toEqual([true, true])
    })
})
