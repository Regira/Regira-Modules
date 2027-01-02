# Regira React — AI Agent Instructions

`@regira/modules/react` is the React layer over the controllers the Vue composables wrap: the same overview, filter,
details and details route, form, modal form, collection, pool and preloader, screen, paging, language, auth and online
logic, and the autocomplete's combobox logic, as hooks. **Experimental** — its API may change in a minor release. It
has no UI kit, no scaffold and no ejectable skins: an app renders what the hooks hand back itself.

> **Never guess** a signature — verify in [react.signatures.md](react.signatures.md). Examples:
> [react.examples.md](react.examples.md). The entity model, services, HTTP and formatters are
> [core](../../core/ai/core.instructions.md)'s.

## Requirements

- React 19 (`react`, `react-dom`) and React Router 8 with a **data router** — `createBrowserRouter`,
  `createMemoryRouter` or `createHashRouter`, rendered by `RouterProvider`. `<BrowserRouter>` is not enough:
  `useDetails`, `useDetailsRoute`, `useForm`, `useRouteOverview` and the guard read `useMatches()`, which only a data
  router has; `usePaging` reads `useLocation` / `useHref`, so it renders inside a router.
- Import from `@regira/modules/react` and `@regira/modules/core` only — never a `vue/*` entry.

### The tested set

The library is tested against this set: an app on it type-checks with `skipLibCheck` off and builds with Vite. `axios`
and `date-fns` are peers too; `vue`, `vue-router` and `pinia` stay out.

```json
"dependencies": {
    "@regira/modules": "^6.7.0",
    "axios": "^1.16.1",
    "date-fns": "^4.1.0",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "react-router": "^8.5.3"
},
"devDependencies": {
    "typescript": "^6.0.3",
    "vite": "^8.3.4",
    "@types/react": "^19.3.3",
    "@types/react-dom": "^19.3.0"
}
```

`tsconfig.json` `compilerOptions` (`moduleResolution: "bundler"` reads the package's `exports` subpaths):

```json
{
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "strict": true,
    "noEmit": true,
    "isolatedModules": true
}
```

An app builds on Vite's defaults. JSX needs `"jsx": "react-jsx"` in `compilerOptions`. An app that calls its own API
in dev adds a `vite.config.ts` — a fixed `server.port` and an `/api` proxy with `xfwd: true` (`Regira.Entities` →
`entities.setup` → Local development vs production) — and keeps it out of the type-check with a top-level
`"include": ["src"]`. `@vitejs/plugin-react` adds Fast Refresh in dev and is not part of the tested set.

The finished look (below) also needs `bootstrap` (`^5.3`): `theme.css` builds on its CSS, so the app adds it and imports
`bootstrap/dist/css/bootstrap.min.css` before `@regira/modules/theme.css`.

## The app

1. Make the router, then `const regira = createRegira({ router, lang, auth })`, once, outside React.
2. `await regira.start()` — loads the messages; with `auth`, the bearer header, a check of the stored token, the token
   timer, the route guard and the 401 interceptor, in the Vue plugin's order. Rendering first is fine. With the guard
   on, it rejects when the router has no route named `forbidden` (or `auth.forbiddenRoute`): add one,
   `handle: { name: "forbidden", allowAnonymous: true }`. An anonymous visitor on a protected page is not redirected:
   the guard only sets `useAuth().authRequired`, and the app renders its sign-in prompt from it (example _Sign-in
   prompt_). The bearer token goes to the axios `baseURL`'s origin only; `auth.tokenOrigins` lists others that check the
   same tokens, each with its scheme, or `start()` rejects. `useAuth().ready` turns true once the stored token was checked: a view that shows who is signed in
   renders nothing for it before then, and re-renders when it flips.
3. Render `h(RegiraProvider, { regira })`: it renders the router. Every hook needs it above; `useRegira()` hands a
   component the regira.

The account forms besides `useLoginForm` are hooks too:
``useForgotPasswordForm({ options: { siteUrl: `${location.origin}/reset-password` } })`` (a page the API's
`AccountEmailOptions` allows), `useResetPasswordForm({ token })` and `useChangePasswordForm()`; see
`react.signatures` → _Auth forms_. The routes and bodies they call, for an API that maps its own account endpoints, are
in `regira_modules.vue.auth` → `auth.instructions` → _Endpoints (`AuthService`)_.

There is no sign-up hook: post the form through the shared axios (`regira_modules.vue.auth` → `auth.instructions` →
_Sign-up_). Name every endpoint outside `auth/` that takes a password or token in
`createRegira({ auth: { …, credentialUrls: ["users", "users/confirm-email", "invitations/accept"] } })`, or a failed
request logs its body. A path matches whole or as the last segments of the URL, so `users` does not cover
`users/sign-up`. `registerCredentialUrls(…)` works only after `createRegira`, which resets the list.

Leave `auth` out in an app without sign-in. `regira.onAuthenticated(handler)` is the app-lifetime registration (Vue's
`onAuthenticated` in `main.ts`); in a component use `useOnAuthenticated(handler, { immediate })` — its immediate run
happens once per mount, under StrictMode too, and a component an `<Activity>` hid runs it on showing for a token
that arrived while hidden. `regira.dispose()` undoes `start()`, the axios interceptors included.

## Routes carry Vue's names in `handle`

`{ path, Component, handle: { name: "productForm", allowAnonymous?, permissions?, policy? } }`. Use
`entityRoutes(config, { Overview, Details?, Fiche?, Form }, access?)` for a slice: it names `${key}Overview`,
`${key}Details`, `${key}Fiche`, `${key}Form` as the Vue `createRoutes()` does. The key is used as written:
`key: "product"` names `productForm`, so navigate with `` `${productConfig.key}Form` `` rather than a typed name. A slice edited in a modal from its
overview passes no `Form` (and so no `Details` or `Fiche`): `entityRoutes(config, { Overview })` gives the overview route
alone. Navigate by name with
`useNavigateByName()({ name, params, search, hash })`; build a URL with `regira.pathByName(…)`. The guard sends a
signed-in user the route refuses to the route named `forbidden` (`auth.forbiddenRoute`), so the app needs one, marked
`allowAnonymous`. The guard runs once the navigation has settled, so the refused page can already have mounted and
sent its first request (a 403) by then: render the outlet through the same check in the layout, with
`auth = useAuth()` and `matches = useMatches()`:
`!auth.ready ? null : !auth.isAuthenticated || routeAllows(matches, auth) ? h(Outlet) : h(Forbidden)`. Until
`auth.ready`, the stored token is not checked yet and everyone counts as signed out, so an app that renders before
`start()` has finished would mount the refused page. `start()` rejects before `auth.ready` when the `forbidden` route is
missing, and the layout then stays empty: show that error. A signed-out visitor keeps the outlet, as the guard only asks for
a sign-in. A name is read from the route's own `handle`, never from what `lazy`
returns: a code-split page keeps `handle` on the route and lazy-loads its `Component`.

## Hooks hand back snapshots

- A hook creates its controller on the **first render** and keeps it: change the `service` or `searchObject` given to
  it later and nothing happens. Remount (a `key`) to start over.
- `get(key)` runs the registered factory on every call: `get<ProductService>(Product.name)!` in a component body is
  a new service each render. The hooks keep the first one, but an effect of your own that lists it as a dependency
  re-runs every render (a fetch that sets state loops), and a `useCallback` gets a new identity: take it once, with
  `const [service] = useState(() => get<ProductService>(Product.name)!)`.
- Values are plain (`view.items`, `view.isLoading`, `view.hasMore`, `form.feedback.isPending`); writes are setters
  (`view.setSearchObject(so)`, `form.setItem(x)`); actions keep one identity across renders.
- Events are callback props: `onSave`, `onRemove`, `onRestore`, `onCancel`, `onChangeState`, and `onChange` for
  Vue's `update:modelValue`. A form is driven by `value` (its owner's item): a new `value` hands it another item.
- `view.controller` is the core controller; `useRouteOverview({ ...view.controller, handler: () => view.searchHandler() })`
  binds its boxes to the URL. A view with `append` (a list that loads more as it scrolls) passes
  `handler: () => view.searchHandler(true)`: without `true`, each change of the URL fetches every batch on screen again.

## Filters

`useFilter({ searchObject: view.searchObject, Constructor?, onChange: view.setSearchObject, onFilter: () =>
updateOverviewRoute(true) })` — `view.searchHandler(true)` in `onFilter` for a view without the URL. `filterIsActive`
is a boolean: a key a new `Constructor` (default `DefaultSearchObject`) has holds a value other than `null`,
`undefined` or `[]`. `handleUpdate(next?)` calls `onChange` with a shallow copy, `handleReset` with every key
`undefined`, each then `onFilter`; `handleFilter` calls `onFilter` alone; `handleToggle` calls `onToggleAdv`.

A search object `useRouteOverview` reads from the URL is a plain object typed after the values the view's search object
holds (its current one, then the one it started with): a key that holds an array comes back as an array, one value
included (`?categoryId=12` → `["12"]`); a number or boolean, and the items of an array holding one, come back as that
type; any other key keeps the query's string, or an array of strings for a repeated key.

The handlers read the **last render's** `searchObject`: an edit that searches in the same event passes the edited
object, `filter.handleUpdate({ ...view.searchObject, q })`; as an event handler, bind `() => filter.handleUpdate()`.
Run the search from the view in `onFilter` (`updateOverviewRoute(true)`, `view.searchHandler(true)`):
`setSearchObject` has already assigned the view's box.

## Screen and paging

`useScreen()` returns `{ size, screen }` for this render: `screen.isSmall` … `isExtraExtraLarge`, `layout` (`"xs"` …
`"xxl"`), `isSize(name)`. Every component shares one window size with a single debounced (250 ms) resize listener.
Override a breakpoint by assigning `SCREEN_SIZES.sm = 600` before the first render (Vue's screen plugin `sizes` option
does the same to the same object).

`usePaging({ pagingInfo: view.pagingInfo, count: view.itemsCount ?? 0, maxPages?, defaultPageSize?, onChange })`
returns the page buttons (`pages`, `page`, `totalPages`, `firstPage`, `lastPage`), `visibleMaxPages` (`maxPages`,
default 9, halved below the sm breakpoint and following the viewport), `pagedHref(p)` — the current location with
`page=p` (page 1 drops it, the rest of the query stays, the hash goes) — and `handleChangePage(p)`, which calls
`onChange` once with `{ ...pagingInfo, page: p }`. A `pageSize` that is not a number counts as `defaultPageSize` —
pass the one the search view uses — or 10 when left out; a page size of `0` is every row, on one page.
Wire `onChange` to `view.setPagingInfo` and then search: `updateOverviewRoute()` on a page with its search in the URL,
or `view.searchHandler()`. It needs a router above it (it reads `useLocation`), and renders no buttons: the app does.

## Edit entities in place

`form.update((item) => (item.title = value))` (also on `useModalForm` and `useOwnedModal`) and the `update` from
`usePooledEntity` edit the entity itself and
re-render what shows it. **Never** `setItem({ ...item, title })` and never copy an entity into `useState`: a spread
drops the class (`$id`, `$title`, getters stop answering; `requireId` throws) and a copy leaves the pool.

## Fetching

`useSearchView` / `useListView` take `{ service, searchObject, defaultPageSize?, … }`, as `useOverviewCore` does:
`searchObject` is required, `{}` for a view without a filter. They fetch nothing on mount. Start the first fetch with
`useRouteOverview` (search in the URL) or `useOnAuthenticated(() => view.searchHandler())` — not both, and not an extra
`useEffect` beside them. One exception: on an `allowAnonymous` page without `useRouteOverview`, `useOnAuthenticated`
never runs for a signed-out visitor, so fetch in a mount `useEffect` and pass `{ immediate: false }` to
`useOnAuthenticated` to fetch again after a sign-in.
`useDetails` loads on mount and when `:id` moves on the same page, archived rows included, so an archived item opens
and can be restored; not fetched yet is `!isLoaded`, not found `isLoaded && !item` (`isLoading` is a request in
flight). A details answer already carries what the API's Details loads (every registered include), and so does a save's
unless the API narrows it (`SetReadBehavior`): no `includes` needed. A value only a `DetailsQuery` handler of the API
adds is in no save's answer. What a save's answer leaves out still exists on the server, but with
`onChange: details.setItem` it leaves the screen: keep a relation in the service's `insert` and `update`, copy such a
value in `update` and read the row again in `insert`, and read it again after a `patch`; for a collection the form
edits, read the row again in both, since the sent rows lack their stored ids. All as in the
[Vue guide](../../vue/entities/ai/entities.signatures.md) → §6, _A save whose answer leaves relations out_
(`get_package` with section `entities.signatures` of `regira_modules.vue.entities` and that heading). Under StrictMode a
hand-written `useEffect` fetch runs twice in development; "newest wins" keeps the result right. A hook whose component
has unmounted drops an answer that arrives later: a view reports nothing to a `feedback` it was given, and a form
reports the outcome to its `feedback` but calls no callback and does not navigate.

## A details page's route and the online state

`useDetailsRoute()` → `{ page, isForm, isFiche, hasFiche, overviewPath }`, from the route's `handle.name` and the
regira's router (it needs `createRegira({ router })`). `overviewPath` is the entry the app came from when that is an
overview page (query string kept), else the overview route named like the page (`Form`/`Fiche` → `Overview`), its
params filled from the page's; `undefined` when there is none, or the page is neither a form nor a fiche. The regira
knows the entry before only from the navigations since it was made: after a reload `overviewPath` is the overview
route. The entry is read on mount.

`useOnline()` → `{ isOnline, setOnline }`: the app's one online state (browser events; an app may set it), shared with
the Vue `useOnlineChecker()`; no provider needed.

## Pool

`defineEntityStore<T>(type)` returns a function that makes the type's pooled store on first use from the service the
IoC container holds under `type`. `usePooledEntity(store, item)` returns `[entity, update]`; only the components that
show that entity re-render on its edits. A new entity (no id) is not pooled: the component keeps the first one it was
given while the id stays the same, and its `update` re-renders that component alone. To start over on another new
item, or to show the same id from another store, remount the component with a `key`.

`preload([Country, Currency], { cache? })` lists every row of each type into the pool (`defaultPoolCache` unless
`cache` says otherwise), with the container's service under the type's name, so `defineEntityStore(type)()` and
`usePooledEntity` read them without a fetch; the types survive the pool's cleanup. `whenPreloaded()` settles with one
`PromiseSettledResult` per type of the latest batch, a failed list included; a type with no service registered fails
its own entry, with a message that names it. One preloader per app; each `preload`
replaces the previous batch. Plain functions — call them from `regira.onAuthenticated`, an effect or a loader, never
in a render. `createRegira` has no `preload` option and `regira.ready` does not wait for it.

**The keys are class names.** The examples register a service under `Product.name`, `preload` looks a type's service up
by its `name`, and the pool files each row under its `constructor.name`; a store's `type` must be that same runtime
name, or `usePooledEntity` reads another map than the one the rows land in. So keep `Product.name`, not a string such as
`"Product"`, which differs from it once the build minifies the class. A production build names classes per chunk, so
they are unique within one chunk only: import every entity class from the module that registers the services, which
the entry imports, and they all land in the entry chunk; a lazily loaded route may then import them. An entity class
that only a lazy chunk imports can get the same minified name as another one, and share its IoC key and pool map:
import it eagerly, or keep the names (`build: { rolldownOptions: { output: { keepNames: true } } }` in
`vite.config.ts`).

## A headless autocomplete

`useAutocomplete({ value, data | search, idSelector?, displayItemFormatter?, maxResults?, debounceTime?, autoSelect?,
confirmSelection? }, { onChange, onIdChange, onSelect, onQInput })` is the Vue `Autocomplete`'s logic without the
component. Vue's events map explicitly: `update:modelValue` → `onChange`, `update:idValue` → `onIdChange`, `select` →
`onSelect`, `qInput` → `onQInput`. The owner holds the selection as `value`; after a select the text is the owner's
`value` once it arrives (an owner that keeps none gets an empty input). Without `confirmSelection` the arrow keys select
as they move, so each press fires `onChange` and `onSelect`; a picker whose selection acts at once (adds a row, runs a
search) sets `confirmSelection: true`. Render it yourself:

- the input: `ref={ac.inputRef}`, `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded={ac.isOpen}`,
  `aria-controls={ac.listboxId}`, `aria-activedescendant` = `ac.optionId(ac.selectedIndex)` while open with
  `selectedIndex >= 0`; `value={ac.q}` and `onChange={(e) => ac.handleInput(e.target.value)}` — pass the typed text,
  don't read it back from a render. Keys: ArrowDown/ArrowUp → `moveSelection(±1)`, Enter →
  `preventDefault()` + `handleSelect(ac.selectedItem, ac.selectedIndex)`, Escape → `handleEscape(e)`. `onFocus`
  searches only while `!ac.isOpen`: the focus comes back from the footer onto an open panel.
- the panel: `ref={ac.resultRef}`, `style={ac.resultStyle}`, portalled to `document.body` (`createPortal`); inside it a
  `role="listbox"` with `id={ac.listboxId}`, each result `role="option"`, `id={ac.optionId(i)}`,
  `aria-selected={i == ac.selectedIndex}`, `onClick={() => ac.handleSelect(item, i)}`.
- a footer (optional): a `.rg-autocomplete__footer` inside the panel with `onKeyDown={ac.handleFooterKeydown}`, holding
  actions on `ac.q` that call `ac.closeResults()` first. ↓ past the last result (or with none) focuses its first
  enabled action; →/↓, ←, Home, End move between them, ↑ goes back to the input, Escape closes, Tab closes with the
  focus on the input. `ac.footerIndex` is the focused action, `-1` while the input has the focus.
- a click outside the control and the panel → `ac.closeGently()` (a `pointerdown` listener on `document`).

Only the newest search shows: `debounceTime` collapses the keystrokes inside it into one search, a search that answers
after a newer one has started changes neither `items` nor `isLoading`, and closing the panel (Escape, a selection, a
click outside) drops the search in flight the same way — don't add a guard of your own. Unmounting, or an
`<Activity>` hiding the control, closes the panel and drops the search; shown again, its text is the owner's `value`
(unselected typing is gone).

Never position the panel yourself: `resultStyle` keeps it beside the control (its `.rg-anchor` or `.input-group`), inside the viewport,
flipped to the side with room, and follows the control while open. There is no `Autocomplete` component, skin or
`InputSelector` in React.

## The finished look

`@regira/modules/theme.css` is framework-free: a React app imports it after Bootstrap's CSS and before its own styles,
exactly as a Vue app does. A React app imports `theme.css` alone: `@regira/modules/style.css` styles the Vue
components, and `theme.css` carries the structural rules it builds on. It styles markup by class, not by component, so the app's own components get the look by
carrying the contract — `input-group rg-field` with `rg-field__actions` for a selector, `rg-field rg-field--multi
rg-anchor` with `rg-chip` children for several values, `rg-surface` around an `entity-list` with `entity-list__header`
and `entity-list__row` rows, `autocomplete-items` on the suggestion panel, `list-group` on its listbox and `autocomplete-item list-group-item
list-group-item-action` on each option (the highlighted one by `aria-selected`), `rg-autocomplete__footer` for its
footer, and `rg-modal` > `modal d-block` > `modal-dialog` > `modal-content`, with a `modal-backdrop show` before
`.modal` to dim the page, holding `modal-header rg-modal__header`,
`modal-body rg-modal__body` and `modal-footer rg-modal__footer`, for a dialog. The tokens and classes are in the [ui customize guide](../../vue/ui/ai/ui.customize.md)
(`get_package(id: "regira_modules.vue.ui", section: "ui.customize")`); do not invent
component-scoped CSS that duplicates them.

## What does not exist in React

The UI kit — the modal dialog (`useModalForm` holds its logic; the app renders the dialog), the paging components
(`usePaging` holds their logic; the app renders the buttons), the `Autocomplete` component (`useAutocomplete` holds
its logic; the app renders it), tabs, the screen plugin's `$screen` —
the tree, lean views, the scaffold and the skins, and the `entity-attachments` slice (its list, `FileManager`,
`FileDropZone`, and the `insertWithAttachments` / `updateWithAttachments` helpers). Say so rather than inventing a React
equivalent. For files, the recipe _Files in the creating request_
(`get_package(id: "regira_modules.vue.entities", section: "entities.patterns")`) is framework-free: an
`EntityServiceBase` override that sends staged files inside the owner's save, with `blobToBase64` from
`@regira/modules/utilities/file-utility`; give its rows a type of the app's own.
