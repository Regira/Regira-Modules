# A React layer over `@regira/modules/core`

As of 2026-12-08. Sources: the `Regira-Modules` repository, branch `main` at `4a26ae6` (release 6.6.3): `src/core`,
`src/vue`, `__tests__/contract`, `__tests__/packaging`, `__tests__/fixtures`, `.github/workflows` and `package.json`.
React and React Router behaviour is taken from their documented APIs and was not measured here.

**Status: approved; the groundwork shipped in 6.6.2. What remains is the React layer itself. Two decisions are open
(see *Decisions*). An Angular layer is out of scope; the design leaves room for one without changing the core.**

## Recommendation

Add `src/react/`, published as `@regira/modules/react` and marked experimental: hooks and a provider that wrap the
framework-free controllers in `src/core` the way the `vue/*` composables already do. Share the logic, not the
components. No React UI kit, scaffold or full guide set (see *Out of scope*).

The controllers carry the "newest request wins" guards, the mapping of 400, 404 and 409 answers to feedback and the
order in which a stored token is restored. A React port would need every fix made twice; wrapping the same controllers,
under the same shared scenarios, keeps the two layers from drifting.

## What exists

| What | Where |
|---|---|
| The core entry | `@regira/modules/core` (`src/core/index.ts`): the entity model and `EntityServiceBase`, navigation, http, the service container, formatters, `AuthService` and the token managers, `translate`/`formatText`, and the error mapping (`toFeedbackError`, `fieldMessages`, `setErrorTranslator`) |
| The controllers | In `src/core`, **not yet exported** from `./core`: `createFeedback`; `createOverviewCore`, `createSearchView`, `createListView`, `createRouteOverview` (with `toRouteValue`, `isNewQuery`); `PoolCache`, `PoolService`, `createPoolHandler`; `createDetails` (with `isOtherItem`); `createForm`; `createOwnedCollection`, `createListInput`, `createListItemInput`; `createLangState`; `createAuth`, `createAuthState`, `createOnAuthenticated`, `routeAllows`, `addBearerHeader`, `autoLogoutOnFailedRequest`, and the login and password forms |
| The box | `src/core/box.ts`: `Box<T> = { value: T }` and `BoxFactory`. The Vue layer passes `vueBox` |
| The Vue layer | Thin wrappers (AGENTS.md §4). It keeps what reads vue-router's shape (`overviewUrl`, `isForm`, `isFiche`, `hasFiche`, the route a form replaces `/new` with), the watchers, the lang plugin's message loader, the auth plugin's install order (token restored, then guard, then interceptor), the token revalidation timer, the guard's registration, `$auth`, and `store.$patch` behind `requireAuth()` |
| Shared scenarios | `__tests__/contract/`: a `core` and a `vue` driver, a scenario file per controller, and `lifecycle.test.js` (Vue driver only). The README there describes the drivers |
| React spike | `__tests__/contract/react-spike.test.js`: a throwaway notifying box and hooks over `createSearchView` and the pool, passing under StrictMode with two components sharing one pooled entity. The box needed no change |
| Packaging guards | `__tests__/packaging/boundaries.test.js` (`src/core` imports no framework; no entry but `./react` loads React; `./core` declares nothing from a framework) and `exports.test.js` (every entry's exports snapshotted) |
| Consumer fixture | `__tests__/fixtures/consumer-no-vue`, run by `npm run test:consumers` from the packed tarball |
| CI | `test.yml` runs types, build, tests and consumers on every push and pull request |
| Peers | `vue`, `vue-router` and `pinia` are optional peers. `react` and `react-dom` `^19.3.1` are dev dependencies only, for the spike |

## Design

### The core's rules

The React layer relies on these; the Vue layer already follows them.

1. **No framework imports** in `src/core`, not even as a type.
2. **State lives in boxes.** A controller that keeps state takes `box: BoxFactory`.
3. **Assign, never edit in place**, so a box only has to notice assignments.
4. **No lifecycle, no router, no watchers.** A controller exposes a method per outside event (`load()`, `mount()`,
   `onModelValueChange(value)`) and takes the route or owner as plain values and callbacks (`routeId()`, `query()`,
   `navigate(query)`, `modelValue()`, `update(value)`, `navigateAfterInsert(saved)`).
5. **Factories, not reactive singletons.** Each layer creates its own app-wide instances (pool cache, lang state, auth
   state); only plain singletons (the default `ServiceProvider`, the registered error translator) live in the core.
6. **Derived values are functions** over boxes. Vue wraps them in `computed()`; React calls them during render.
7. **Compare entities by `$id`**, since a Vue box hands back a proxy and a React box the object itself.
8. **Feedback goes to a sink** with `pending`, `success`, `fail` and `reset`.

### The React layer

- **No JSX in the library.** Hooks and `RegiraProvider` are `.ts` files that call `createElement`, so the build keeps
  one JSX setting (`jsx: preserve`, for Vue) and `vue-tsc` emits the React declarations with the rest.
- **A box that notifies**, as in the spike: assigning bumps a version that the hook reads with `useSyncExternalStore`.
  Editing an entity's field in place, as a form input does, goes through an `update(item => …)` the hook returns,
  which re-assigns the box.
- **`RegiraProvider`** holds the language, auth and app-wide feedback. Services come from the existing IoC container.
- **Hooks mirror the composables.** Events become callback props: `onSave`, `onRemove`, and `onChange` for
  `update:modelValue`.
- **React Router glue.** `entityRoutes(config, components)` gives each route a `handle` with the name the Vue
  `createRoutes()` uses (`${key}Overview`, `${key}Details`, `${key}Fiche`, `${key}Form`) and its auth meta.
  `useNavigateByName()` resolves those names; a guard reads the matched handles with `useMatches()` and checks them
  with `routeAllows`. This needs React Router's data router.
- **Entity stores** are module-level objects resolved lazily from the IoC container, in place of Pinia's `defineStore`.

### Points the layer has to settle

These surfaced while the controllers moved into the core:

- **The pool's `get` creates a box when the entity is not cached.** Called during render, that is a side effect; the
  hooks look up in render and add in an effect.
- **`clientApp` lives in the service options, outside any box**, so `setClientApp` notifies nothing. Vue's `customRef`
  triggers for itself; the React layer needs its own notification.
- **`createListItemInput`'s `handleRemove` toggles `_deleted` in place** and assigns nothing, as a v-model edit does. A
  React box sees no assignment. Either the hook re-assigns through `update`, or the controller assigns.
- **Late answers after unmount.** A load still writes into the unmounted view's boxes; a details page with an
  app-wide feedback reports a late failure under the id of whatever route the user is on by then; and a form whose
  insert answers after the user left still navigates them (`toSavedRoute` swaps the saved id into the current route).
  Stopping that takes a `dispose()` that each layer calls on unmount. It changes what a Vue app sees, so it ships in
  the same release as the React layer, with a changelog note.
- **How much auth wiring the provider shares** with the Vue plugin: the install order, the revalidation timer and the
  guard. Whatever moves into the core keeps its tests under `__tests__/vue/auth` passing.
- **What `./core` exports.** The controllers, `AuthData` and `maskAxiosError` stay unexported until their shape is
  final. The React layer imports them through the source tree; once it is built, decide which become public in
  `./core` (and so appear in its export snapshot and guides).

### Packaging

One package, with a new `./react` entry in `exports` and `typesVersions`. `react`, `react-dom` and `react-router`
become optional peers in `peerDependenciesMeta`, as the Vue packages already are.

## Catching mismatches

| Layer | Catches |
|---|---|
| The `react` driver in `__tests__/contract/drivers.js` | behaviour drifting between the layers, including the order of recorded events |
| `lifecycle.test.js` on the `react` driver | StrictMode's double mount, unmounting mid-request, two views on one pooled entity, an entity keeping its class after form edits, two appends in one tick |
| A new boundary rule: `./react` loads no Vue | the React layer, or a shared chunk, pulling in Vue |
| The consumer fixture importing the hooks | broken `exports`, `typesVersions` or peers |
| The export snapshot | an accidental change to any `vue/*` or `./core` export |

The React driver mounts a real component under a memory router, wraps each `call` in `act()`, and reads the latest
render. A scenario file adds `react` to its `runOn` list once that module's hook exists.

## Dependencies

- **`react`, `react-dom`** (version floor per decision 2) and **`react-router`** (decision 1): optional peers, and dev
  dependencies for the tests.
- **Dev only:** `@types/react`, `@testing-library/react`, and `@vitejs/plugin-react` if the React tests use JSX.

## Decisions

1. **The React router: React Router or TanStack Router?** React Router is the most used; a route's `handle` carries the
   name and meta, and `useMatches` reads them back. TanStack Router has typed routes but is further from the
   named-route model the slices use. Recommendation: React Router.
2. **The lowest React version: 18 or 19?** `useSyncExternalStore` exists from 18; supporting both doubles the React
   runs of the shared scenarios. Recommendation: 19 only, unless a known consumer app is on 18.

## Steps

1. **Tooling.** The Vite entry, `exports` and `typesVersions` for `./react`; the peers and dev dependencies above.
2. **The React driver.** Add `react` to `drivers.js`, with mounting under a memory router, and run it on the
   feedback, overview and pool scenarios against hooks ported from the spike. Remove `react-spike.test.js`.
3. **The remaining hooks**, each with its scenarios on the `react` driver: lang, route overview, details, form, owned
   collections and list input, auth (with the guard over `routeAllows`). Settle the points above as each module comes
   up.
4. **`RegiraProvider`, the entity stores and the React Router glue.**
5. **`dispose()`** on the controllers that answer late, called on unmount by both layers; the lifecycle scenarios pin
   it on both drivers.
6. **The lifecycle scenarios** on the `react` driver.
7. **Packaging guards.** The boundary rule for `./react`; a second consumer fixture, or an extension of
   `consumer-no-vue`, that imports the hooks and builds a hand-written overview and form.
8. **Docs and release.** `src/react/README.md` and its `ai/` set (instructions and signatures, marked experimental),
   MCP id `regira_modules.react`; the root `README.md` index; a `react` entry in `MODULES` in
   `docs/sync-modules.mjs` (AGENTS.md §5). CHANGELOG bullets (the React layer; `dispose()` for Vue apps); minor
   version.

Done when every shared scenario runs on the `core`, `vue` and `react` drivers and the fixture builds.

## Out of scope

- **A React UI kit, ejectable React skins, a React scaffold and a full React guide set.** The scaffold and skins are
  generated from the Vue guides and components (`scripts/build-entity-template.mjs`, `scripts/build-ui-template.mjs`).
  Matching them is a separate proposal, if a React app needs it.
- **The modal form, the tree, the lean views, and the paging, autocomplete, tabs and screen logic.** They serve the
  Vue UI kit and stay in `src/vue`.
- **An Angular layer.** A third set of wrappers (a box backed by an Angular signal, Angular Router glue) that needs no
  change to the core.

## Considered and left out

- **A separate React port.** Every fix would be made twice, and nothing would show the copies drifting apart.
- **`@vue/reactivity` as the box.** Vue pins its copy exactly, so an app can end up with two copies and silently lose
  reactivity; React would still need a bridge to Vue's deep proxies.
- **A router interface in the core.** Plain route values and callbacks cover what the controllers need.
- **MobX or Valtio.** Either would put a second reactivity system into every Vue app.
- **Separate npm packages.** `publish-npm.yml` publishes one package, and its guards assume it.

## Risks

- **React rendering.** StrictMode mounts twice in development, so fetches run twice there; the newest-wins guards keep
  the final state right. A box re-renders the whole component that reads it, which suits a form or a page of rows.
- **The pool under React.** A component that copies an entity into `useState` drops out of the pool without an error.
  The React guide says so, and the class-survival scenario guards it.
- **`dispose()` changes the Vue layer.** A late answer stops writing and navigating after unmount; an app that relied
  on that sees a difference. The changelog note and the lifecycle scenarios cover it.
- **The MCP's type index.** The React declarations will re-export from `dist/core/**`, as most `vue/*` declarations
  already do. Before release, confirm with `get_type` that the knowledge builder follows those re-exports.
- **Two guide sets.** Under AGENTS.md §1, a change to a controller's behaviour may need both the Vue and the React
  guide updated. The React guide covers the hooks only, which keeps that text short.
