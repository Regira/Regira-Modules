# Regira React — AI Agent Instructions

`@regira/modules/react` is the React layer over the controllers the Vue composables wrap: the same overview, filter,
details, form, modal form, collection, pool, screen, paging, language and auth logic, and the autocomplete's combobox logic, as hooks. **Experimental** — its API may change in a minor
release. It has no UI kit, no scaffold and no ejectable skins: an app renders what the hooks hand back itself.

> **Never guess** a signature — verify in [react.signatures.md](react.signatures.md). Examples:
> [react.examples.md](react.examples.md). The entity model, services, HTTP and formatters are
> [core](../../core/ai/core.instructions.md)'s.

## Requirements

- React 19 (`react`, `react-dom`) and React Router 8 with a **data router** — `createBrowserRouter`,
  `createMemoryRouter` or `createHashRouter`, rendered by `RouterProvider`. `<BrowserRouter>` is not enough:
  `useDetails`, `useForm`, `useRouteOverview` and the guard read `useMatches()`, which only a data router has.
- Import from `@regira/modules/react` and `@regira/modules/core` only — never a `vue/*` entry.

## The app

1. Make the router, then `const regira = createRegira({ router, lang, auth })`, once, outside React.
2. `await regira.start()` — loads the messages; with `auth`, the bearer header, a check of the stored token, the token
   timer, the route guard and the 401 interceptor, in the Vue plugin's order. Rendering first is fine. With the guard
   on, it rejects when the router has no route named `forbidden` (or `auth.forbiddenRoute`): add one,
   `handle: { name: "forbidden", allowAnonymous: true }`.
3. Render `h(RegiraProvider, { regira })`: it renders the router. Every hook needs it above.

Leave `auth` out in an app without sign-in. `regira.onAuthenticated(handler)` is the app-lifetime registration (Vue's
`onAuthenticated` in `main.ts`); in a component use `useOnAuthenticated(handler, { immediate })` — its immediate run
happens once per mount, under StrictMode too, and a component an `<Activity>` hid runs it on showing for a token
that arrived while hidden. `regira.dispose()` undoes `start()`, the axios interceptors included.

## Routes carry Vue's names in `handle`

`{ path, Component, handle: { name: "ProductForm", allowAnonymous?, permissions?, policy? } }`. Use
`entityRoutes(config, { Overview, Details?, Fiche?, Form }, access?)` for a slice: it names `${key}Overview`,
`${key}Details`, `${key}Fiche`, `${key}Form` as the Vue `createRoutes()` does. Navigate by name with
`useNavigateByName()({ name, params, search, hash })`; build a URL with `regira.pathByName(…)`. The guard sends a
signed-in user the route refuses to the route named `forbidden` (`auth.forbiddenRoute`), so the app needs one, marked
`allowAnonymous`. A name is read from the route's own `handle`, never from what `lazy` returns: a code-split page
keeps `handle` on the route and lazy-loads its `Component`.

## Hooks hand back snapshots

- A hook creates its controller on the **first render** and keeps it: change the `service` or `searchObject` given to
  it later and nothing happens. Remount (a `key`) to start over.
- Values are plain (`view.items`, `view.isLoading`, `view.hasMore`, `form.feedback.isPending`); writes are setters
  (`view.setSearchObject(so)`, `form.setItem(x)`); actions keep one identity across renders.
- Events are callback props: `onSave`, `onRemove`, `onRestore`, `onCancel`, `onChangeState`, and `onChange` for
  Vue's `update:modelValue`. A form is driven by `value` (its owner's item): a new `value` hands it another item.
- `view.controller` is the core controller; `useRouteOverview({ ...view.controller, handler: () => view.searchHandler() })`
  binds its boxes to the URL.

## Filters

`useFilter({ searchObject: view.searchObject, Constructor?, onChange: view.setSearchObject, onFilter: () =>
updateOverviewRoute(true) })` — `view.searchHandler(true)` in `onFilter` for a view without the URL. `filterIsActive`
is a boolean: a key a new `Constructor` (default `DefaultSearchObject`) has holds a value other than `null`,
`undefined` or `[]`. `handleUpdate` calls `onChange` with a shallow copy, `handleReset` with every key `undefined`,
each then `onFilter`; `handleFilter` calls `onFilter` alone; `handleToggle` calls `onToggleAdv`. Run the search from
the view in `onFilter`, not from its argument: the handlers read the latest committed render's `searchObject`, while
`setSearchObject` has already assigned the view's box.

## A form in a modal

`useModalForm({ service, value, itemDefaults, closeOnSave, closeOnCancel, closeOnDelete, feedback?, on… })` is Vue's
`useModal`: `open()` makes a new item from `itemDefaults` when `value` is empty, or fetches the saved one again
(archived included). `open(item)` opens that item instead — use it when a handler picks the row and opens it in one go,
because `value` is read from the latest committed render; call it as `() => modal.open(row)`, never `onClick:
modal.open` (it would open the click event); a function `itemDefaults` finishes the item after the fetch instead. A failed fetch goes to
`feedback` (the app's by default) and leaves the modal shut. Wire the hosted form's `onSave` / `onRemove` / `onCancel`
to `modal.handleSave` / `handleRemove` / `handleCancel`; they call `onSave` + `onChange`, `onRemove`, `onCancel` and
close per the `closeOn…` flags (a cancel without `closeOnCancel` calls nothing). `onOpen(item, setItem)` runs after
each open. Render the dialog yourself from `modal.isOpen` and `modal.item` — there is no modal component — and give the hosted
`useForm` `isPopup: true`, or saving a new item navigates the page to it.

`useOwnedModal(Entity, { value, itemDefaults, onChange, onSave, onCancel })` edits a copy of an item its owner keeps
(no server call): `handleOpen`, `handleCancel`, `handleSubmit` (`isNew` when `id == 0`).

## Screen and paging

`useScreen()` returns `{ size, screen }` for this render: `screen.isSmall` … `isExtraExtraLarge`, `layout` (`"xs"` …
`"xxl"`), `isSize(name)`. Every component shares one window size with a single debounced (250 ms) resize listener, which
the last reader to unmount removes. Override a breakpoint by assigning `SCREEN_SIZES.sm = 600` before the first render
(Vue's screen plugin `sizes` option does the same to the same object).

`usePaging({ pagingInfo: view.pagingInfo, count: view.itemsCount ?? 0, maxPages?, defaultPageSize?, onChange })` returns the page
buttons (`pages`, `page`, `totalPages`, `firstPage`, `lastPage`), `visibleMaxPages` (`maxPages`, default 9, halved below
the sm breakpoint and following the viewport), `pagedHref(p)` — the current location with `page=p` (page 1 drops it,
the rest of the query stays, the hash goes; a bare `?flag` is written `flag=`) — and `handleChangePage(p)`, which calls `onChange` once with `{ ...pagingInfo, page: p }`.
A `pageSize` that is not a number counts as `defaultPageSize` — pass the one the search view uses — or 10 when left out.
Wire `onChange` to `view.setPagingInfo` and then search: `updateOverviewRoute()` on a page with its search in the URL,
or `view.searchHandler()`. It needs a router above it (it reads `useLocation`), and renders no buttons: the app does.

## Edit entities in place

`form.update((item) => (item.title = value))` (also on `useModalForm` and `useOwnedModal`) and the `update` from
`usePooledEntity` edit the entity itself and
re-render what shows it. **Never** `setItem({ ...item, title })` and never copy an entity into `useState`: a spread
drops the class (`$id`, `$title`, getters stop answering; `requireId` throws) and a copy leaves the pool.

## Fetching

`useSearchView` / `useListView` fetch nothing on mount. Start the first fetch with `useRouteOverview` (search in the
URL) or `useOnAuthenticated(() => view.searchHandler())` — not both, and not an extra `useEffect` beside them.
`useDetails` loads on mount and when `:id` moves on the same page. Under StrictMode a hand-written `useEffect` fetch
runs twice in development; "newest wins" keeps the result right.

## Pool

`defineEntityStore<T>(type)` returns a function that makes the type's pooled store on first use from the service the
IoC container holds under `type`. `usePooledEntity(store, item)` returns `[entity, update]`; only the components that
show that entity re-render on its edits. A new entity (no id) is not pooled: the component keeps the first one it was
given while the id stays the same, and its `update` re-renders that component alone. To start over on another new
item, or to show the same id from another store, remount the component with a `key`.

`preload([Country, Currency], { cache? })` lists every row of each type into the pool (`defaultPoolCache` unless
`cache` says otherwise), with the container's service under the type's name, so `defineEntityStore(type)()` and
`usePooledEntity` read them without a fetch; the types survive the pool's cleanup. `whenPreloaded()` settles with one
`PromiseSettledResult` per type of the latest batch, a failed list included. One preloader per app; each `preload`
replaces the previous batch. Plain functions — call them from `regira.onAuthenticated`, an effect or a loader, never
in a render. `createRegira` has no `preload` option and `regira.ready` does not wait for it.

## A headless autocomplete

`useAutocomplete({ value, data | search, idSelector?, displayItemFormatter?, maxResults?, debounceTime?, autoSelect?,
confirmSelection? }, { onChange, onIdChange, onSelect, onQInput })` is the Vue `Autocomplete`'s logic without the
component. Vue's events map explicitly: `update:modelValue` → `onChange`, `update:idValue` → `onIdChange`, `select` →
`onSelect`, `qInput` → `onQInput`. The owner holds the selection as `value`; after a select the text is the owner's
`value` once it arrives (an owner that keeps none gets an empty input). Render it yourself:

- the input: `ref={ac.inputRef}`, `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded={ac.isOpen}`,
  `aria-controls={ac.listboxId}`, `aria-activedescendant` = `ac.optionId(ac.selectedIndex)` while open with
  `selectedIndex >= 0`; `value={ac.q}` and `onChange={(e) => ac.handleInput(e.target.value)}` — pass the typed text,
  don't read it back from a render. Keys: ArrowDown/ArrowUp → `moveSelection(±1)`, Enter →
  `preventDefault()` + `handleSelect(ac.selectedItem, ac.selectedIndex)`, Escape → `handleEscape(e)`.
- the panel: `ref={ac.resultRef}`, `style={ac.resultStyle}`, portalled to `document.body` (`createPortal`); inside it a
  `role="listbox"` with `id={ac.listboxId}`, each result `role="option"`, `id={ac.optionId(i)}`,
  `aria-selected={i == ac.selectedIndex}`, `onClick={() => ac.handleSelect(item, i)}`.
- a click outside the control and the panel → `ac.closeGently()` (a `pointerdown` listener on `document`).

Only the newest search shows: `debounceTime` collapses the keystrokes inside it into one search, a search that answers
after a newer one has started changes neither `items` nor `isLoading`, and closing the panel (Escape, a selection, a
click outside) drops the search in flight the same way — don't add a guard of your own. Unmounting, or an
`<Activity>` hiding the control, closes the panel and drops the search; shown again, it keeps what was typed.

Never position the panel yourself: `resultStyle` keeps it beside the control (its `.input-group`), inside the viewport,
flipped to the side with room, and follows the control while open. There is no `Autocomplete` component, skin or
`InputSelector` in React.

## What does not exist in React

The UI kit — the modal dialog (`useModalForm` holds its logic; the app renders the dialog), the paging components
(`usePaging` holds their logic; the app renders the buttons), the `Autocomplete` component (`useAutocomplete` holds
its logic; the app renders it), tabs, the screen plugin's `$screen` —
the tree, lean views, the scaffold and the skins; `overviewUrl` and `hasFiche` on details. Say so rather than inventing a React equivalent.
