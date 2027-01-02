import { describe } from "vitest"
import { isRef, ref } from "vue"
import { createFeedback } from "../../src/core/feedback/feedback"
import { createOverviewCore } from "../../src/core/entities/overview/overview-core"
import { createSearchView } from "../../src/core/entities/overview/search-view"
import { createListView } from "../../src/core/entities/overview/list-view"
import { PoolCache as CorePoolCache } from "../../src/core/entities/pooling/PoolCache"
import { createPoolHandler } from "../../src/core/entities/pooling/pool"
import { createPreloader, noServiceFor } from "../../src/core/entities/preloading/preloader"
import { get } from "../../src/core/ioc/ServiceProvider"
import { getEntityDescribers } from "../../src/core/entities/describers/functions"
import { createLangState } from "../../src/core/lang/lang"
import { createRouteOverview, isNewQuery } from "../../src/core/entities/overview/route-overview"
import { createDetails, isOtherItem } from "../../src/core/entities/details/details"
import { createForm } from "../../src/core/entities/form/form"
import { createFilter } from "../../src/core/entities/filter/filter"
import { createListInput, createListItemInput, createOwnedCollection } from "../../src/core/entities/form/collections"
import { createModalForm, createOwnedModal } from "../../src/core/entities/form/modal"
import { pageWindow, visibleMaxPages } from "../../src/core/paging/paging"
import { screenOf, windowSizeSource } from "../../src/core/screen/screen"
import { createAutocomplete } from "../../src/core/ui/autocomplete"
import { focusFooterAction, footerActions } from "../../src/core/ui/autocomplete-dom"
import { createAuth } from "../../src/core/auth/auth"
import { addBearerHeader, autoLogoutOnFailedRequest } from "../../src/core/auth/auth-axios"
import { createAuthState } from "../../src/core/auth/auth-state"
import { createOnAuthenticated } from "../../src/core/auth/on-authenticated"
import { routeAllows } from "../../src/core/auth/route-allows"
import { createChangePasswordForm, createForgotPasswordForm, createLoginForm, createResetPasswordForm } from "../../src/core/auth/forms"
import { useFeedback } from "../../src/vue/ui/feedback"
import { useOverviewCore } from "../../src/vue/entities/overview/overview-core"
import { useSearchView } from "../../src/vue/entities/overview/search-view"
import { useListView } from "../../src/vue/entities/overview/list-view"
import { PoolCache as VuePoolCache } from "../../src/vue/entities/pooling/PoolCache"
import { usePooling, defaultPoolCache as vueDefaultPoolCache } from "../../src/vue/entities/pooling/pool"
import { usePreloader } from "../../src/vue/entities/preloading/preloader"
import { useEntityDescribers } from "../../src/vue/entities/describers/functions"
import { useFilter } from "../../src/vue/entities/filter/filter"
import { collected, mountsFor } from "./mount"
import { useLang } from "../../src/vue/lang/useLang"
import { react } from "./react-driver"

// A driver runs a scenario against one layer. Each gives a controller's state and actions the same shape: `read`
// a state path ("items", "feedback.status"), `write` one, `call` an action, and `settle` the promises it returned.

const BOX = Symbol("box")
// An array, or an object that is not a row, is frozen: a controller assigns those and never edits them in place (the
// core's rule 3). A row — any object with an `$id` or an `id`, such as an entity or a bare `{ id: 0 }` add-row — stays
// open, as what a view edits through v-model.
const isRow = (value) => "$id" in value || "id" in value
const freeze = (value) => (value !== null && typeof value === "object" && (Array.isArray(value) || !isRow(value)) ? Object.freeze(value) : value)

/** the core driver's box: what is assigned to it is frozen (see `freeze`), so an in-place edit throws */
export function frozenBox(initial) {
    let current = freeze(initial)
    return {
        [BOX]: true,
        get value() {
            return current
        },
        set value(next) {
            current = freeze(next)
        },
    }
}

function viewOf(raw, { unwrap, isHolder }) {
    function walk(path) {
        const keys = path.split(".")
        let parent = raw
        for (const key of keys.slice(0, -1)) parent = unwrap(parent[key])
        return { parent, key: keys[keys.length - 1] }
    }
    return {
        raw,
        read(path) {
            const { parent, key } = walk(path)
            return unwrap(parent[key], true)
        },
        write(path, value) {
            const { parent, key } = walk(path)
            const setter = parent[`set${key[0].toUpperCase()}${key.slice(1)}`]
            if (isHolder(parent[key])) parent[key].value = value
            else if (typeof parent[key] === "function" && typeof setter === "function") setter(value)
            else parent[key] = value
        },
        call(path, ...args) {
            const { parent, key } = walk(path)
            return parent[key](...args)
        },
    }
}

const settle = (...promises) => Promise.all(promises)

/**
 * The core driver's owner of a collection: it holds `rows`, and its prop catches up with what an editor handed it only
 * when it re-renders (`settle`), as a parent bound with v-model does. The editor's other events land in `events`.
 */
function owned(rows, make) {
    let collection = rows
    let prop = rows
    const updates = []
    const events = []
    const editor = make({
        box: frozenBox,
        modelValue: () => prop,
        update: (value) => (updates.push(value), (collection = value)),
        emit: (...event) => events.push(event),
    })
    const rerender = () => {
        if (prop === collection) return
        prop = collection
        editor.onModelValueChange()
    }
    return {
        editor,
        updates,
        events,
        collection: () => collection,
        settle: async () => rerender(),
        replace: async (rows) => ((collection = rows), rerender()),
    }
}

// The core driver's router: a URL the scenario steers, whose query values come back as strings (a repeated key as
// an array of them), as a router's do. A navigation to another query keeps the hash, as the Vue layer's does.
function routeOf(url) {
    const parsed = new URL(url, "http://localhost")
    const query = {}
    for (const [key, value] of parsed.searchParams) query[key] = key in query ? [query[key], value].flat() : value
    return { name: parsed.pathname, hash: parsed.hash, fullPath: parsed.pathname + parsed.search + parsed.hash, query }
}
function withQuery(route, query) {
    const search = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
        for (const item of [value].flat()) if (item != null) search.append(key, String(item))
    }
    return routeOf(route.name + (search.size ? `?${search}` : "") + route.hash)
}

/** the app's auth setup over `axios`, for the core driver */
const authSetup = ({ disabled = false, ...input } = {}) => createAuth({ enabled: !disabled, tokenManager: { token: undefined }, ...input })

export const core = {
    name: "core",
    box: frozenBox,
    // a derived value is a function over the boxes (the core's rule 6): reading it calls it
    view: (raw) =>
        viewOf(raw, { unwrap: (v, last) => (v?.[BOX] ? v.value : last && typeof v === "function" ? v() : v), isHolder: (v) => !!v?.[BOX] }),
    feedback: (input = {}) => core.view(createFeedback({ ...input, box: frozenBox })),
    overviewCore: (input) => core.view(createOverviewCore({ ...input, box: frozenBox })),
    searchView: (input) => core.view(createSearchView({ ...input, box: frozenBox })),
    listView: (input) => core.view(createListView({ ...input, box: frozenBox })),
    poolCache: (options = {}) => new CorePoolCache({ interval: 0, ...options, box: frozenBox }),
    pool: ({ service, type, cache = core.poolCache(), persistent }) => core.view(createPoolHandler({ service, type, cache, persistent })),
    /**
     * a preloader whose pools are the container's services over `cache`, persistent, as a framework layer makes them;
     * `cache` is the pool its rows land in
     */
    preloader() {
        const cache = core.poolCache()
        const preloader = createPreloader({
            poolFor(type) {
                const service = get(type)
                if (!service) throw noServiceFor(type)
                return createPoolHandler({ service, type, cache, persistent: true })
            },
        })
        return { view: core.view(preloader), cache }
    },
    describers: (ns) => core.view(getEntityDescribers(ns)),
    lang: () => core.view(createLangState({ box: frozenBox })),
    /** a details page on `/things/:id`, mounted: its first load has started, as onMounted starts it */
    async details({ service, id = "7", feedback }) {
        let route = { name: "ThingForm", id }
        const details = createDetails({ box: frozenBox, service, routeId: () => route.id, feedback })
        details.load()
        // a navigation does not wait for the load it starts, as a router's watcher does not
        function navigate(next) {
            const previous = route
            route = next
            if (isOtherItem(route, previous)) details.load()
        }
        return {
            view: core.view(details),
            go: (id) => navigate({ ...route, id }),
            /** to the overview, another page, which has no id */
            leave: () => navigate({ name: "ThingOverview" }),
        }
    },
    /**
     * a form over `props` (`modelValue`, `readonly`, `isPopup`), mounted. Its events land in `events` as [name, arg];
     * `navigated` holds each item it went to after an insert, and `setProps` changes the props as the owner does.
     */
    async form({ service, props, events = [] }) {
        const navigated = []
        const form = createForm({
            box: frozenBox,
            service,
            modelValue: () => props.modelValue,
            readonly: () => !!props.readonly,
            isPopup: () => !!props.isPopup,
            emit: (...event) => events.push(event),
            navigateAfterInsert: (saved) => navigated.push(saved),
        })
        form.mount()
        return {
            view: core.view(form),
            events,
            navigated,
            async setProps(changes) {
                const previous = props.modelValue
                Object.assign(props, changes)
                if (props.modelValue !== previous) form.onModelValueChange(props.modelValue)
            },
        }
    },
    /** a filter over a search object its owner holds; its events land in `events` as [name, ...args] */
    async filter({ searchObject, Constructor }) {
        const events = []
        let held = searchObject
        const filter = createFilter({ searchObject: () => held, emit: (...event) => events.push(event), Constructor })
        return { view: core.view(filter), events, setSearchObject: async (value) => void (held = value) }
    },
    /**
     * a modal form over `props` (`model`, `itemDefaults`, `closeOnSave`, `closeOnCancel`, `closeOnDelete`), reporting to
     * `feedback`. Its events land in `events` as [name, ...args]; `setModel` hands it another model, as the owner does.
     */
    async modalForm({ service, props, feedback, events = [] }) {
        const modal = createModalForm({
            box: frozenBox,
            service,
            model: () => props.model,
            itemDefaults: () => props.itemDefaults,
            closeOnSave: () => props.closeOnSave,
            closeOnCancel: () => props.closeOnCancel,
            closeOnDelete: () => props.closeOnDelete,
            emit: (...event) => events.push(event),
            feedback,
        })
        return { view: core.view(modal), events, setModel: async (model) => void (props.model = model) }
    },
    /** an owned modal over `props` (`modelValue`, `itemDefaults`); its events land in `events` as [name, ...args] */
    async ownedModal({ Entity, props, events = [] }) {
        const modal = createOwnedModal({
            box: frozenBox,
            Entity,
            modelValue: () => props.modelValue,
            itemDefaults: () => props.itemDefaults,
            emit: (...event) => events.push(event),
        })
        return { view: core.view(modal), events }
    },
    /**
     * paging over the owner's `pagingInfo` and `count`: the core's page window within the budget for the shared
     * window size, as a framework layer derives it on each read. `setProps` changes what the owner holds.
     */
    async paging({ pagingInfo, count, maxPages = 9 }) {
        const props = { pagingInfo, count }
        // a reader of the screen subscribes to the shared size, as each framework layer's does
        windowSizeSource().subscribe(() => {})
        const budget = () => visibleMaxPages(maxPages, screenOf(windowSizeSource().get()))
        const numbers = () => pageWindow({ page: props.pagingInfo.page, pageSize: props.pagingInfo.pageSize, count: props.count, maxPages: budget() })
        const view = Object.fromEntries(
            ["page", "totalPages", "totalVisiblePages", "firstPage", "lastPage", "pages"].map((key) => [key, () => numbers()[key]])
        )
        return { view: core.view({ ...view, visibleMaxPages: budget }), setProps: async (changes) => void Object.assign(props, changes) }
    },
    /** the shared window size and its breakpoints */
    async screen() {
        const source = windowSizeSource()
        source.subscribe(() => {})
        return { view: core.view({ size: () => source.get(), screen: screenOf(() => source.get()) }) }
    },
    /**
     * an autocomplete over `props` (`modelValue`, `data`, `search`, `confirmSelection`, …), mounted. Its events land in
     * `events` as [name, arg]; `setProps` changes the props as the owner does. The driver plays the framework layer's
     * watchers: `q` is read again after each write to a box, and `modelValue` on each `setProps`. `dom` holds the
     * `input` and the result panel (`result`) the framework layer would have rendered, as its refs hand them over.
     */
    async autocomplete({ props, events = [], dom }) {
        let ac
        const box = (initial) => {
            const inner = frozenBox(initial)
            return {
                [BOX]: true,
                get value() {
                    return inner.value
                },
                set value(next) {
                    inner.value = next
                    ac?.syncQ()
                },
            }
        }
        ac = createAutocomplete({
            box,
            props: () => props,
            emit: (...event) => events.push(event),
            footerSize: () => footerActions(dom?.result).length,
            focusFooter: (index) => focusFooterAction(dom?.input, dom?.result, index),
        })
        ac.mount()
        ac.syncQ()
        return {
            view: core.view(ac),
            events,
            setProps: async (changes) => (Object.assign(props, changes), ac.syncModelValue()),
            unmount: () => ac.dispose(),
        }
    },
    /** an owned-collection editor over a collection its owner holds, mounted */
    async ownedCollection({ rows, createRow }) {
        const owner = owned(rows, (input) => createOwnedCollection({ ...input, createRow }))
        await owner.editor.mount()
        return { ...owner, view: core.view(owner.editor) }
    },
    /** one row's editor; its events land in `events` as [name, arg] */
    async listItemInput({ item }) {
        const events = []
        const editor = createListItemInput({ item: () => item, emit: (...event) => events.push(event) })
        return { view: core.view(editor), events }
    },
    async listInput({ rows }) {
        const owner = owned(rows, createListInput)
        return { ...owner, view: core.view(owner.editor) }
    },
    /**
     * the auth state over `axios`. `go` moves the route, and `onAuthenticated` registers a handler: the driver plays the
     * framework layer's watcher, reading the signal again after each write to a box.
     */
    async auth({ path = "/things", disabled = false, unset = false, ...input }) {
        const auth = authSetup({ ...input, disabled })
        const watchers = []
        const box = (initial) => {
            const inner = frozenBox(initial)
            return {
                [BOX]: true,
                get value() {
                    return inner.value
                },
                set value(next) {
                    inner.value = next
                    watchers.forEach((watcher) => watcher())
                },
            }
        }
        const state = createAuthState({ box, service: () => (unset ? undefined : auth.service), isAnonymousRoute: () => path === "/public" })
        return {
            auth,
            view: core.view(state),
            /** the interceptors an app installs over its `axios` */
            intercept() {
                addBearerHeader(input.axios, auth.tokenManager, input)
                autoLogoutOnFailedRequest(
                    input.axios,
                    {
                        isAuthenticated: state.isAuthenticated,
                        authData: () => state.authData.value,
                        validateToken: state.validateToken,
                        requireAuth: () => void (state.authRequired.value = true),
                    },
                    input
                )
            },
            go: async (next) => void (path = next),
            settle: async () => {},
            onAuthenticated(handler, { immediate = true } = {}) {
                const { signal, onSignal } = createOnAuthenticated({ disabled: () => disabled, authData: () => state.authData.value, handler })
                let last = signal()
                if (immediate) onSignal(last)
                watchers.push(() => {
                    const next = signal()
                    if (next !== last) onSignal((last = next))
                })
            },
        }
    },
    /** the check on a route with one record per meta, root first */
    routeAllows,
    /** each form over `axios`; `events` collects its emits as [name, arg] */
    async loginForm({ username, ...input }) {
        const { service } = authSetup(input)
        const { events, emit } = collected()
        const { login } = createAuthState({ box: frozenBox, service: () => service, isAnonymousRoute: () => false })
        return { view: core.view(createLoginForm({ box: frozenBox, username, login, emit })), events }
    },
    async changePasswordForm({ onEvent, ...input }) {
        const { service } = authSetup(input)
        const { events, emit } = collected(onEvent)
        return { view: core.view(createChangePasswordForm({ box: frozenBox, service, emit })), events }
    },
    async forgotPasswordForm({ username, options, onEvent, ...input }) {
        const { service } = authSetup(input)
        const { events, emit } = collected(onEvent)
        const form = createForgotPasswordForm({ box: frozenBox, service, username, options, emit })
        return { view: core.view(form), events, setUsername: async (value) => form.onUsernameChange(value) }
    },
    async resetPasswordForm({ token, ...input }) {
        const { service } = authSetup(input)
        const { events, emit } = collected()
        const form = createResetPasswordForm({ box: frozenBox, service, token: () => token, emit })
        return { view: core.view(form), events, setToken: (value) => void (token = value) }
    },
    /** a route overview on `url`, mounted: its first search has run */
    async routeOverview({ url, searchObject, pagingInfo = { page: 1, pageSize: 10 } }) {
        let route = routeOf(url)
        const searched = []
        const so = frozenBox(searchObject)
        const pi = frozenBox(pagingInfo)
        const overview = createRouteOverview({
            searchObject: so,
            pagingInfo: pi,
            handler: async () => void searched.push(so.value),
            query: () => route.query,
            navigate: (query) => go(withQuery(route, query)),
        })
        async function go(next) {
            const previous = route
            route = next
            if (isNewQuery(route, previous)) await overview.routeSearchHandler()
        }
        await overview.load()
        return {
            view: core.view(overview),
            searched,
            searchObject: () => so.value,
            /** a filter form hands the view a new search object */
            filter: (value) => void (so.value = value),
            pagingInfo: () => pi.value,
            query: () => route.query,
            fullPath: () => route.fullPath,
            go: (url) => go(routeOf(url)),
            /** the navigation an action started, and the search it runs */
            settle: () => new Promise((resolve) => setTimeout(resolve)),
        }
    },
    settle,
}

export const vue = {
    name: "vue",
    view: (raw) => viewOf(raw, { unwrap: (v) => (isRef(v) ? v.value : v), isHolder: isRef }),
    feedback: (input = {}) => vue.view(useFeedback(input)),
    overviewCore: (input) => vue.view(useOverviewCore(input)),
    searchView: (input) => vue.view(useSearchView(input)),
    listView: (input) => vue.view(useListView(input)),
    poolCache: (options = {}) => new VuePoolCache({ interval: 0, ...options }),
    pool: ({ service, type, cache = vue.poolCache(), persistent }) => vue.view(usePooling(service, type, cache, persistent)),
    /** the app's one preloader, as `usePreloader` hands it; its rows land in the default pool, which starts empty */
    preloader() {
        vueDefaultPoolCache.clear()
        return { view: vue.view(usePreloader()), cache: vueDefaultPoolCache }
    },
    describers: (ns) => vue.view(useEntityDescribers(ns)),
    routeOverview: (input) => vue.mount.routeOverviewOn(input),
    details: ({ service, id = "7" }) => vue.mount.details({ service, path: `/things/${id}` }),
    form: (input) => vue.mount.form(input),
    async filter({ searchObject, Constructor }) {
        const events = []
        const held = ref(searchObject)
        const filter = useFilter({ searchObject: held, emit: (...event) => events.push(event), Constructor })
        return { view: vue.view(filter), events, setSearchObject: async (value) => void (held.value = value) }
    },
    modalForm: (input) => vue.mount.modalForm(input),
    ownedModal: (input) => vue.mount.ownedModal(input),
    paging: (input) => vue.mount.paging(input),
    screen: () => vue.mount.screen(),
    autocomplete: (input) => vue.mount.autocomplete(input),
    ownedCollection: (input) => vue.mount.ownedCollection(input),
    listInput: (input) => vue.mount.listInput(input),
    listItemInput: (input) => vue.mount.listItemInput(input),
    auth: (input) => vue.mount.auth(input),
    routeAllows: (metas, store) => vue.mount.routeAllows(metas, store),
    loginForm: (input) => vue.mount.loginForm(input),
    changePasswordForm: (input) => vue.mount.changePasswordForm(input),
    forgotPasswordForm: (input) => vue.mount.forgotPasswordForm(input),
    resetPasswordForm: (input) => vue.mount.resetPasswordForm(input),
    // useLang is the app's one language state: each scenario starts it over
    lang() {
        const lang = useLang()
        lang.langCode.value = ""
        lang.fallbackLangCode.value = ""
        lang.messages.value = {}
        return vue.view(lang)
    },
    settle,
}
// the lifecycle scenarios mount components, which only a framework driver can (mount.js; react-driver.js for React)
vue.mount = mountsFor(vue.view)

const drivers = { core, vue, react }

/** runs `define(driver)` once per named driver, each in its own describe block */
export function runOn(names, title, define) {
    for (const name of names) describe(`${title} [${name}]`, () => define(drivers[name]))
}
