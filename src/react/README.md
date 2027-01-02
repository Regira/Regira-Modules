# Regira React (experimental)

`@regira/modules/react` — React hooks over the same controllers the Vue composables wrap: the overview, the filter,
details and the details route, the form, the modal forms, the owned collections, the pool and its preloader, the
screen, the paging numbers, the language, auth and its forms, the feedback, the online state, and the autocomplete's
combobox logic. A React app gets the behaviour the Vue modules have — "newest request wins", the mapping of a 400,
404 or 409 to feedback, the order in which a stored token is restored — from one implementation, which `src/core`
holds. There is no React UI kit: the hooks hand back state and actions, and the app renders them.

> **Experimental.** The API may change in a minor release.

Requirements: React 19 (`react`, `react-dom`) and React Router 8 with a **data router** (`createBrowserRouter`,
`createMemoryRouter`, `createHashRouter`). All three are optional peers of `@regira/modules`, so a Vue app does not
install them. The entity model, the services, the HTTP helpers and the formatters come from
[`@regira/modules/core`](../core/README.md).

The library is tested against React and React DOM 19.3, React Router 8.5, axios 1.16, date-fns 4.1, TypeScript 6.0 and
Vite 8.3, type-checked with `strict` on, `skipLibCheck` off and `moduleResolution: "bundler"`, which reads the package's
`exports` subpaths. An app builds on Vite's defaults; JSX needs `"jsx": "react-jsx"`; `@vitejs/plugin-react` adds
Fast Refresh. An app that calls its own API in dev adds a `vite.config.ts` with an `/api` proxy, kept out of the
type-check with `"include": ["src"]` in `tsconfig.json`. The finished look also needs `bootstrap` 5.3, whose CSS
`theme.css` builds on.

## Setting up an app

One `Regira` per app holds what the Vue plugins hold app-wide: the language, who is signed in, and the app-wide
feedback. Make it before the first render, hand it the router, and render it with `RegiraProvider`:

```ts
import { createElement as h } from "react"
import { createRoot } from "react-dom/client"
import { createBrowserRouter } from "react-router"
import { createRegira, RegiraProvider, entityRoutes } from "@regira/modules/react"
import { initAxios, LocalStorageTokenManager } from "@regira/modules/core"

const axios = initAxios({ api: import.meta.env.VITE_API })
const router = createBrowserRouter([
    { path: "/", Component: Home },
    ...entityRoutes(productConfig, { Overview: ProductOverview, Details: ProductDetails, Form: ProductForm }),
    { path: "/forbidden", Component: Forbidden, handle: { name: "forbidden", allowAnonymous: true } },
])
const regira = createRegira({
    router,
    lang: { defaultLang: "en", messages: () => import("./messages.json").then((m) => m.default) },
    // no token manager hides the token from an injected script (XSS): src/vue/auth → auth.instructions →
    // Token storage; the trade-offs hold for React too
    auth: { axios, tokenManager: new LocalStorageTokenManager("token"), clientApp: "MyApp" },
})
await regira.start()

createRoot(document.getElementById("app")!).render(h(RegiraProvider, { regira }))
```

`RegiraProvider` renders the regira's router unless it is given children, and `useRegira()` hands a component below it
the regira. `start()` loads the messages and starts
auth in the order the Vue auth plugin installs it: the bearer header, a check of the stored token, a timer that checks
it again before it expires, the route guard, and the interceptor that asks for a sign-in after a `401`. Rendering
before `start()` settles is fine: a page is not guarded until the stored token has been checked (`regira.ready`, which
a component reads as `useAuth().ready` and re-renders when it flips).
The bearer token goes to the origin of the axios `baseURL` only; `auth.tokenOrigins` lists the others that get it,
each with its scheme, or `start()` rejects ([Auth](../vue/auth/README.md)).
An app without auth leaves `auth` out; `onAuthenticated` handlers then run once, as with auth installed `enabled: false`.

The 401 interceptor logs every failed request, with its body unless the endpoint is known to carry a credential. The
`auth` endpoints are; name any other that takes a password or token, such as the one a sign-up form posts to, in
`auth.credentialUrls` (`["users", "users/confirm-email", "invitations/accept"]`). `registerCredentialUrls(…)` from
`@regira/modules/core` adds to that list only after `createRegira`, which resets it.

`regira.dispose()` undoes `start()`: it stops the timer, the route guard and the subscriptions, takes the bearer header
and the 401 interceptor off the axios instance, and hands back the error translator it replaced. Disposed while
`start()` is still checking the stored token, it leaves nothing installed once the check is done; a `start()` after
`dispose()` installs no auth.

## Routes

React Router has no route names. A route's `handle` carries the name the Vue `createRoutes()` gives the same page,
and who may see it:

```ts
{ path: "/approvals", Component: Approvals, handle: { name: "ApprovalsOverview", permissions: ["approve"] } }
```

| Handle field     | Meaning                                                                                |
| ---------------- | -------------------------------------------------------------------------------------- |
| `name`           | what `useNavigateByName`, `regira.pathByName` and the guard's `forbiddenRoute` resolve |
| `allowAnonymous` | the page is open to signed-out visitors; a child's mark wins over its parent's         |
| `permissions`    | every one must be held (`hasPermission`), on this route and every route above it       |
| `policy`         | `(auth) => boolean`, called with the current `AuthView`                                |

A name is read from the route's own `handle`: one a `lazy` route brings is unknown until that route has loaded. A
code-split page keeps its `handle` on the route and loads the rest:
`{ path: "forbidden", handle: { name: "forbidden", allowAnonymous: true }, lazy: async () => ({ Component }) }`.

`entityRoutes(config, { Overview, Details?, Fiche?, Form }, access?)` builds a slice's routes, named as in Vue:
`${key}Overview` on `/${routePrefix}`, `${key}Details` on `/${routePrefix}/:id`, and below it `${key}Fiche`
(`details`) and `${key}Form` (`edit`); `/:id` alone goes to the form. The key is used as written: `key: "product"`
names `productForm`. `Details` renders an `<Outlet />`; it is one when
left out. A slice edited in a modal from its overview passes no `Form`, and gets the overview route alone:
`entityRoutes(config, { Overview })`; it then takes no `Details` or `Fiche` either.

The guard runs after each navigation, as React Router has no guard that runs before one. On a page not marked
`allowAnonymous`, a signed-out visitor sets `authRequired` — what a sign-in prompt shows for — and a signed-in user the
page's `policy` or `permissions` refuse is sent to the `forbidden` route (`forbiddenRoute` to name another) with
`?url=` the page. With the guard on, `start()` rejects when the router has no route of that name. It checks the page
on screen again when a new token arrives. `routeAllows(matches, auth)` is the same check, for hiding a link the guard
would refuse, and for a layout that keeps a refused page from mounting before the guard sends the user on, with
`auth = useAuth()` and `matches = useMatches()`:
`!auth.ready ? null : !auth.isAuthenticated || routeAllows(matches, auth) ? <Outlet /> : <Forbidden />`. Until
`auth.ready`, the stored token is not checked yet and everyone counts as signed out, so an app that renders before
`start()` has finished would mount the refused page. `start()` rejects before `auth.ready` when the `forbidden` route is
missing, and the layout then stays empty: show that error.

## Hooks

Each hook creates its controller on the first render, keeps it for the component's life, and hands back a **snapshot**:
plain values for this render, setters for what a view writes, and the controller's actions, which keep one identity.
What a hook is given on the first render is what its controller keeps, as a Vue composable's setup does; the
callbacks and the props a hook reads later (`value`, `readonly`) are read from the latest render.
`get(key)` builds a new service on every call, so a component takes its service once
(`const [service] = useState(() => get<ProductService>(Product.name)!)`) before listing it in an effect's dependencies.

| Hook                                                                                        | Vue counterpart                                        |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `useSearchView`, `useListView`, `useOverviewCore`                                           | `useSearchView`, `useListView`, `useOverviewCore`      |
| `useRouteOverview`                                                                          | `useRouteOverview`                                     |
| `useFilter({ searchObject, Constructor?, onChange, onFilter, onToggleAdv })`                | `useFilter`                                            |
| `useDetails(service, feedback?)`                                                            | `useDetails`                                           |
| `useDetailsRoute()`                                                                         | `useDetails`'s `hasFiche`, `overviewUrl`, …            |
| `useForm({ service, value, readonly, isPopup, on… })`                                       | `useForm` / `FormContainer`                            |
| `useModalForm({ service, value, itemDefaults, closeOn…, on… })`                             | `useModal` / a slice's `FormModalButton`               |
| `useOwnedModal(Entity, { value, itemDefaults, on… })`                                       | `useOwnedModal`                                        |
| `useOwnedCollection`, `useListInput`, `useListItemInput`                                    | the same                                               |
| `usePooledEntity(store, item)`, `createStore`, `defineEntityStore`                          | `usePooling` / `createStore` / a slice's `defineStore` |
| `preload(types, { cache? })`, `whenPreloaded()` (plain functions)                           | `usePreloader()` / `preloaderPlugin`                   |
| `useScreen()`                                                                               | `useScreen` / `$screen`                                |
| `usePaging({ pagingInfo, count, maxPages?, defaultPageSize?, onChange })`                   | `usePaging` / `Paging`                                 |
| `useFeedback`, `useAppFeedback`                                                             | `useFeedback`, `$feedback`                             |
| `useLang`                                                                                   | `useLang`                                              |
| `useAuth`, `useOnAuthenticated`, `regira.onAuthenticated`                                   | the auth store, `onAuthenticated`                      |
| `useLoginForm`, `useChangePasswordForm`, `useForgotPasswordForm`, `useResetPasswordForm`    | the same                                               |
| `useNavigateByName`                                                                         | `router.push({ name })`                                |
| `useAutocomplete({ value, data, search, … }, { onChange, onIdChange, onSelect, onQInput })` | `useAutocomplete` / `Autocomplete`                     |
| `useOnline()`                                                                               | `useOnlineChecker`, `$isOnline`                        |

### Events are callback props

Where a Vue composable emits, a hook calls the callback of the same name: `save` → `onSave`, `changeState` →
`onChangeState`, and a v-model's `update:modelValue` → `onChange`. A form's owner keeps the item and hands it back as
`value`:

```ts
function ProductForm({ product, onSaved }: { product: Product; onSaved(item?: Product): void }) {
    const form = useForm({ service, value: product, onChange: onSaved, onSave: ({ isNew }) => isNew && toast("Created") })
    return h(
        "form",
        { onSubmit: (e) => (e.preventDefault(), void form.handleSubmit()) },
        h("input", { value: form.item.title, onChange: (e) => form.update((item) => (item.title = e.target.value)) }),
        h("button", { disabled: form.feedback.isPending }, "Save"),
        form.feedback.message
    )
}
```

A write that answers after the component unmounted still reports the outcome to the form's `feedback`, but calls no
callback and does not navigate: the user left the form. A view reports nothing about a late load or search to a `feedback` it
was given.

### An overview in the URL

`useRouteOverview` binds a search view's boxes to the query string: the first search reads it on mount, and a
navigation to another query on the same page (Back included) searches again. What it reads back is typed after the
values the view's search object holds: a key holding an array comes back as an array, one value included
(`?categoryId=12` → `["12"]`); a number or boolean, and the items of an array holding one, as that type; any other key
as the query's string(s).

```ts
function ProductOverview() {
    const view = useSearchView<Product>({ service, searchObject: {}, defaultPageSize: 20 })
    const { updateOverviewRoute } = useRouteOverview({ ...view.controller, handler: () => view.searchHandler() })
    // a filter: view.setSearchObject({ ...view.searchObject, q }), then updateOverviewRoute(true)
}
```

A view with `append`, which loads more rows as the list scrolls, passes `handler: () => view.searchHandler(true)`:
without `true`, each change of the URL fetches every batch on screen again instead of starting over at one page.

`searchObject` is required, `{}` for a view without a filter. `useSearchView` and `useListView` fetch nothing on mount:
`useRouteOverview` does, or the view's own `useOnAuthenticated(() => view.searchHandler())`. Under StrictMode a view
that fetches in its own `useEffect` fetches twice in development; the newest search wins, so the rows are right.
A page that signed-out visitors use, without `useRouteOverview`, needs that `useEffect`: `useOnAuthenticated` never runs
for them, so it gets `{ immediate: false }` there and only fetches again after a sign-in.
`useRouteOverview`, `useDetails` and `useOnAuthenticated` fetch once. A component an `<Activity>` hides and shows again
runs its `useOnAuthenticated` handler on showing for a token that arrived while it was hidden.

### A filter

A filter edits the view's search object. `useFilter` tells whether it filters (`filterIsActive`: a key of
`Constructor`, or of `DefaultSearchObject`, holds a value other than `null`, `undefined` or an empty array) and hands
the view a new one: `handleUpdate` a shallow copy, `handleReset` one with every key `undefined`, each followed by
`onFilter`. `handleFilter` calls `onFilter` alone, and `handleToggle` calls `onToggleAdv`, for an advanced filter.

The handlers read the last render's search object, so an edit that searches in the same event hands the edited
object to `handleUpdate(next)`; as an event handler, bind it as `() => filter.handleUpdate()`. `onChange` →
`setSearchObject` assigns the view's box at once, so `onFilter` runs the search from the view:

```ts
function ProductFilter({
    view,
    updateOverviewRoute,
}: {
    view: SearchViewOut<Product, ProductSearchObject>
    updateOverviewRoute(resetPaging?: boolean): void
}) {
    const filter = useFilter({
        searchObject: view.searchObject,
        Constructor: ProductSearchObject,
        onChange: view.setSearchObject,
        onFilter: () => updateOverviewRoute(true), // or view.searchHandler(true) for a view without the URL
    })
    return h(
        "form",
        { onSubmit: (e) => (e.preventDefault(), filter.handleFilter()) },
        h("input", { value: view.searchObject.q ?? "", onChange: (e) => view.setSearchObject({ ...view.searchObject, q: e.target.value }) }),
        h("select", {
            value: view.searchObject.categoryId?.[0] ?? "",
            // an edit that searches at once: the edited object goes to handleUpdate
            onChange: (e) => filter.handleUpdate({ ...view.searchObject, categoryId: e.target.value ? [Number(e.target.value)] : undefined }),
        }),
        h("button", { type: "submit" }, "Search"),
        filter.filterIsActive && h("button", { type: "button", onClick: filter.handleReset }, "Clear")
    )
}
```

### A details page's route

`useDetailsRoute()` reads the page's route by its name (`handle.name`, as `entityRoutes` gives it): `isForm` and
`isFiche` (the name contains "Form" / "Fiche"), `hasFiche` (the router has a route named like the page with "Form"
made "Fiche"), and `overviewPath`, where a "back to the list" link goes. That is the entry the app came from when it
is an overview page — its query string kept, so the list shows as it was left — and else the overview route named
like the page with "Form" / "Fiche" made "Overview", its params filled from the page's; `undefined` when the router
has no such route, and on a page that is neither a form nor a fiche. It needs the regira's router, for the route names.

React Router keeps no "previous entry", so the regira keeps one: from `createRegira({ router })` on it follows the
router's navigations — a push adds an entry, a replace swaps the current one, Back and Forward move to one it has
seen. It knows only what happened since the regira was made: after a reload, or on a Back to an entry from before,
there is no entry before, and `overviewPath` is the overview route. The hook reads the entry on mount and keeps it,
so moving to another item on the same page keeps the way back, as Vue's `useDetails` does.

```ts
function ProductDetails() {
    const { isForm, hasFiche, overviewPath } = useDetailsRoute()
    return h("nav", null, overviewPath && h(Link, { to: overviewPath }, "Back"), isForm && hasFiche && h(Link, { to: "details" }, "View"))
}
```

### A form in a modal

`useModalForm` holds what a modal hosting a form needs: `open()` starts a new item from `itemDefaults` when there is no
`value`, or fetches the saved one again with archived items included; a function `itemDefaults` instead finishes the
item after the fetch. A failed fetch reports to `feedback` — the app's when left out — and the modal stays shut. The
form inside hands its answers to `handleSave`, `handleRemove` and `handleCancel`, which pass them on as callbacks and
close the modal as `closeOnSave`, `closeOnDelete` and `closeOnCancel` say; a cancel without `closeOnCancel` is not
passed on. `modal.item` is `undefined` until the first `open()`, which its type does not say: render the form only
while `modal.isOpen`. The app renders the dialog itself, and hosts a form with `isPopup`, so that saving a new item does not move
the route to it.

`open()` reads `value` from the latest committed render: a handler that picks an item and opens it in one go passes it
as `open(item)`, since a `value` set in that same handler only arrives on the next render. Call it from a handler
(`() => modal.open(row)`) rather than passing it as one, which would hand it the click event.

```ts
import { useForm, useModalForm, type SaveResult } from "@regira/modules/react"

type EditorProps = {
    product: Product
    onSave(result: SaveResult<Product>): void
    onRemove(item: Product): void
    onCancel(arg: { canceled: Product; original?: Product }): void
}
// `isPopup`: an insert stays where it is — the modal closes, the route does not move to the new item
function ProductEditor({ product, onSave, onRemove, onCancel }: EditorProps) {
    const form = useForm({ service, value: product, isPopup: true, onSave, onRemove, onCancel })
    return h(
        "form",
        { onSubmit: (e) => (e.preventDefault(), void form.handleSubmit()) },
        h("input", { value: form.item.title, onChange: (e) => form.update((item) => (item.title = e.target.value)) }),
        h("button", { disabled: form.feedback.isPending }, "Save"),
        h("button", { type: "button", onClick: () => void form.handleRemove() }, "Delete"),
        h("button", { type: "button", onClick: form.handleCancel }, "Cancel"),
        form.feedback.message
    )
}

function ProductList({ rows, reload }: { rows: Array<Product>; reload(): void }) {
    const modal = useModalForm({
        service,
        itemDefaults: { isActive: true }, // what `open()` without an item starts a new Product with
        closeOnSave: true,
        closeOnCancel: true,
        closeOnDelete: true,
        onSave: reload,
        onRemove: reload,
    })
    return h(
        "div",
        null,
        // the row goes to `open` itself: a `value` set in this same handler would only arrive on the next render
        rows.map((row) => h("button", { key: row.id, onClick: () => void modal.open(row) }, row.$title)),
        h("button", { onClick: () => void modal.open() }, "New"),
        // theme.css styles a dialog by the modal contract: rg-modal > modal d-block > modal-dialog > modal-content,
        // with Bootstrap's modal-backdrop before .modal to dim the page
        modal.isOpen &&
            h(
                "div",
                { className: "rg-modal" },
                h("div", { className: "modal-backdrop show" }),
                h(
                    "div",
                    { className: "modal d-block", role: "dialog", "aria-modal": true },
                    h(
                        "div",
                        { className: "modal-dialog" },
                        h(
                            "div",
                            { className: "modal-content" },
                            h(
                                "div",
                                { className: "modal-body rg-modal__body" },
                                // the form answers into the modal, which passes it on and closes as the flags say
                                h(ProductEditor, {
                                    product: modal.item,
                                    onSave: modal.handleSave,
                                    onRemove: modal.handleRemove,
                                    onCancel: modal.handleCancel,
                                })
                            )
                        )
                    )
                )
            )
    )
}
```

`useOwnedModal(Entity, { value, itemDefaults, onChange, onSave, onCancel })` edits an item its owner keeps, such as a
row of an owned collection, and sends nothing to a server: `handleOpen` builds a fresh `Entity` from `value` with a
copy of `itemDefaults` over it, and `handleSubmit` hands it back through `onSave` (`isNew` when its `id` is `0`) and
`onChange`.

### Editing an entity

An entity is edited **in place**, through `update(change)`, never copied with a spread: a spread drops the class, so
`$id`, `$title` and the getters stop answering, and `EntityServiceBase.requireId` throws. `update` edits the object and
re-renders what shows it — the form, or with `usePooledEntity` every component showing that entity, and only those.
Copying an entity into `useState` drops it out of the pool without an error.

### Pooled stores

```ts
export const useProductStore = defineEntityStore<Product>(Product.name) // the service the container holds under the name

function ProductCard({ id }: { id: number }) {
    const [product, update] = usePooledEntity(useProductStore(), { id } as Product)
    return h("span", null, product.$title)
}
```

The store's reads (`search`, `details`, …) land in the pool; `usePooledEntity` reads it back. An entity that is not
pooled yet is added after the render, so a render never writes the pool. Only a saved entity — one with an id — is
pooled: a new one stays with the component, which keeps the first one it was given while the id stays the same, and
`update` edits it and re-renders that component alone; to start over on another new item, or to show the same id
from another store, remount the component with a `key`.

The pool files a row under its class's runtime name (`constructor.name`), so the store's `type` is `Product.name`, not
a string such as `"Product"`, which a production build's minified class name no longer matches. The build names
classes per chunk: import every entity class from the module that registers the services, which the entry imports,
so they share the entry chunk and their names stay unique. An entity class that only a lazily loaded chunk imports can
get the same name as another one, and share its IoC key and pool map; import it eagerly, or keep the names
(`build: { rolldownOptions: { output: { keepNames: true } } }` in `vite.config.ts`).

### Preloading

```ts
regira.onAuthenticated(() => preload([Country, Currency])) // lookups the forms read, listed once per sign-in

await whenPreloaded() // one PromiseSettledResult per type, a failed list included
```

`preload` lists every row of each type (`{ pageSize: 0 }`) into the pool with the service the IoC container holds under
the type's name — the store `defineEntityStore(type)` makes reads them, and `usePooledEntity` shows them without a
fetch. The types are kept through the pool's cleanup; `{ cache }` lands them in another pool than `defaultPoolCache`.
One preloader serves the app: each `preload` replaces the batch the one before started, and `whenPreloaded()` settles
once every list of the current batch has, or at once with no results before the first `preload`. A type with no service
registered fails its own entry, with a message that names it; the other types still preload. Both are plain
functions: call them from `regira.onAuthenticated`, an effect or a route loader, not in a render. `createRegira` does
not preload, and `regira.ready` does not wait for it: what to preload, and when, depends on who signed in.

After `whenPreloaded()`, the store's `fromCache()` returns the pooled rows, one `Box` per row with the entity in `value`.
It never fetches, where `list()` fetches again, and it does not re-render a component when the pool changes.

### The screen and paging

`useScreen()` hands back the viewport as `size` (`[width, height]`) and its breakpoints as `screen`: `isSmall` …
`isExtraExtraLarge`, `layout` (`"xs"` … `"xxl"`) and `isSize(name)`. Every component reads one window size, kept by a
single resize and orientationchange listener, debounced by 250 ms; a resize re-renders the components that read it.
The breakpoints are `SCREEN_SIZES`, one object both layers read: an app overrides one by assigning it before the first
render (`SCREEN_SIZES.sm = 600`), as the Vue screen plugin's `sizes` option does.

`usePaging` holds what the Vue `Paging` component does, and renders nothing. It hands back the page buttons around
the current page — `pages`, `page`, `totalPages`, `firstPage`, `lastPage` — within `maxPages` buttons (9 by default),
half of them below the sm breakpoint (`visibleMaxPages`), following the viewport. `pagedHref(p)` is the current
location on page `p`: the rest of the query stays, page 1 drops `page`, and the hash goes, as with `pagedRoute`.
`handleChangePage(p)` calls `onChange` with `pagingInfo` and the new page; it reads the latest committed render's
`pagingInfo` and `onChange`, and calls nothing once the component has unmounted. A `pageSize` that is not a number
counts as `defaultPageSize` — give it the one the search view has — or `DEFAULT_PAGESIZE` (10) when left out, and a
page size of `0` is every row, on one page. It reads
React Router's location, so it renders inside a router.

```ts
function ProductPaging({ view, updateOverviewRoute }: { view: SearchViewOut<Product>; updateOverviewRoute(): void }) {
    const paging = usePaging({
        pagingInfo: view.pagingInfo,
        count: view.itemsCount ?? 0,
        onChange: (pagingInfo) => (view.setPagingInfo(pagingInfo), updateOverviewRoute()),
    })
    const link = (p: number, text: string) =>
        h("a", { key: text, href: paging.pagedHref(p), onClick: (e) => (e.preventDefault(), paging.handleChangePage(p)) }, text)
    return h(
        "nav",
        { "aria-label": "Pagination" },
        link(1, "«"),
        paging.pages.map((p) => (p === paging.page ? h("strong", { key: p }, p) : link(p, String(p)))),
        link(paging.totalPages, "»")
    )
}
```

### An autocomplete

`useAutocomplete` is the logic of the Vue `Autocomplete` without the component: the text, the results of a debounced
search, the highlighted result, the keyboard, and the placement of the result panel. The owner holds the selection as
`value` and gets each new one through `onChange`; `onIdChange` gets its key (`idSelector`), `onSelect` follows both,
and `onQInput` gets the text after each render that changed it. Without `search`, the `data` whose text starts with the
term is the result; `maxResults` (10) cuts it and `debounceTime` (250 ms) collapses the keystrokes inside it into one
search. Only the newest search shows: one that answers after a newer one has started changes neither `items` nor
`isLoading`, and closing the panel (Escape, a selection, a click outside) drops the search in flight the same way.
Unmounting closes the panel and drops it too, and so does an `<Activity>` that hides the control: it shows again
closed, its text the owner's `value`, so what was typed and not selected is gone. `confirmSelection` makes the arrow
keys only highlight, for a selection that acts at once (adds a row, runs a search): without it each arrow key selects
and fires `onSelect`; `autoSelect` makes a click outside with no exact match
take the first result.

The app renders the input and the panel. It binds `inputRef` and `resultRef`, styles the panel with `resultStyle`, and
portals the panel to `document.body`: `resultStyle` is `position: fixed` against the viewport, beside the control (the
`.rg-anchor` or `.input-group` it sits in), flipped to the side with room for the results, and hidden while the control is
scrolled out of view; while the panel is open it follows the control once per frame. The input carries the combobox
attributes — `aria-controls={listboxId}`, and `aria-activedescendant={optionId(selectedIndex)}` while a result is
highlighted on an open panel — and each result `id={optionId(i)}`.

The input's text is controlled: its `onChange` hands the typed text to `handleInput(text)`, which clears the selection
and searches. Its keys go to `moveSelection(1)` / `moveSelection(-1)`, Enter to
`handleSelect(selectedItem, selectedIndex)` (with `preventDefault`), Escape to `handleEscape(e)`; a click on a result
to `handleSelect(item, i)`, and a click outside the control and its panel to `closeGently()`, which waits 250 ms so a
click on a result lands first. After a selection the text is the owner's `value`: an owner that keeps the selection
shows its text once its `value` arrives, before that render paints, and one that keeps none — a picker that adds the
item elsewhere — gets an empty input back.

```ts
import { createElement as h, useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { useAutocomplete } from "@regira/modules/react"

function BrandPicker({ brand, onBrand }: { brand?: Brand; onBrand(brand?: Brand): void }) {
    const ac = useAutocomplete<Brand, number>(
        { value: brand, search: (q) => brandService.list({ q }), idSelector: (b) => b?.id, displayItemFormatter: (b) => b?.title ?? "" },
        { onChange: onBrand }
    )
    // a click outside the control and its panel closes it, after the delay that lets a click on a result land
    const control = useRef<HTMLDivElement>(null)
    const panel = useRef<HTMLDivElement | null>(null)
    useEffect(() => {
        const outside = (e: PointerEvent) =>
            !control.current?.contains(e.target as Node) && !panel.current?.contains(e.target as Node) && ac.closeGently()
        document.addEventListener("pointerdown", outside)
        return () => document.removeEventListener("pointerdown", outside)
    }, [ac.closeGently])

    return h(
        "div",
        { className: "input-group", ref: control },
        h("input", {
            ref: ac.inputRef,
            role: "combobox",
            "aria-autocomplete": "list",
            "aria-expanded": ac.isOpen,
            "aria-controls": ac.listboxId,
            "aria-activedescendant": ac.isOpen && ac.selectedIndex >= 0 ? ac.optionId(ac.selectedIndex) : undefined,
            value: ac.q,
            onChange: (e) => ac.handleInput(e.target.value),
            onFocus: () => (ac.setFocus(true), !ac.isOpen && ac.selectedItem == null && void ac.handleSearch()),
            onBlur: () => ac.setFocus(false),
            onKeyDown: (e) => {
                if (e.key === "ArrowDown") ac.moveSelection(1)
                else if (e.key === "ArrowUp") ac.moveSelection(-1)
                else if (e.key === "Enter") (e.preventDefault(), ac.handleSelect(ac.selectedItem, ac.selectedIndex))
                else if (e.key === "Escape") ac.handleEscape(e)
            },
        }),
        // on <body>, so a scrollable modal body or an overflow:hidden card cannot clip the results; a server render has
        // no document, so the panel mounts on the client
        typeof document !== "undefined" &&
            createPortal(
                h(
                    "div",
                    {
                        ref: (el: HTMLDivElement | null) => {
                            ac.resultRef(el)
                            panel.current = el
                        },
                        style: ac.resultStyle,
                        className: "autocomplete-items",
                    },
                    h(
                        "div",
                        { role: "listbox", id: ac.listboxId, "aria-busy": ac.isLoading, className: "list-group" },
                        (ac.items ?? []).map((item, i) =>
                            h(
                                "div",
                                {
                                    key: item.id,
                                    id: ac.optionId(i),
                                    role: "option",
                                    "aria-selected": i == ac.selectedIndex,
                                    className: "autocomplete-item list-group-item list-group-item-action",
                                    onClick: () => ac.handleSelect(item, i),
                                },
                                ac.displayItemFormatter(item)
                            )
                        )
                    )
                ),
                document.body
            )
    )
}
```

A row of actions under the results — "Create '…'" from the typed text, "Browse all" — goes inside the panel as a
`div` with `className: "rg-autocomplete__footer"` and `onKeyDown: ac.handleFooterKeydown`; each action calls
`ac.closeResults()` before it acts. The panel is on `<body>`, out of Tab's reach, so the arrow keys get there: ↓ past
the last result (or with none) focuses the footer's first enabled action, →/↓, ←, Home and End move between them, ↑
goes back to the input, Escape closes the panel, and Tab closes it with the focus back on the input. That is why
`onFocus` above searches only on a closed panel. `ac.footerIndex` is the focused action, `-1` while the input has the
focus.

The listbox id comes from React's `useId`, so a server-rendered combobox hydrates with the same `aria-controls`; two
React roots on one page keep their ids apart with `createRoot`'s `identifierPrefix`.

### Online

`useOnline()` hands back `{ isOnline, setOnline }`: the app's one online state, which follows the browser's online
and offline events and re-renders every component that uses it. An app may set it from what its requests answer
(`setOnline(false)` after a request got no answer). It needs no `RegiraProvider`, and is the same state the Vue
`useOnlineChecker()` reads; on a server, and while hydrating, it is online.

## The finished look

`@regira/modules/theme.css` is framework-free, so a React app imports the same file a Vue app does — after Bootstrap's
CSS and before its own styles. It imports `theme.css` alone: `@regira/modules/style.css` styles the Vue components, and
`theme.css` carries the structural rules it builds on.

```ts
import "bootstrap/dist/css/bootstrap.min.css"
import "@regira/modules/theme.css"
```

It styles markup that carries its class contract, whoever renders it: put the classes on the components the app
writes and they get the look. The ones that matter most:

```tsx
// a selector: one field, the actions inside its border; the suggestions line up with .rg-anchor (or .input-group)
<div className="input-group rg-field">
    <input className="form-control" {...inputProps} />
    <span className="rg-field__actions">
        <button className="btn" aria-label="Clear">…</button>
        <span className="rg-field__divider" />
        <button className="btn rg-field__action--accent" aria-label="Browse">…</button>
    </span>
</div>

// several values: chips, then a borderless field to add the next one
<div className="rg-field rg-field--multi rg-anchor">
    <span className="rg-chip">
        <span className="rg-chip__title">Acme</span>
        <button className="btn rg-chip__remove" aria-label="Remove">…</button>
    </span>
    <div className="input-group rg-field">…</div>
</div>

// a list on a surface
<div className="rg-surface">
    <div className="entity-list">
        <div className="row entity-list__header">…</div>
        <div className="row entity-list__row">…</div>
    </div>
</div>
```

The suggestion panel `useAutocomplete` places is `.autocomplete-items`, its listbox `.list-group`, its rows
`.autocomplete-item.list-group-item.list-group-item-action` with `aria-selected` on the highlighted one, and
`.rg-autocomplete__footer` a row under them. A dialog is `.rg-modal` around a `.modal-backdrop.show`, which dims the
page, and `.modal.d-block` > `.modal-dialog` > `.modal-content`, which holds `.modal-header.rg-modal__header`,
`.modal-body.rg-modal__body` and `.modal-footer.rg-modal__footer`. The full list of tokens and
classes is in the [UI customize guide](../vue/ui/ai/ui.customize.md).

## What only the Vue modules have

The UI kit (the components, the modal dialog, the paging components, the `Autocomplete` component, tabs), the screen
plugin's `$screen`, the tree, the lean views, the scaffold, the ejectable skins and the `entity-attachments` slice
(its list, `FileManager`, `FileDropZone` and the upload helpers) are Vue-only; `useModalForm`, `usePaging` and
`useAutocomplete` hold the logic of the modal, the paging and the autocomplete, and the app renders them. For files,
the Vue entities guide's recipe _Files in the creating request_ (`entities.patterns`) is framework-free: an
`EntityServiceBase` override that sends staged files inside the owner's save, with `blobToBase64` from
`@regira/modules/utilities/file-utility`; its rows take a type of the app's own.

The other way round, `regira.ready` and `useAuth().ready` are React's own. They mark the end of `regira.start()`, the
React app's setup step: the Vue auth plugin checks the stored token while it installs, and a Vue app's own readiness is
the app module's `$isReady`, a status the app sets itself. `entityRoutes` is React's own as well: a Vue slice writes its
routes in its own `createRoutes()`, and one edited in a modal leaves the details routes out there.
