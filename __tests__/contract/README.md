# Shared scenarios

The logic of the Vue composables lives in `src/core` as framework-free controllers (`createFeedback`,
`createSearchView`, `createPoolHandler`, `createDetails`, `createForm`, `createModalForm`, `createPreloader`, …), and the Vue composables
and the React hooks are thin wrappers over them. A scenario here is written once and runs on every layer that wraps a
controller, so the layers cannot drift apart.

## Layout

| File                         | What                                                                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `drivers.js`                 | the drivers, and `runOn(drivers, title, define)`                                                                                               |
| `mount.js`                   | the Vue driver's mounting: each view under a memory router, as an app mounts it                                                                |
| `react-driver.js`            | the React driver: each hook in a component under a `RegiraProvider` and a memory data router                                                   |
| `services.js`                | fake entity services: `deferredService`, `pagedService`, `heldService`                                                                         |
| `feedback.test.js`           | `createFeedback` / `useFeedback`                                                                                                               |
| `feedback-texts.test.js`     | the entity views' own feedback texts: the keys an app translates, and that they pass through the translator                                    |
| `overview.test.js`           | `createOverviewCore`, `createSearchView`, `createListView` / their `use…` composables                                                          |
| `search-view-append.test.js` | the search view's append mode                                                                                                                  |
| `route-overview.test.js`     | `createRouteOverview` / `useRouteOverview`: the search in the URL                                                                              |
| `details.test.js`            | `createDetails` / `useDetails`                                                                                                                 |
| `form.test.js`               | `createForm` / `useForm`                                                                                                                       |
| `filter.test.js`             | `isFilterActive`, `createFilter` / `useFilter`                                                                                                 |
| `modal-form.test.js`         | `createModalForm`, `createOwnedModal` / `useModal`, `useOwnedModal` (Vue) and `useModalForm`, `useOwnedModal` (React)                          |
| `paging.test.js`             | `pageWindow`, `visibleMaxPages` / `usePaging`                                                                                                  |
| `screen.test.js`             | `screenOf`, `getWindowSize`, the shared window size / `useScreen`                                                                              |
| `collections.test.js`        | `createOwnedCollection`, `createListInput`, `createListItemInput` / their `use…` composables                                                   |
| `pool.test.js`               | `createPoolHandler` and `PoolCache` / `usePooling`                                                                                             |
| `preload.test.js`            | `createPreloader` / `usePreloader` (Vue) and `preload`, `whenPreloaded` (React)                                                                |
| `describers.test.js`         | the registry of entity types, and the default namespace both layers share                                                                      |
| `lang.test.js`               | `createLangState` / `useLang`                                                                                                                  |
| `autocomplete.test.js`       | `createAutocomplete` / `useAutocomplete` (Vue and React): the selection, the search, `qInput`, the keyboard, closing; on fake timers           |
| `auth.test.js`               | `createAuthState`, `createOnAuthenticated`, `routeAllows`, the login and password forms / the auth store and their `use…` composables          |
| `details-route.test.js`      | the details page's route-naming rules (`isFormName`, `overviewNameOf`, `isOverviewPath`, …) / `useDetails` (Vue) and `useDetailsRoute` (React) |
| `online.test.js`             | the shared online source (`sharedOnline`) / `useOnlineChecker` (Vue) and `useOnline` (React)                                                   |
| `lifecycle.test.js`          | what a mounted view does over its life, on the framework drivers                                                                               |
| `drivers.test.js`            | the core driver's own guard                                                                                                                    |

## Drivers

A scenario gets a driver and builds a controller through it: `driver.searchView(input)`, `driver.feedback(input)`,
`driver.pool({ service, type })`, … and reaches the controller's own state only through the view it gets back:

- `view.read("items")`, `view.read("feedback.status")`: a state value, unwrapped. A derived value, such as
  `hasMore`, reads the same on every driver: the core's is a function, Vue's a `computed`.
- `view.write("searchObject", value)`: assigns a state value, as a filter does.
- `view.call("searchHandler", true)`: an action; it returns what the action returns.
- `driver.settle(...promises)`: waits for the actions' promises.

An action that returns a box, as the pool's `get` and `fromCache` do, hands the scenario that box. The scenario
reads its `value`, which a box and a ref both have. A writable derived value, such as a collection's `items`, is
written through the controller's setter (`setItems`) on the core driver and through the writable `computed` on Vue's.

What a view gets from outside, each driver plays the way its layer does. A details page and a route overview get a
route: the Vue driver mounts them under a memory router, the core driver keeps the route itself and runs the core's
`isOtherItem` / `isNewQuery` on each navigation, as a framework layer's watcher does. A collection editor gets an
owner: the owner's prop catches up with what the editor handed it only on the owner's next render (`settle`), a parent
bound with v-model on Vue's, a small owner object on the core's. `onAuthenticated` gets a watcher: Vue's own on the Vue
driver, and on the core driver a small one that reads the signal again after each write to a box. An autocomplete
gets an owner's `modelValue` and sends `qInput` from a watcher: `setProps` hands it a new value, which the core driver
passes to `syncModelValue`, and its core driver reads `q` again after each write to a box (`syncQ`). Its Vue boxes are
plain refs, as `useAutocomplete` kept them, not `vueBox`.

| Driver  | Builds                                             | Boxes                                                                                                                                                                                             |
| ------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core`  | the controller, from `src/core`                    | `frozenBox`: an array, or an object that is not a row (any object with an `$id` or an `id`, such as an entity or a bare `{ id: 0 }` add-row), is frozen when assigned, so an in-place edit throws |
| `vue`   | the composable, from `src/vue`, as an app does     | the composable's refs: `vueBox`, a deep ref that keeps the rows behind an array raw                                                                                                               |
| `react` | the hook, from `src/react`, in a mounted component | the hook's store: boxes that bump a version `useSyncExternalStore` reads; a read takes the component's latest render, flushing what React has pending                                             |

`runOn(["core", "vue", "react"], title, (driver) => { … })` lists the drivers a scenario runs on. A scenario about an
input only one layer takes, such as the core's `feedback` sink, lists that one.

A React hook hands back a snapshot rather than refs, so the React driver's `read` takes the component's latest
render, `write` calls the snapshot's setter (`setSearchObject`), and `call` its action. What the other drivers play
from outside, it plays as an app does: a route is a memory data router, an owner's collection a value the editor
reads, which catches up on React's next render, and a form's events are its callback props, recorded under the Vue
names (`onChange` as `update:modelValue`). A page's `settle` waits for the renders and effects a navigation starts.

A driver reads values; it cannot see whether a view would update. That is the framework's own. React's is under
`__tests__/react`: StrictMode's double mount, which components an edit re-renders, what unmounting stops, and the
wiring `createRegira` and `start` do, and in `autocomplete.test.js` the refs, the portal, the per-frame follow and
what stops it; `screen-paging.test.js` holds which components a resize re-renders, the one
window listener and its removal, and the hrefs React Router builds. Vue's stays under `__tests__/vue`: `box.test.js` holds `vueBox` to what `ref()` does, `entities/overview-reactivity.test.js` checks
that the overview's state, its `hasMore` and its feedback react, and `lang/lang-reactivity.test.js` that a language
switch re-renders, and `auth/store-reactivity.test.js` that what reads the auth store updates, and what pinia makes of
its members, `ui/paging.test.js` that the paging budget and the screen follow a resize, and
`online/online-checker.test.js` that the online ref is reactive. The lifecycle scenarios render what the details page, the route overview and a collection editor
show, so a wrapper that stopped reacting there fails them too.

## Where every existing test belongs

**logic** needs no Vue and runs against the core only; **scenario** is composable behaviour, a shared scenario
here once the module's logic lives in the core; **vue-only** is
about Vue itself (rendering, SSR, plugins, `globalProperties`, `_template` components, scaffold output) and stays;
**packaging** reads the package as it ships and stays.

| File                                            | Tests | Group     | Module            | Status                                                                                                                                                                  |
| ----------------------------------------------- | ----- | --------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/error-translator.test.js`                 | 3     | logic     |                   | stays                                                                                                                                                                   |
| `core/window-size-source.test.js`               | 11    | logic     |                   | stays: the shared source's listener and debounce, each test on a fresh module                                                                                           |
| `events/event-handler.test.js`                  | 4     | logic     |                   | stays                                                                                                                                                                   |
| `packaging/boundaries.test.js`                  | 7     | packaging |                   | stays: reads `src/core` and the built `dist/`                                                                                                                           |
| `packaging/exports.test.js`                     | 2     | packaging |                   | stays: snapshots every entry of the built `dist/` (one test per entry)                                                                                                  |
| `template/can-write.test.js`                    | 3     | vue-only  |                   | stays                                                                                                                                                                   |
| `template/details-reload.test.js`               | 2     | vue-only  |                   | stays                                                                                                                                                                   |
| `template/entity-attachments.test.js`           | 10    | vue-only  |                   | stays                                                                                                                                                                   |
| `template/input-selector.test.js`               | 15    | vue-only  |                   | stays                                                                                                                                                                   |
| `template/scaffold.test.js`                     | 88    | vue-only  |                   | stays                                                                                                                                                                   |
| `template/selector-dropdown.test.js`            | 1     | vue-only  |                   | stays                                                                                                                                                                   |
| `treelist/tree-list.test.js`                    | 11    | logic     |                   | stays                                                                                                                                                                   |
| `utilities/*.test.js` (6 files)                 | 114   | logic     |                   | stays                                                                                                                                                                   |
| `vue/auth/client-app.test.js`                   | 12    | mixed     | auth              | 2 scenario (`setClientApp`) ported to `auth.test.js`; 8 logic and 2 vue-only stay                                                                                       |
| `vue/auth/error-logging.test.js`                | 24    | mixed     | auth              | `useChangePasswordForm`'s log ported to `auth.test.js`; 23 logic stay                                                                                                   |
| `vue/auth/form-labels.test.js`                  | 6     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/auth/global-is-required.test.js`           | 1     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/auth/jwt-decode.test.js`                   | 3     | logic     |                   | stays                                                                                                                                                                   |
| `vue/auth/login-form.test.js`                   | 5     | scenario  | auth              | ported to `auth.test.js`                                                                                                                                                |
| `vue/auth/modal-close.test.js`                  | 4     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/auth/on-authenticated.test.js`             | 20    | mixed     | auth              | 10 scenario (`onAuthenticated`, auth disabled) ported to `auth.test.js`; the vue-only rest (store resolution, pinia hooks) stays                                        |
| `vue/auth/rehydration-ordering.test.js`         | 3     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/auth/revalidation-timer.test.js`           | 5     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/auth/roles.test.js`                        | 11    | mixed     | auth              | the store's `hasRole` ported to `auth.test.js`; 10 logic stay                                                                                                           |
| `vue/auth/route-allows.test.js`                 | 8     | vue-only  |                   | stays: `to.meta` and the guard, which only vue-router has                                                                                                               |
| `vue/auth/route-guard-first-navigation.test.js` | 3     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/auth/route-guard-identity-change.test.js`  | 3     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/auth/store-reactivity.test.js`             | 6     | vue-only  | auth              | stays: what the drivers cannot see                                                                                                                                      |
| `vue/auth/token-exposure.test.js`               | 6     | mixed     |                   | 4 logic and 2 vue-only stay                                                                                                                                             |
| `vue/auth/validate-token.test.js`               | 3     | logic     |                   | stays                                                                                                                                                                   |
| `vue/box.test.js`                               | 12    | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/entities/archived-query.test.js`           | 8     | logic     |                   | stays                                                                                                                                                                   |
| `vue/entities/details-route.test.js`            | 2     | vue-only  | details route     | stays: the way back through vue-router's `history.state.back`; the naming rules are `details-route.test.js`                                                             |
| `vue/entities/details-feedback.test.js`         | 7     | scenario  | details           | ported to `details.test.js`                                                                                                                                             |
| `vue/entities/form-failures.test.js`            | 42    | mixed     | form              | 19 scenario ported to `form.test.js`; the 23 `toFeedbackError` logic tests are `vue/ui/feedback-errors.test.js`                                                         |
| `vue/entities/form-insert-route.test.js`        | 3     | mixed     | form              | a popup or an update staying put ported to `form.test.js`; 2 vue-only (the route vue-router builds) stay                                                                |
| `vue/entities/filter.test.js`                   | 3     | scenario  | filter            | ported to `filter.test.js`                                                                                                                                              |
| `vue/entities/form-readonly.test.js`            | 2     | scenario  | form              | ported to `form.test.js`                                                                                                                                                |
| `vue/entities/input-selector-inline.test.js`    | 8     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/entities/lift-dates.test.js`               | 6     | logic     |                   | stays                                                                                                                                                                   |
| `vue/entities/navigation.test.js`               | 3     | logic     |                   | stays                                                                                                                                                                   |
| `vue/entities/overview-fetching.test.js`        | 22    | scenario  | overview          | ported to `overview.test.js`                                                                                                                                            |
| `vue/entities/overview-reactivity.test.js`      | 8     | vue-only  | overview          | stays: what the drivers cannot see                                                                                                                                      |
| `vue/entities/owned-collection.test.js`         | 10    | scenario  | owned collections | ported to `collections.test.js`; its same-tick appends are a lifecycle scenario too                                                                                     |
| `vue/entities/patch.test.js`                    | 3     | mixed     | pool              | the pool write ported to `pool.test.js`; 2 logic stay                                                                                                                   |
| `vue/entities/route-overview.test.js`           | 6     | scenario  | route-overview    | ported to `route-overview.test.js`                                                                                                                                      |
| `vue/entities/save-dispatch.test.js`            | 9     | logic     |                   | stays                                                                                                                                                                   |
| `vue/entities/search-view-append.test.js`       | 12    | scenario  | overview          | ported to `search-view-append.test.js`                                                                                                                                  |
| `vue/entities/tree.test.js`                     | 2     | vue-only  |                   | stays: the tree is out of scope and stays in `src/vue`                                                                                                                  |
| `vue/formatters.test.js`                        | 16    | logic     |                   | stays                                                                                                                                                                   |
| `vue/global-registration.test.js`               | 2     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/http/axios-blob-error.test.js`             | 2     | logic     |                   | stays                                                                                                                                                                   |
| `vue/http/query-date.test.js`                   | 7     | logic     |                   | stays                                                                                                                                                                   |
| `vue/lang/format-text.test.js`                  | 4     | logic     |                   | stays; the lang scenarios are `lang.test.js`                                                                                                                            |
| `vue/lang/lang-reactivity.test.js`              | 2     | vue-only  | lang              | stays: what the drivers cannot see                                                                                                                                      |
| `vue/online/online-checker.test.js`             | 4     | mixed     | online            | the browser's events and a navigator without `onLine` ported to `online.test.js`; 4 vue-only stay (lazy wiring, one ref, the plugin, the ref following the core source) |
| `vue/ui/app-feedback.test.js`                   | 3     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/ui/autocomplete.test.js`                   | 57    | mixed     | autocomplete      | 19 scenario ported to `autocomplete.test.js`; 11 geometry tests are logic in `core/autocomplete-placement.test.js`; 27 DOM stay                                         |
| `vue/ui/confirm-button.test.js`                 | 6     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/ui/date-input.test.js`                     | 4     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/ui/default-modal-ssr.test.js`              | 1     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/ui/default-modal.test.js`                  | 6     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/ui/error-summary.test.js`                  | 8     | vue-only  |                   | stays (one `fieldLabel` case is logic)                                                                                                                                  |
| `vue/ui/feedback.test.js`                       | 13    | mixed     | feedback          | 7 scenario ported to `feedback.test.js`; 3 `fieldMessages` logic and 3 reactivity tests stay                                                                            |
| `vue/ui/feedback-errors.test.js`                | 23    | logic     |                   | stays                                                                                                                                                                   |
| `vue/ui/form-buttons-row.test.js`               | 4     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/ui/icon-keys-doc.test.js`                  | 1     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/ui/loading.test.js`                        | 4     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/ui/nullable-checkbox.test.js`              | 8     | vue-only  |                   | stays                                                                                                                                                                   |
| `vue/ui/paging.test.js`                         | 7     | mixed     | paging, screen    | the window maths ported to `paging.test.js`, the no-window size to `screen.test.js`; Vue's own rest stays                                                               |
| `vue/ui/tab-container.test.js`                  | 12    | vue-only  |                   | stays                                                                                                                                                                   |

Counts are `test(` declarations; a `test.each` or a loop runs more. Paths are under `__tests__/`.
