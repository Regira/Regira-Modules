import { describe, test, expect, vi, afterEach } from "vitest"
import { createElement as h, StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { createMemoryRouter, Outlet } from "react-router"
import { RouterProvider } from "react-router/dom"
import { createRegira, RegiraProvider, entityRoutes, useDetailsRoute } from "../../src/react"
import { trackBack } from "../../src/react/route"

// What only React shows of useDetailsRoute: a navigation re-renders it, and the way back through the entry the app
// came from, which the regira keeps by following its router. The naming rules are the shared scenario
// `__tests__/contract/details-route.test.js`.

globalThis.IS_REACT_ACT_ENVIRONMENT = false
const flush = async () => {
    for (let turn = 0; turn < 4; turn++) await new Promise((resolve) => setTimeout(resolve))
    flushSync(() => {})
}
const Blank = () => null

let cleanup = []
afterEach(() => {
    cleanup.splice(0).forEach((stop) => stop())
    vi.restoreAllMocks()
})

/** the thing slice's routes, its details page showing what useDetailsRoute reads, on `entries` */
function mount(entries, { regira: withRegira = true, strict = false } = {}) {
    const seen = []
    const Details = () => {
        const route = useDetailsRoute()
        seen.push(route)
        return h(Outlet)
    }
    const routes = [
        ...entityRoutes({ key: "Thing", routePrefix: "things" }, { Overview: Blank, Details, Fiche: Blank, Form: Blank }),
        ...entityRoutes({ key: "Model", routePrefix: "brands/:brandId/models" }, { Overview: Blank, Details, Form: Blank }),
        { path: "/other", Component: Blank },
    ]
    const router = createMemoryRouter(routes, { initialEntries: entries, initialIndex: entries.length - 1 })
    const regira = withRegira ? createRegira({ router }) : createRegira()
    const root = createRoot(document.createElement("div"))
    const app = h(RegiraProvider, { regira }, h(RouterProvider, { router }))
    flushSync(() => root.render(strict ? h(StrictMode, null, app) : app))
    cleanup.push(() => (root.unmount(), regira.dispose()))
    return { router, regira, latest: () => (flushSync(() => {}), seen[seen.length - 1]), seen, go: (to) => router.navigate(to, { flushSync: true }) }
}

describe("useDetailsRoute", () => {
    test("a navigation from the form to the fiche re-renders it", async () => {
        const page = mount(["/things/7/edit"], { strict: true })
        expect(page.latest()).toMatchObject({ page: "ThingForm", isForm: true, isFiche: false, hasFiche: true })

        await page.go("/things/7/details")
        await flush()

        expect(page.latest()).toMatchObject({ page: "ThingFiche", isForm: false, isFiche: true, hasFiche: true })
    })

    test("a slice without a fiche has none", () => {
        expect(mount(["/brands/3/models/9/edit"]).latest().hasFiche).toBe(false)
    })

    test("the overview route's params come from the page's", () => {
        expect(mount(["/brands/3/models/9/edit"]).latest().overviewPath).toBe("/brands/3/models")
    })

    test("coming from an overview, the way back is that entry, its query string kept", async () => {
        const page = mount(["/things"])
        await page.go("/things?q=x&page=2")
        await page.go("/things/7/edit")
        await flush()

        expect(page.latest().overviewPath).toBe("/things?q=x&page=2")
    })

    test("an overview whose path has params counts as one", async () => {
        const page = mount(["/brands/3/models"])
        await page.go("/brands/3/models?q=x")
        await page.go("/brands/3/models/9/edit")
        await flush()

        expect(page.latest().overviewPath).toBe("/brands/3/models?q=x")
    })

    test("coming from another page, or with no entry before, the way back is the overview route", async () => {
        const page = mount(["/things/7/edit"])
        expect(page.latest().overviewPath).toBe("/things")

        await page.go("/other")
        await page.go("/things/8/edit")
        await flush()
        expect(page.latest().overviewPath).toBe("/things")
    })

    test("the entry before is read on mount: moving to another item keeps the way back, as Vue's useDetails does", async () => {
        const page = mount(["/things"])
        await page.go("/things?q=x")
        await page.go("/things/7/edit")
        await page.go("/things/8/edit")
        await flush()

        expect(page.latest().overviewPath).toBe("/things?q=x")
    })

    test("on the page around the form and the fiche, before /:id goes on to the form, there is no overview", () => {
        const page = mount(["/things/7"])
        expect(page.seen[0]).toMatchObject({ page: "ThingDetails", overviewPath: undefined })
    })

    test("without the regira's router it names what is missing", () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {})
        mount(["/things/7/edit"], { regira: false })
        // the router's error boundary catches it
        expect(error.mock.calls.flat().map(String).join("\n")).toMatch(/createRegira\(\{ router \}\) was given none/)
    })
})

describe("trackBack", () => {
    const entries = ["/a", "/b", "/c"].map((path) => ({ path, Component: Blank }))

    test("a push adds an entry, a replace swaps the current one, and a pop moves to one already seen", async () => {
        const router = createMemoryRouter(entries, { initialEntries: ["/a"] })
        const trail = trackBack(router)
        cleanup.push(trail.stop)
        expect(trail.back()).toBeUndefined()

        await router.navigate("/b")
        expect(trail.back()).toBe("/a")

        await router.navigate("/c?x=1#h", { replace: true })
        expect(trail.back()).toBe("/a")

        await router.navigate("/b")
        expect(trail.back()).toBe("/c?x=1#h")

        await router.navigate(-1)
        expect(trail.back()).toBe("/a")

        await router.navigate(1)
        expect(trail.back()).toBe("/c?x=1#h")
    })

    test("stopped, it follows no more navigations", async () => {
        const router = createMemoryRouter(entries, { initialEntries: ["/a"] })
        const trail = trackBack(router)
        trail.stop()

        await router.navigate("/b")
        expect(trail.back()).toBeUndefined()
    })

    test("a regira's dispose stops its trail", async () => {
        const page = mount(["/things"])
        await page.go("/things?q=x")
        cleanup.pop()() // unmounts and disposes
        await page.router.navigate("/things/7/edit")
        expect(page.router.state.location.pathname).toBe("/things/7/edit")
        // the trail, read by a page mounted now, still has the entry before dispose: nothing moved it
        const { backOf } = await import("../../src/react/regira")
        expect(backOf(page.regira).back()).toBe("/things")
    })

    test("a pop to an entry it never saw starts over, with no entry before", async () => {
        const router = createMemoryRouter(entries, { initialEntries: ["/a", "/b"], initialIndex: 1 })
        const trail = trackBack(router)
        cleanup.push(trail.stop)

        await router.navigate(-1)
        expect(trail.back()).toBeUndefined()
    })
})
