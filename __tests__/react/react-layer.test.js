import { describe, test, expect, vi, afterEach } from "vitest"
import { createElement as h, Activity, StrictMode, useEffect, useLayoutEffect } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { createMemoryRouter, matchRoutes, Outlet } from "react-router"
import { RouterProvider } from "react-router/dom"
import {
    createRegira,
    RegiraProvider,
    useRegira,
    useAuth,
    useLang,
    useOnAuthenticated,
    useNavigateByName,
    useSearchView,
    useRouteOverview,
    useDetails,
    useListItemInput,
    useModalForm,
    usePooledEntity,
    createStore,
    PoolCache,
    entityRoutes,
    pathByName,
    routeAllows,
    useFilter,
} from "../../src/react"
import { routeNames } from "../../src/react/route"
import { storeOf, useEvent } from "../../src/react/box"

// What only React shows, and the shared scenarios (`__tests__/contract`) cannot: StrictMode's double mount, which
// components re-render, what unmounting stops, and the app-wide wiring `createRegira` and `start` do.

globalThis.IS_REACT_ACT_ENVIRONMENT = false
const flush = async () => {
    for (let turn = 0; turn < 4; turn++) await new Promise((resolve) => setTimeout(resolve))
    flushSync(() => {})
}

class Product {
    constructor() {
        this.id = 0
        this.title = ""
    }
    get $id() {
        return this.id
    }
    get $title() {
        return this.title
    }
}
const product = (values) => Object.assign(new Product(), values)
const jwt = (claims = {}) => `header.${btoa(JSON.stringify({ sub: "1", name: "u", exp: 9999999999, nbf: 0, ...claims }))}.signature`
const Blank = () => null

let cleanup = []
afterEach(() => {
    cleanup.splice(0).forEach((stop) => stop())
    vi.restoreAllMocks()
})

/** `components` above the routes, under StrictMode, a RegiraProvider and a memory data router on `path` */
function render(components, { path = "/things", routes, regira: options = {}, strict = true } = {}) {
    const children = routes ?? [
        { path: "things", Component: Blank, handle: { name: "ThingOverview" } },
        { path: "things/:id", Component: Blank, handle: { name: "ThingForm" } },
        { path: "public", Component: Blank, handle: { name: "Public", allowAnonymous: true } },
        { path: "admin", Component: Blank, handle: { name: "Admin", permissions: ["admin"] } },
        { path: "forbidden", Component: Blank, handle: { name: "forbidden", allowAnonymous: true } },
    ]
    const router = createMemoryRouter([{ path: "/", element: h("div", null, ...components.map((C, key) => h(C, { key })), h(Outlet)), children }], {
        initialEntries: [path],
    })
    const regira = createRegira({ ...options, router })
    const host = document.createElement("div")
    const root = createRoot(host)
    const app = h(RegiraProvider, { regira }, h(RouterProvider, { router }))
    flushSync(() => root.render(strict ? h(StrictMode, null, app) : app))
    cleanup.push(() => (root.unmount(), regira.dispose()))
    return { host, router, regira, root, text: () => (flushSync(() => {}), host.textContent) }
}

function heldService() {
    const calls = { search: [], details: [] }
    return {
        calls,
        search: (so) => new Promise((resolve) => calls.search.push({ so, resolve })),
        details: (id) => new Promise((resolve) => calls.details.push({ id, resolve })),
        newEntity: async () => product({}),
        toEntity: product,
    }
}

describe("StrictMode's double mount", () => {
    test("a route overview searches once, and shows what it found", async () => {
        const service = heldService()
        function List() {
            const view = useSearchView({ service, searchObject: {} })
            useRouteOverview({ ...view.controller, handler: () => view.searchHandler() })
            return h("p", null, (view.items ?? []).map((x) => x.$title).join(","))
        }
        const page = render([List])
        await flush()

        expect(service.calls.search).toHaveLength(1)
        service.calls.search[0].resolve({ items: [product({ id: 1, title: "Chair" })], count: 1 })
        await flush()
        expect(page.text()).toBe("Chair")
    })

    test("a details page loads once", async () => {
        const service = heldService()
        function Page() {
            const { item } = useDetails(service)
            return h("p", null, item?.$title ?? "")
        }
        const page = render([Page], { path: "/things/7" })
        await flush()

        expect(service.calls.details.map((call) => call.id)).toEqual(["7"])
        service.calls.details[0].resolve(product({ id: 7, title: "Laptop" }))
        await flush()
        expect(page.text()).toBe("Laptop")
    })

    test("a view that searches in its own effect searches twice, and the newest search wins", async () => {
        const service = heldService()
        function List() {
            const view = useSearchView({ service, searchObject: {} })
            useEffect(() => void view.searchHandler(true), [view.searchHandler])
            return h("p", null, (view.items ?? []).map((x) => x.$title).join(","))
        }
        const page = render([List])
        await flush()

        expect(service.calls.search).toHaveLength(2) // mount, unmount, mount: one controller, two searches
        service.calls.search[1].resolve({ items: [product({ id: 1, title: "fresh" })], count: 1 })
        service.calls.search[0].resolve({ items: [product({ id: 9, title: "stale" })], count: 1 })
        await flush()
        expect(page.text()).toBe("fresh")
    })
})

describe("unmounting", () => {
    // Vue's overviews report to a feedback of their own, so only React's can reach one that outlives the view
    test("a search that fails after unmount reports nothing to the feedback it was given", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        const failures = []
        const feedback = { pending() {}, success() {}, reset() {}, fail: (...args) => failures.push(args) }
        const searches = []
        const service = { search: () => new Promise((_, reject) => searches.push(reject)), toEntity: product }
        function List() {
            const view = useSearchView({ service, searchObject: {}, feedback })
            useRouteOverview({ ...view.controller, handler: () => view.searchHandler() })
            return null
        }
        const page = render([List])
        await flush()
        expect(searches).toHaveLength(1) // in flight when the view goes
        page.root.unmount()

        searches[0]({ response: { status: 500 } })
        await flush()

        expect(failures).toEqual([])
    })
})

describe("a filter over a route overview", () => {
    test("a reset hands the view a cleared search object, which the URL and the next search take", async () => {
        const service = heldService()
        let filter
        function List() {
            const view = useSearchView({ service, searchObject: {} })
            const { updateOverviewRoute } = useRouteOverview({ ...view.controller, handler: () => view.searchHandler() })
            filter = useFilter({ searchObject: view.searchObject, onChange: view.setSearchObject, onFilter: () => updateOverviewRoute(true) })
            return h("p", null, filter.filterIsActive ? "filtered" : "all")
        }
        const page = render([List], { path: "/things?q=chair" })
        await flush()
        expect(service.calls.search.map((call) => call.so.q)).toEqual(["chair"])
        expect(page.text()).toBe("filtered")

        filter.handleReset()
        await flush()
        expect(new URLSearchParams(page.router.state.location.search).has("q")).toBe(false)
        expect(service.calls.search).toHaveLength(2)
        expect(service.calls.search[1].so.q).toBeUndefined()
        expect(page.text()).toBe("all")
    })

    test("an edit and an update in one event hand on the edited search object, which the last render has not seen", async () => {
        const events = []
        let filter
        function Filter() {
            filter = useFilter({
                searchObject: { q: "old" },
                onChange: (so) => events.push(["change", so.q, so]),
                onFilter: (so) => events.push(["filter", so.q, so]),
            })
            return null
        }
        render([Filter])
        await flush()

        filter.handleUpdate({ q: "new" })
        filter.handleUpdate()

        // onFilter gets the very object onChange was handed
        expect(events[1][2]).toBe(events[0][2])
        expect(events.map(([name, q]) => [name, q])).toEqual([
            ["change", "new"],
            ["filter", "new"],
            ["change", "old"],
            ["filter", "old"],
        ])
    })
})

describe("pooled entities", () => {
    function pool() {
        const store = createStore({ toEntity: product }, "Product", new PoolCache({ interval: 0 }))
        store.set({ id: 7, title: "Laptop" })
        store.set({ id: 8, title: "Mouse" })
        return store
    }

    test("an edit through one view shows in every view of that entity, re-renders only those, and keeps the class", async () => {
        const store = pool()
        const renders = { card7: 0, card8: 0 }
        let edit, edited
        const Card = (id) =>
            function CardOf() {
                const [item] = usePooledEntity(store, { id })
                renders[`card${id}`]++
                return h("span", null, item.$title)
            }
        function Form() {
            const [item, update] = usePooledEntity(store, { id: 7 })
            ;[edited, edit] = [item, update]
            return h("i", null, item.title)
        }
        const page = render([Card(7), Card(8), Form])
        await flush()
        const before = { ...renders }

        edit((item) => (item.title = "Laptop Pro"))
        await flush()

        expect(page.text()).toBe("Laptop ProMouseLaptop Pro")
        expect(renders.card7).toBeGreaterThan(before.card7)
        expect(renders.card8).toBe(before.card8)
        expect(edited instanceof Product).toBe(true)
        expect(store.fromPool({ id: 7 })).toBe(edited)
    })

    test("an entity not pooled yet is added after the render, never during it", async () => {
        const store = pool()
        const sizes = []
        function Card() {
            sizes.push(store.cache.getAll("Product").length)
            const [item] = usePooledEntity(store, { id: 9, title: "Desk" })
            return h("span", null, item.$title)
        }
        const page = render([Card])
        await flush()

        expect(sizes[0]).toBe(2) // the first render read the pool and wrote nothing
        expect(store.cache.getAll("Product")).toHaveLength(3)
        expect(page.text()).toBe("Desk")
    })

    test("a new entity, not pooled, keeps its edits and re-renders, though it is made inline on every render", async () => {
        const store = pool()
        let edit
        function Draft() {
            const [item, update] = usePooledEntity(store, { id: 0, title: "" })
            edit = update
            return h("span", null, item.$title)
        }
        const page = render([Draft])
        await flush()

        edit((item) => (item.title = "Chair"))
        edit((item) => (item.title += "s"))
        await flush()

        expect(page.text()).toBe("Chairs")
        expect(store.cache.getAll("Product")).toHaveLength(2)
    })

    test("a store made inline on every render keeps a new entity's edits, and an id that is NaN renders without a loop", async () => {
        const cache = new PoolCache({ interval: 0 })
        const renders = { draft: 0, odd: 0 }
        let edit
        function Draft() {
            renders.draft++
            const [item, update] = usePooledEntity(createStore({ toEntity: product }, "Product", cache), { id: 0, title: "" })
            edit = update
            return h("span", null, item.$title)
        }
        function Odd() {
            renders.odd++
            usePooledEntity(createStore({ toEntity: product }, "Product", cache), { id: NaN })
            return null
        }
        const page = render([Draft, Odd], { strict: false })
        await flush()
        expect(renders.draft).toBe(1)

        edit((item) => (item.title = "Lamp"))
        await flush()

        expect(page.text()).toBe("Lamp")
        expect(renders.odd).toBeLessThan(5)
    })

    test("unmounting ends every subscription to the pool", async () => {
        const store = pool()
        function Card() {
            const [item] = usePooledEntity(store, { id: 7 })
            return h("span", null, item.$title)
        }
        const page = render([Card])
        await flush()
        const box = store.fromCache(7)
        const listening = () => {
            let count = 0
            const stop = storeOf(box).subscribe(() => count++)
            box.value = box.value
            stop()
            return count
        }
        expect(listening()).toBe(1)

        page.root.unmount()
        const renders = vi.fn()
        storeOf(box).subscribe(renders)
        box.value = box.value
        expect(renders).toHaveBeenCalledTimes(1) // only the listener just added: the card's is gone
    })
})

describe("a list row's delete mark", () => {
    test("re-renders the row, though no box saw it", async () => {
        const row = { id: 3, _deleted: false }
        let remove
        function Row() {
            const { item, handleRemove } = useListItemInput({ item: row })
            remove = handleRemove
            return h("span", null, item._deleted ? "deleted" : "kept")
        }
        const page = render([Row])
        expect(page.text()).toBe("kept")

        remove(row)
        await flush()

        expect(page.text()).toBe("deleted")
    })
})

describe("createRegira", () => {
    test("useRegira outside a RegiraProvider names what is missing", () => {
        function Lost() {
            useRegira()
            return null
        }
        let thrown
        const root = createRoot(document.createElement("div"), { onUncaughtError: (error) => (thrown = error) })
        flushSync(() => root.render(h(Lost)))
        root.unmount()
        expect(thrown?.message).toMatch(/No RegiraProvider above this component/)
    })

    test("RegiraProvider renders the regira's router when it is given no children", async () => {
        const router = createMemoryRouter([{ path: "/", element: h("b", null, "home") }])
        const regira = createRegira({ router })
        const host = document.createElement("div")
        const root = createRoot(host)
        flushSync(() => root.render(h(RegiraProvider, { regira })))
        cleanup.push(() => root.unmount())
        await flush()
        expect(host.textContent).toBe("home")
    })

    test("start loads the messages, and a language switch re-renders what reads them", async () => {
        function Title() {
            const { translate, loaded } = useLang()
            return h("h1", null, loaded ? translate("hello") : "…")
        }
        const page = render([Title], { regira: { lang: { defaultLang: "en", messages: async () => ({ hello: { en: "Hello", nl: "Hallo" } }) } } })
        expect(page.text()).toBe("…")

        await page.regira.start()
        await flush()
        expect(page.text()).toBe("Hello")

        page.regira.lang.setLangCode("nl")
        await flush()
        expect(page.text()).toBe("Hallo")
    })

    test("a component re-renders when the audience is switched, which no box holds", async () => {
        const axios = { post: vi.fn() }
        function Audience() {
            return h("span", null, useAuth().clientApp)
        }
        const page = render([Audience], { regira: { auth: { axios, tokenManager: { token: undefined }, clientApp: "MyApp" } } })
        expect(page.text()).toBe("MyApp")

        page.regira.authState.setClientApp("Other")
        await flush()

        expect(page.text()).toBe("Other")
    })
})

describe("start: auth", () => {
    /** an axios whose `auth` calls answer with `token`, and which keeps the interceptors installed on it */
    function api(token) {
        const axios = {
            post: async () => ({ status: 200, data: { token, isAuthenticated: !!token } }),
            interceptors: {
                request: {
                    use: (handler) => ((axios.onRequest = handler), 1),
                    eject: (id) => id === 1 && delete axios.onRequest,
                },
                response: {
                    use: (ok, failed) => ((axios.onFailure = failed), 2),
                    eject: (id) => id === 2 && delete axios.onFailure,
                },
            },
        }
        return axios
    }
    const auth = (token, extra = {}) => ({ axios: api(token), tokenManager: { token }, ...extra })

    test("checks the stored token, then marks a gated page as needing a sign-in", async () => {
        const page = render([], { path: "/things", regira: { auth: auth(undefined) } })
        expect(page.regira.ready.value).toBe(false)

        await page.regira.start()

        expect(page.regira.ready.value).toBe(true)
        expect(page.regira.authState.authRequired.value).toBe(true)
    })

    test("useAuth().ready is false until the stored token was checked, and a component re-renders when it flips", async () => {
        function Ready() {
            return h("span", null, String(useAuth().ready))
        }
        const page = render([Ready], { path: "/public", regira: { auth: auth(undefined) } })
        expect(page.text()).toBe("false")

        await page.regira.start()
        await flush()

        expect(page.text()).toBe("true")
    })

    test("leaves a page marked allowAnonymous alone", async () => {
        const page = render([], { path: "/public", regira: { auth: auth(undefined) } })
        await page.regira.start()
        expect(page.regira.authState.authRequired.value).toBe(false)
    })

    test("sends a signed-in user away from a page they may not see, to the forbidden route", async () => {
        const page = render([], { path: "/things", regira: { auth: auth(jwt()) } })
        await page.regira.start()
        expect(page.regira.authState.isAuthenticated()).toBe(true)

        await page.router.navigate("/admin")
        await flush()

        expect(page.router.state.location.pathname).toBe("/forbidden")
        expect(new URLSearchParams(page.router.state.location.search).get("url")).toBe("/admin")
    })

    test("installs the bearer header and the 401 interceptor", async () => {
        const options = auth(jwt())
        const page = render([], { regira: { auth: options } })
        vi.spyOn(console, "error").mockImplementation(() => {})
        await page.regira.start()

        expect(options.axios.onRequest({ headers: {} }).headers.Authorization).toBe(`Bearer ${options.tokenManager.token}`)
        await expect(options.axios.onFailure({ config: { url: "things", headers: {} }, response: { status: 401 } })).rejects.toBeTruthy()
        expect(page.regira.authState.authRequired.value).toBe(true)
    })

    test("scopes the bearer header and the 401 interceptor to the API and its tokenOrigins", async () => {
        const options = auth(jwt(), { tokenOrigins: ["https://files.example.com"] })
        options.axios.defaults = { baseURL: "https://api.example.com" }
        const page = render([], { regira: { auth: options } })
        await page.regira.start()

        const sent = (url) => options.axios.onRequest({ url, headers: {} }).headers.Authorization
        expect(sent("things")).toBe(`Bearer ${options.tokenManager.token}`)
        expect(sent("https://files.example.com/1")).toBe(`Bearer ${options.tokenManager.token}`)
        expect(sent("https://cdn.example.com/1")).toBeUndefined()

        vi.spyOn(console, "error").mockImplementation(() => {})
        const refuse = (url) => options.axios.onFailure({ config: { url, headers: {} }, response: { status: 401 } })
        await expect(refuse("https://cdn.example.com/1")).rejects.toBeTruthy()
        expect(page.regira.authState.authRequired.value).toBe(false)
        await expect(refuse("https://files.example.com/1")).rejects.toBeTruthy()
        expect(page.regira.authState.authRequired.value).toBe(true)
    })

    test("rejects when the route guard has no forbidden route to send a refused page to, and installs nothing", async () => {
        const options = auth(jwt())
        const routes = [{ path: "things", Component: Blank, handle: { name: "ThingOverview" } }]
        const page = render([], { routes, regira: { auth: options } })

        await expect(page.regira.start()).rejects.toThrow(/route named "forbidden"/)
        expect(options.axios.onRequest).toBeUndefined()
    })

    test("rejects when the forbidden route's name only comes from its lazy", async () => {
        const options = auth(jwt())
        const routes = [
            { path: "things", Component: Blank, handle: { name: "ThingOverview" } },
            { path: "forbidden", lazy: async () => ({ Component: Blank, handle: { name: "forbidden", allowAnonymous: true } }) },
        ]
        const page = render([], { routes, regira: { auth: options } })

        await expect(page.regira.start()).rejects.toThrow(/route named "forbidden"/)
        expect(options.axios.onRequest).toBeUndefined()
    })

    test("guards with a forbidden route that keeps its handle and lazy-loads its component, before it has loaded", async () => {
        const routes = [
            { path: "things", Component: Blank, handle: { name: "ThingOverview" } },
            { path: "admin", Component: Blank, handle: { name: "Admin", permissions: ["admin"] } },
            { path: "forbidden", handle: { name: "forbidden", allowAnonymous: true }, lazy: async () => ({ Component: Blank }) },
        ]
        const page = render([], { routes, regira: { auth: auth(jwt()) } })
        await page.regira.start()

        await page.router.navigate("/admin")
        await flush()

        expect(page.router.state.location.pathname).toBe("/forbidden")
    })

    test("needs no forbidden route with the route guard off", async () => {
        const routes = [{ path: "things", Component: Blank, handle: { name: "ThingOverview" } }]
        const page = render([], { routes, regira: { auth: auth(jwt(), { enableRouteGuard: false }) } })
        await expect(page.regira.start()).resolves.toBeUndefined()
    })

    test("a guard that cannot build the forbidden URL logs it, and the router keeps notifying", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {})
        const routes = [
            { path: "things", Component: Blank, handle: { name: "ThingOverview" } },
            { path: "admin", Component: Blank, handle: { name: "Admin", permissions: ["admin"] } },
            // a param the guard has no value for: generatePath throws
            { path: "denied/:reason", Component: Blank, handle: { name: "forbidden", allowAnonymous: true } },
        ]
        const page = render([], { routes, regira: { auth: auth(jwt()) } })
        await page.regira.start()
        const seen = []
        page.router.subscribe((state) => seen.push(state.location.pathname))

        await page.router.navigate("/admin")
        await flush()
        await page.router.navigate("/things")
        await flush()

        expect(error).toHaveBeenCalled()
        expect(seen).toContain("/admin")
        expect(seen).toContain("/things")
    })

    test("dispose takes the interceptors off the axios instance", async () => {
        const options = auth(jwt())
        const page = render([], { regira: { auth: options } })
        await page.regira.start()
        expect(options.axios.onRequest).toBeTypeOf("function")
        expect(options.axios.onFailure).toBeTypeOf("function")

        page.regira.dispose()

        expect(options.axios.onRequest).toBeUndefined()
        expect(options.axios.onFailure).toBeUndefined()
    })

    test("disposed while the stored token is checked, start installs nothing more", async () => {
        const options = auth(jwt())
        let answer
        options.axios.post = () => new Promise((resolve) => (answer = resolve))
        const page = render([], { path: "/admin", regira: { auth: options } })
        const started = page.regira.start()
        await flush()

        page.regira.dispose()
        answer({ status: 200, data: { token: options.tokenManager.token, isAuthenticated: true } })
        await started

        expect(page.regira.ready.value).toBe(false)
        expect(options.axios.onFailure).toBeUndefined()
        expect(page.router.state.location.pathname).toBe("/admin")
    })

    test("a start after dispose installs no auth", async () => {
        const options = auth(jwt())
        const page = render([], { regira: { auth: options } })
        page.regira.dispose()

        await page.regira.start()

        expect(options.axios.onRequest).toBeUndefined()
        expect(options.axios.onFailure).toBeUndefined()
        expect(page.regira.ready.value).toBe(false)
    })

    test("auth installed disabled gates nothing, and onAuthenticated runs once", async () => {
        const handler = vi.fn()
        const page = render([], { regira: { auth: auth(undefined, { enabled: false }) } })
        page.regira.onAuthenticated(handler)
        await page.regira.start()

        expect(handler).toHaveBeenCalledTimes(1)
        expect(page.regira.authState.isRequired()).toBe(false)
        expect(page.regira.authState.authRequired.value).toBe(false)
    })

    test("useOnAuthenticated runs on sign-in while mounted, and not after unmount", async () => {
        const options = auth(undefined)
        options.axios.post = async () => ({ status: 200, data: { token: jwt(), isAuthenticated: true } })
        const handler = vi.fn()
        function Watcher() {
            useOnAuthenticated(handler)
            return null
        }
        const page = render([Watcher], { regira: { auth: options }, strict: false })
        expect(handler).not.toHaveBeenCalled()

        await page.regira.authState.login({ username: "u", password: "p" })
        expect(handler).toHaveBeenCalledTimes(1)

        page.root.unmount()
        page.regira.authState.logout()
        await page.regira.authState.login({ username: "u", password: "p" })
        expect(handler).toHaveBeenCalledTimes(1)
    })

    test("useOnAuthenticated runs once on a StrictMode mount when a token is already there", async () => {
        const options = auth(jwt())
        const handler = vi.fn()
        function Watcher() {
            useOnAuthenticated(handler)
            return null
        }
        const regira = createRegira({ auth: options })
        await regira.start()
        cleanup.push(() => regira.dispose())
        const root = createRoot(document.createElement("div"))
        flushSync(() => root.render(h(StrictMode, null, h(RegiraProvider, { regira }, h(Watcher)))))
        cleanup.push(() => root.unmount())

        expect(handler).toHaveBeenCalledTimes(1)
    })

    test("useOnAuthenticated in a hidden Activity runs on showing again for a token that came while hidden, and only then", async () => {
        const handler = vi.fn()
        function Watcher() {
            useOnAuthenticated(handler)
            return null
        }
        const regira = createRegira({ auth: auth(jwt()) })
        await regira.start()
        cleanup.push(() => regira.dispose())
        const root = createRoot(document.createElement("div"))
        const show = (mode) => flushSync(() => root.render(h(RegiraProvider, { regira }, h(Activity, { mode }, h(Watcher)))))
        cleanup.push(() => root.unmount())

        show("visible")
        expect(handler).toHaveBeenCalledTimes(1)

        show("hidden")
        show("visible")
        expect(handler).toHaveBeenCalledTimes(1)

        show("hidden")
        regira.authState.authData.value = { ...regira.authState.authData.value, token: jwt({ sub: "2" }) }
        expect(handler).toHaveBeenCalledTimes(1)
        show("visible")
        expect(handler).toHaveBeenCalledTimes(2)
    })
})

describe("useEvent", () => {
    test("a child's layout effect calling up gets this render's handler, not the previous one", () => {
        const seen = []
        function Child({ onReady }) {
            useLayoutEffect(() => void onReady(), [onReady])
            return null
        }
        function Parent({ label }) {
            const onReady = useEvent(() => seen.push(label))
            return h(Child, { key: label, onReady })
        }
        const root = createRoot(document.createElement("div"))
        cleanup.push(() => root.unmount())
        flushSync(() => root.render(h(Parent, { label: "first" })))
        flushSync(() => root.render(h(Parent, { label: "second" })))

        expect(seen).toEqual(["first", "second"])
    })
})

describe("routing", () => {
    const config = { key: "Product", routePrefix: "products" }
    const components = { Overview: () => h("p", null, "overview"), Form: () => h("p", null, "form"), Fiche: () => h("p", null, "fiche") }

    test("entityRoutes names the routes as the Vue createRoutes does", () => {
        const routes = entityRoutes(config, components)
        expect(Object.fromEntries(routeNames(routes))).toEqual({
            ProductOverview: "/products",
            ProductDetails: "/products/:id",
            ProductFiche: "/products/:id/details",
            ProductForm: "/products/:id/edit",
        })
    })

    test("entityRoutes without a Form gives the overview route alone, for an entity edited in a modal", () => {
        const routes = entityRoutes(config, { Overview: components.Overview }, { permissions: ["products"] })
        expect(Object.fromEntries(routeNames(routes))).toEqual({ ProductOverview: "/products" })
        expect(routes).toHaveLength(1)
        expect(routes[0].handle).toEqual({ permissions: ["products"], name: "ProductOverview" })
    })

    test("pathByName fills the params, the query and the hash", () => {
        const routes = entityRoutes(config, components)
        expect(pathByName(routes, { name: "ProductForm", params: { id: 7 }, search: { tab: "lines", empty: undefined }, hash: "top" })).toBe(
            "/products/7/edit?tab=lines#top"
        )
        expect(pathByName(routes, { name: "ProductOverview", search: { categoryId: [5, 22, null], q: "x" } })).toBe(
            "/products?categoryId=5&categoryId=22&q=x"
        )
        expect(() => pathByName(routes, { name: "Nowhere" })).toThrow(/No route is named "Nowhere"/)
    })

    test("an entity's id alone goes to its form", async () => {
        const router = createMemoryRouter(entityRoutes(config, components), { initialEntries: ["/products/7"] })
        const host = document.createElement("div")
        const root = createRoot(host)
        flushSync(() => root.render(h(RegiraProvider, { regira: createRegira({ router }) })))
        cleanup.push(() => root.unmount())
        await flush()

        expect(router.state.location.pathname).toBe("/products/7/edit")
        expect(host.textContent).toBe("form")
    })

    test("useNavigateByName goes to a named route", async () => {
        let navigate
        function Nav() {
            navigate = useNavigateByName()
            return null
        }
        const page = render([Nav])
        await flush()

        navigate({ name: "ThingForm", params: { id: 7 } })
        await flush()

        expect(page.router.state.location.pathname).toBe("/things/7")
    })

    test("routeAllows checks every matched route's policy and permissions, and a child's allowAnonymous wins", () => {
        const routes = [
            {
                path: "admin",
                handle: { permissions: ["admin"] },
                children: [{ path: "open", handle: { allowAnonymous: true } }, { path: "reports" }],
            },
        ]
        const auth = (permissions) => ({ hasPermission: (p) => permissions.includes(p) })
        expect(routeAllows(matchRoutes(routes, "/admin/reports"), auth([]))).toBe(false)
        expect(routeAllows(matchRoutes(routes, "/admin/reports"), auth(["admin"]))).toBe(true)
        expect(routeAllows(matchRoutes(routes, "/admin/open"), auth([]))).toBe(true)
    })
})

describe("useModalForm", () => {
    function modalOn(input, options) {
        const probe = { state: undefined }
        function Modal() {
            probe.state = useModalForm(input)
            return h("span", null, probe.state.item?.$title ?? "")
        }
        const page = render([Modal], options)
        return { ...page, probe }
    }

    test("under StrictMode it calls back while mounted, and an answer after unmount calls nothing", async () => {
        const service = heldService()
        const onOpen = vi.fn()
        const page = modalOn({ service, value: product({ id: 7 }), onOpen })

        void page.probe.state.open()
        service.calls.details[0].resolve(product({ id: 7, title: "seven" }))
        await flush()
        expect(onOpen).toHaveBeenCalledTimes(1)

        void page.probe.state.open()
        page.root.unmount()
        service.calls.details[1].resolve(product({ id: 7, title: "late" }))
        await flush()
        expect(onOpen).toHaveBeenCalledTimes(1)
    })

    test("`update` edits the opened item in place and re-renders; before the first open it does nothing", async () => {
        const service = heldService()
        const page = modalOn({ service }, { strict: false })
        const change = vi.fn()

        page.probe.state.update(change)
        expect(change).not.toHaveBeenCalled()

        await page.probe.state.open()
        const opened = page.probe.state.item
        page.probe.state.update((item) => (item.title = "edited"))

        expect(page.text()).toBe("edited")
        expect(page.probe.state.item).toBe(opened)
    })

    test("`setItem` replaces the item, and `open` keeps one identity across renders", async () => {
        const page = modalOn({ service: heldService() }, { strict: false })
        const open = page.probe.state.open
        await open()

        page.probe.state.setItem(product({ id: 3, title: "three" }))

        expect(page.text()).toBe("three")
        expect(page.probe.state.open).toBe(open)
    })
})
