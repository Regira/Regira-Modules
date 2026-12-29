import { afterEach } from "vitest"
import { createElement as h, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { createMemoryRouter, matchRoutes, Outlet } from "react-router"
import { RouterProvider } from "react-router/dom"
import { addBearerHeader, autoLogoutOnFailedRequest } from "../../src/core/auth/auth-axios"
import { getEntityDescribers } from "../../src/core/entities/describers/functions"
import { createBoxStore, storeOf } from "../../src/react/box"
import { createRegira } from "../../src/react/regira"
import { RegiraProvider, useAuth, useLang } from "../../src/react/provider"
import { useFeedback } from "../../src/react/feedback"
import { useOverviewCore, useSearchView, useListView, useRouteOverview, toQuery } from "../../src/react/overview"
import { useDetails } from "../../src/react/details"
import { useForm } from "../../src/react/form"
import { useFilter } from "../../src/react/filter"
import { usePaging } from "../../src/react/paging"
import { useScreen } from "../../src/react/screen"
import { useModalForm, useOwnedModal } from "../../src/react/modal"
import { useAutocomplete } from "../../src/react/autocomplete"
import { useOwnedCollection, useListInput, useListItemInput } from "../../src/react/collections"
import { PoolCache, createStore, usePooledEntity } from "../../src/react/pooling"
import { preload, whenPreloaded } from "../../src/react/preloading"
import { routeAllows } from "../../src/react/route"
import { useLoginForm, useChangePasswordForm, useForgotPasswordForm, useResetPasswordForm } from "../../src/react/auth-forms"

// The React driver: each controller is reached through its hook, in a component mounted under a RegiraProvider and a
// memory data router, as an app mounts it. A view reads the component's latest render; what a hook hands back is a
// snapshot, so a read first flushes what React still has to render.

// no act(): a scenario steers promises by hand, as on the other drivers, and a read flushes what is pending instead
globalThis.IS_REACT_ACT_ENVIRONMENT = false

/** a few turns of the event loop: a render React scheduled outside an event, and its effects, land in between */
export async function flush() {
    for (let turn = 0; turn < 4; turn++) await new Promise((resolve) => setTimeout(resolve))
    flushSync(() => {})
}

const mounted = new Set()
afterEach(() => {
    for (const unmount of mounted) unmount()
    mounted.clear()
})

/** a value outside React that a component reads, as a parent's state, so a change renders on React's sync lane */
function holder(initial) {
    let value = initial
    const listeners = new Set()
    return {
        get: () => value,
        set(next) {
            value = next
            listeners.forEach((listener) => listener())
        },
        subscribe: (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    }
}
const useHeld = (held) => useSyncExternalStore(held.subscribe, held.get, held.get)

/** a view over `latest()`, the hook's last render or a plain controller: reading flushes React's pending renders first */
export function reactView(latest) {
    function walk(path) {
        flushSync(() => {})
        const keys = path.split(".")
        let parent = latest()
        for (const key of keys.slice(0, -1)) parent = unwrap(parent[key])
        return { parent, key: keys[keys.length - 1] }
    }
    const unwrap = (value) => (storeOf(value) ? value.value : value)
    return {
        get raw() {
            return latest()
        },
        read(path) {
            const { parent, key } = walk(path)
            return unwrap(parent[key])
        },
        write(path, value) {
            const { parent, key } = walk(path)
            const setter = parent[`set${key[0].toUpperCase()}${key.slice(1)}`]
            if (typeof setter === "function") setter(value)
            else if (storeOf(parent[key])) parent[key].value = value
            else parent[key] = value
        },
        call(path, ...args) {
            const { parent, key } = walk(path)
            return parent[key](...args)
        },
    }
}

/** one component that calls `use()` and keeps what it returns; it renders `show(state)` */
function probe(use, show = () => "") {
    const p = { state: undefined, renders: 0 }
    p.Component = function Probe() {
        p.state = use()
        p.renders++
        return h("span", null, String(show(p.state) ?? ""))
    }
    return p
}

const routesOf = (paths, components) => [
    { path: "/", element: h("div", null, ...components.map((Component, key) => h(Component, { key })), h(Outlet)), children: paths },
]
// a page renders nothing of its own: what a scenario mounts sits above the routes, and stays as the route moves
const Blank = () => null
const thingRoutes = [
    { path: "things", Component: Blank, handle: { name: "ThingOverview" } },
    { path: "things/:id", Component: Blank, handle: { name: "ThingForm" } },
    { path: "public", Component: Blank, handle: { name: "Public", allowAnonymous: true } },
]

/** `components` under a RegiraProvider and a memory data router on `path`; returns what a scenario needs of the page */
function mount(components, { path = "/things", paths = thingRoutes, regira: options = {} } = {}) {
    const router = createMemoryRouter(routesOf(paths, components), { initialEntries: [path] })
    const regira = createRegira({ ...options, router })
    const host = document.createElement("div")
    const root = createRoot(host)
    flushSync(() => root.render(h(RegiraProvider, { regira }, h(RouterProvider, { router }))))
    let done = false
    const unmount = () => {
        if (done) return
        done = true
        root.unmount()
        regira.dispose()
    }
    mounted.add(unmount)
    return {
        host,
        router,
        regira,
        text: () => (flushSync(() => {}), host.textContent),
        go: (to) => router.navigate(to, { flushSync: true }),
        settle: flush,
        unmount,
    }
}

/** a hook mounted on its own, for a controller that needs no route */
function mountHook(use, options) {
    const p = probe(use)
    const page = mount([p.Component], options)
    return { ...page, view: reactView(() => p.state), renders: () => p.renders }
}

/** `[name, arg]` for each callback a hook calls: `onSave` → `save`, `onChange` → `update:modelValue` */
function callbacks(names, record) {
    return Object.fromEntries(
        names.map((name) => [
            name === "update:modelValue" ? "onChange" : `on${name[0].toUpperCase()}${name.slice(1)}`,
            (...args) => record(name, ...args),
        ])
    )
}
const formEvents = ["update:modelValue", "save", "remove", "restore", "cancel", "changeState"]
const modalEvents = ["open", "close", "update:modelValue", "save", "remove", "cancel"]

/**
 * An owner holding `rows`, with an editor bound to them: `use(input)` gets the owner's collection as `value`, and its
 * `onChange` hands the owner a new one, which the editor's prop shows only on the next render — React's, after the
 * current tick — as a parent's state does.
 */
async function withOwner(use, rows) {
    const collection = holder(rows)
    const updates = []
    const events = []
    const editor = probe(
        () =>
            use({
                value: useHeld(collection),
                onChange: (next) => (updates.push(next), collection.set(next)),
                onSort: (e) => events.push(["sort", e]),
            }),
        (state) => (state.items ?? []).map((x) => x.$title ?? x.id).join(",")
    )
    const page = mount([editor.Component])
    await flush()
    return {
        ...page,
        view: reactView(() => editor.state),
        updates,
        events,
        collection: () => collection.get(),
        replace: async (next) => (collection.set(next), await flush()),
    }
}

export const react = {
    name: "react",
    view: (raw) => reactView(() => raw),
    feedback: (input = {}) => mountHook(() => useFeedback(input)).view,
    overviewCore: (input) => mountHook(() => useOverviewCore(input)).view,
    searchView: (input) => mountHook(() => useSearchView(input)).view,
    listView: (input) => mountHook(() => useListView(input)).view,
    poolCache: (options = {}) => new PoolCache({ interval: 0, ...options }),
    pool: ({ service, type, cache = react.poolCache(), persistent }) => react.view(createStore(service, type, cache, persistent)),
    /** the app's one preloader, over a cache of its own: `preload(types, { cache })` and `whenPreloaded` as `ready` */
    preloader() {
        const cache = react.poolCache()
        return { view: react.view({ preload: (types) => preload(types, { cache }), ready: whenPreloaded }), cache }
    },
    describers: (ns) => react.view(getEntityDescribers(ns)),
    lang: () => mountHook(useLang).view,
    details: ({ service, id = "7" }) => react.mount.details({ service, path: `/things/${id}` }),
    form: (input) => react.mount.form(input),
    filter: (input) => react.mount.filter(input),
    paging: (input) => react.mount.paging(input),
    screen: async () => mountHook(useScreen),
    modalForm: (input) => react.mount.modalForm(input),
    autocomplete: (input) => react.mount.autocomplete(input),
    ownedModal: (input) => react.mount.ownedModal(input),
    routeOverview: (input) => react.mount.routeOverviewOn(input),
    ownedCollection: (input) => react.mount.ownedCollection(input),
    listInput: (input) => react.mount.listInput(input),
    listItemInput: (input) => react.mount.listItemInput(input),
    auth: (input) => react.mount.auth(input),
    routeAllows: (metas, store) => react.mount.routeAllows(metas, store),
    loginForm: (input) => react.mount.loginForm(input),
    changePasswordForm: (input) => react.mount.changePasswordForm(input),
    forgotPasswordForm: (input) => react.mount.forgotPasswordForm(input),
    resetPasswordForm: (input) => react.mount.resetPasswordForm(input),
    settle: async (...promises) => (await Promise.all(promises), await flush()),
}

/** the app's auth setup over `axios`, as the scenarios give it */
const authOptions = ({ disabled = false, path, ...auth }) => ({
    enabled: !disabled,
    tokenManager: { token: undefined },
    enableRouteGuard: false,
    ...auth,
})

react.mount = {
    /**
     * the auth state over `axios`, in a mounted app. `go` moves the route, and `onAuthenticated` registers a handler
     * for the app's life, as `regira.onAuthenticated` does.
     */
    async auth({ path = "/things", ...input }) {
        const page = mountHook(useAuth, { path, regira: { auth: authOptions(input) } })
        const { regira } = page
        return {
            ...page,
            auth: regira.auth,
            go: async (to) => (await page.go(to), await flush()),
            onAuthenticated: (handler, options) => void regira.onAuthenticated(handler, options),
            /** the interceptors `start` installs over the app's `axios` */
            intercept() {
                addBearerHeader(input.axios, regira.auth.tokenManager, input)
                autoLogoutOnFailedRequest(input.axios, regira.authSession, input)
            },
        }
    },

    /** the verdict on a route with one record per meta, root first, as React Router matches it */
    routeAllows(metas, store) {
        const route = metas.reduceRight((child, handle) => ({ path: "level", handle, children: child ? [child] : undefined }), undefined)
        const matches = matchRoutes([route], metas.map(() => "/level").join("")) ?? []
        return routeAllows(matches, store)
    },

    /** each form over `axios`; `events` collects its callbacks as [name, arg] */
    async loginForm({ username, ...auth }) {
        const events = []
        const record = (name, arg) => events.push([name, arg])
        const page = mountHook(() => useLoginForm({ username, ...callbacks(["forgotPassword", "signingIn", "success", "fail"], record) }), {
            regira: { auth: authOptions(auth) },
        })
        return { ...page, events }
    },
    async changePasswordForm({ onEvent, ...auth }) {
        const events = []
        const record = (name, arg) => (events.push([name, arg]), onEvent?.(name, arg))
        const page = mountHook(() => useChangePasswordForm(callbacks(["success", "fail"], record)), { regira: { auth: authOptions(auth) } })
        return { ...page, events }
    },
    async forgotPasswordForm({ username, options, onEvent, ...auth }) {
        const events = []
        const record = (name, arg) => (events.push([name, arg]), onEvent?.(name, arg))
        const props = holder(username)
        const page = mountHook(
            () => useForgotPasswordForm({ username: useHeld(props), options, ...callbacks(["success", "fail", "login"], record) }),
            {
                regira: { auth: authOptions(auth) },
            }
        )
        return { ...page, events, setUsername: async (value) => (props.set(value), await flush()) }
    },
    async resetPasswordForm({ token, ...auth }) {
        const events = []
        const record = (name, arg) => events.push([name, arg])
        const props = holder(token)
        const page = mountHook(() => useResetPasswordForm({ token: useHeld(props), ...callbacks(["success", "fail", "login"], record) }), {
            regira: { auth: authOptions(auth) },
        })
        return { ...page, events, setToken: (value) => void props.set(value) }
    },

    /** a details page; `feedback` stands in for an app-wide one */
    async details({ service, feedback, path = "/things/7" }) {
        const p = probe(
            () => useDetails(service, feedback),
            (details) => details.item?.$title ?? ""
        )
        const page = mount([p.Component], { path })
        await flush()
        return {
            ...page,
            view: reactView(() => p.state),
            renders: () => p.renders,
            go: (id) => void page.go(`/things/${id}`),
            leave: () => void page.go("/things"),
        }
    },

    async routeOverview({ service, path = "/things" }) {
        const p = probe(
            () => {
                const overview = useSearchView({ service, searchObject: {} })
                useRouteOverview({ ...overview.controller, handler: () => overview.searchHandler() })
                return overview
            },
            (overview) => (overview.items ?? []).map((x) => x.$title).join(",")
        )
        const page = mount([p.Component], { path })
        await flush()
        return { ...page, view: reactView(() => p.state), renders: () => p.renders }
    },

    /** one component per id, each showing its pooled entity's title; `edit(index, change)` edits one through its hook */
    async pooled({ pool, ids }) {
        const probes = ids.map((id) =>
            probe(
                () => usePooledEntity(pool, { id }),
                ([item]) => item.$title
            )
        )
        const page = mount(probes.map((p) => p.Component))
        await flush()
        return {
            ...page,
            items: () => probes.map((p) => p.state[0]),
            renders: () => probes.map((p) => p.renders),
            edit: (index, change) => probes[index].state[1](change),
        }
    },

    /**
     * a form over `props` (or over `item` alone), mounted; `edit(change)` edits the form's item through `update`, as
     * an input bound to it does. Its callbacks land in `events` as [name, arg], `navigated` holds each item it went to
     * after an insert, and `setProps` changes the props as the owner's re-render does.
     */
    async form({ service, item, props = { modelValue: item }, events = [], feedback, path = "/things/7" }) {
        const navigated = []
        const held = holder({ ...props })
        const record = (name, arg) => events.push([name, arg])
        const p = probe(
            () => {
                const { modelValue, readonly, isPopup } = useHeld(held)
                return useForm({
                    service,
                    value: modelValue,
                    readonly,
                    isPopup,
                    ...callbacks(formEvents, record),
                    feedback,
                    afterInsertRoute: (saved) => (navigated.push(saved), "/things"),
                })
            },
            (form) => form.item?.$title ?? ""
        )
        const page = mount([p.Component], { path })
        await flush()
        return {
            ...page,
            view: reactView(() => p.state),
            events,
            navigated,
            edit: (change) => p.state.update(change),
            setProps: async (changes) => (held.set({ ...held.get(), ...changes }), await flush()),
        }
    },

    /**
     * a modal form over `props`, mounted; its callbacks land in `events` as [name, ...args]. Without a `feedback` of its
     * own it reports to the app's, whose failures `appFailures` holds.
     */
    async modalForm({ service, props, feedback, events = [] }) {
        const held = holder({ ...props })
        const record = (name, ...args) => events.push([name, ...args])
        const p = probe(() => {
            const { model, itemDefaults, closeOnSave, closeOnCancel, closeOnDelete } = useHeld(held)
            return useModalForm({
                service,
                value: model,
                itemDefaults,
                closeOnSave,
                closeOnCancel,
                closeOnDelete,
                feedback,
                ...callbacks(modalEvents, record),
            })
        })
        const page = mount([p.Component])
        const appFailures = []
        const fail = page.regira.feedback.fail
        page.regira.feedback.fail = (...args) => (appFailures.push(args), fail(...args))
        await flush()
        return {
            ...page,
            view: reactView(() => p.state),
            events,
            appFailures,
            setModel: async (model) => (held.set({ ...held.get(), model }), await flush()),
        }
    },
    /** an owned modal over `props`, mounted; its callbacks land in `events` as [name, ...args] */
    async ownedModal({ Entity, props, events = [] }) {
        const held = holder({ ...props })
        const record = (name, ...args) => events.push([name, ...args])
        const p = probe(() => {
            const { modelValue, itemDefaults } = useHeld(held)
            return useOwnedModal(Entity, { value: modelValue, itemDefaults, ...callbacks(["update:modelValue", "save", "cancel"], record) })
        })
        const page = mount([p.Component])
        await flush()
        return { ...page, view: reactView(() => p.state), events }
    },

    /** useRouteOverview on `url`, mounted: its first search has run */
    async routeOverviewOn({ url, searchObject, pagingInfo = { page: 1, pageSize: 10 } }) {
        const searched = []
        const { box } = createBoxStore()
        const so = box(searchObject)
        const pi = box(pagingInfo)
        const p = probe(() => useRouteOverview({ searchObject: so, pagingInfo: pi, handler: async () => void searched.push(so.value) }))
        const page = mount([p.Component], {
            path: url,
            paths: [
                { path: "tickets", Component: Blank, handle: { name: "tickets" } },
                { path: "tickets/:id", Component: Blank, handle: { name: "ticket" } },
            ],
        })
        await flush()
        const location = () => page.router.state.location
        return {
            ...page,
            view: reactView(() => p.state),
            searched,
            searchObject: () => so.value,
            filter: (value) => void (so.value = value),
            pagingInfo: () => pi.value,
            query: () => toQuery(location().search),
            fullPath: () => location().pathname + location().search + location().hash,
            go: async (to) => (await page.go(to), await flush()),
        }
    },

    /** a filter over a search object its owner holds; its callbacks land in `events` under the Vue names */
    async filter({ searchObject, Constructor }) {
        const events = []
        const held = holder(searchObject)
        const record =
            (name) =>
            (...args) =>
                events.push([name, ...args])
        const p = probe(() =>
            useFilter({
                searchObject: useHeld(held),
                Constructor,
                onChange: record("update:modelValue"),
                onFilter: record("filter"),
                onToggleAdv: record("toggle-adv"),
            })
        )
        const page = mount([p.Component])
        await flush()
        return { ...page, view: reactView(() => p.state), events, setSearchObject: async (value) => (held.set(value), await flush()) }
    },

    /** paging over the owner's `pagingInfo` and `count`; `onChange` lands in `events` under the Vue name */
    async paging({ pagingInfo, count, maxPages }) {
        const events = []
        const held = holder({ pagingInfo, count })
        const p = probe(() => {
            const props = useHeld(held)
            return usePaging({ ...props, maxPages, onChange: (value) => events.push(["update:modelValue", value]) })
        })
        const page = mount([p.Component])
        await flush()
        return {
            ...page,
            view: reactView(() => p.state),
            events,
            setProps: async (changes) => (held.set({ ...held.get(), ...changes }), await flush()),
        }
    },

    /**
     * an autocomplete over `props` (`modelValue` as `value`), mounted; its callbacks land in `events` under the Vue
     * names. `setProps` changes the props as the owner's state does. Nothing here waits on a timer, so a scenario can
     * fake them: a read flushes what React has pending.
     */
    async autocomplete({ props, events = [], dom }) {
        const held = holder({ ...props })
        const record = (name) => (arg) => events.push([name, arg])
        const p = probe(() => {
            const { modelValue, ...rest } = useHeld(held)
            return useAutocomplete(
                { ...rest, value: modelValue },
                {
                    onChange: record("update:modelValue"),
                    onIdChange: record("update:idValue"),
                    onSelect: record("select"),
                    onQInput: record("qInput"),
                }
            )
        })
        const page = mount([p.Component])
        const settled = async () => {
            for (let turn = 0; turn < 3; turn++) await Promise.resolve()
            flushSync(() => {})
        }
        await settled()
        // the elements the app binds with ref={ac.inputRef} / ref={ac.resultRef}
        if (dom) (p.state.inputRef(dom.input), p.state.resultRef(dom.result))
        return {
            ...page,
            view: reactView(() => p.state),
            events,
            setProps: async (changes) => (flushSync(() => held.set({ ...held.get(), ...changes })), await settled()),
        }
    },

    ownedCollection: ({ rows, createRow }) => withOwner((input) => useOwnedCollection({ ...input, createRow }), rows),
    listInput: ({ rows }) => withOwner(useListInput, rows),
    /** one row's editor over `item`; its callbacks land in `events` as [name, arg] */
    async listItemInput({ item }) {
        const events = []
        const page = mountHook(() => useListItemInput({ item, ...callbacks(["save", "remove"], (name, arg) => events.push([name, arg])) }))
        return { ...page, events }
    },
}
