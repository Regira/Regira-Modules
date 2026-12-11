# Shared scenarios

The logic of the Vue composables lives in `src/core` as framework-free controllers (`createFeedback`,
`createSearchView`, `createPoolHandler`, `createDetails`, `createForm`, `createModalForm`, `createPreloader`, …), and
the Vue composables and the React hooks are thin wrappers over them. A scenario here is written once and runs on
every layer that wraps a controller, so the layers cannot drift apart.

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

A driver reads values; it cannot see whether a view would update. That is the framework's own, and the lifecycle
scenarios render what the details page, the route overview and a collection editor show, so a wrapper that stopped
reacting there fails them too.

React's own, under `__tests__/react`:

- StrictMode's double mount, which components an edit re-renders, what unmounting stops, and the wiring
  `createRegira` and `start` do;
- `autocomplete.test.js`: the refs, the portal, the per-frame follow and what stops it;
- `screen-paging.test.js`: which components a resize re-renders, the one window listener, and the hrefs React Router
  builds.

Vue's own, under `__tests__/vue`:

- `box.test.js`: `vueBox` holds to what `ref()` does;
- `entities/overview-reactivity.test.js`: the overview's state, its `hasMore` and its feedback react;
- `lang/lang-reactivity.test.js`: a language switch re-renders;
- `auth/store-reactivity.test.js`: what reads the auth store updates, and what pinia makes of its members;
- `ui/paging.test.js`: the paging budget and the screen follow a resize;
- `online/online-checker.test.js`: the online ref is reactive.

## What lives where

- `__tests__/contract`: the behaviour of a controller in `src/core`, once, on every layer that wraps it.
- `__tests__/core`, `utilities`, `treelist`, `events`: logic that needs no framework.
- `__tests__/vue` and `__tests__/template`: Vue itself — rendering, SSR, plugins, `globalProperties`, the `_template`
  components and the scaffold's output.
- `__tests__/react`: React itself, as above.
- `__tests__/packaging`: the package as it ships.
