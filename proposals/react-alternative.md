# A React alternative to the Vue modules

As of 2026-10-28. Sources: the `Regira-Modules` repository, branch `wip` at `b7fd6fb` (release 6.6.1): `src/`, `_template/`, `scripts/`, `__tests__/`, `.github/workflows/`, `package.json` and `package-lock.json`; and the local `dist/` build of the same day, whose imports were traced file by file from every entry point. React, React Router and npm behaviour is taken from their documented APIs and was not measured here. Phase 0 and Phase 1 are built and merged into `wip`; Phase 2 is built on the branch `react-alternative`.

**Status: approved with amendments, reviewed 2026-10-28. Phase 0 and Phase 1 are built and in `wip` (released in 6.6.3). Phase 2 is built on `react-alternative` and passes its gate: every shared scenario runs on the core, Vue and React drivers, and the fixture builds. Both decisions are taken: React Router, and React 19 only. An Angular layer is out of scope; the design leaves room for one without changing the core.**

## Recommendation

Offer React by sharing the logic, not by porting the components. Move the logic in the Vue composables into one framework-free module, `src/core/`, published as `@regira/modules/core`. Keep `vue/*` as thin wrappers whose public API does not change, and add `src/react/`, published as `@regira/modules/react`, as a second set of thin wrappers.

The core depends on no framework, not even on Vue's reactivity package. Where it keeps state, it creates that state through a `box` function the layer passes in. The Vue layer passes `vueBox`, which keeps what `ref()` keeps, so the composables return refs as they do today. The React layer passes a small box that tells React to re-render. That function, and the rule that derived values are plain functions (rule 6), are the whole bridge between the core and a framework.

The reason to share is what the composables hold. `useOverviewCore`, `useDetails`, `useForm` and the auth store carry "newest request wins" guards, the mapping of 400, 404 and 409 answers to feedback, and the order in which a stored token is restored. About 600 tests pin that behaviour. A React copy would need every one of those fixes made twice, and the two copies would drift.

The tests come first. Before a module's logic moves, its composable tests are rewritten as scenarios that run against more than one driver: the core on its own, the Vue composables, and later the React hooks. The move is proven against Vue before React exists, and a React mismatch shows up as the same scenario failing under React only.

| Phase | What | Size | Release |
|---|---|---|---|
| 0 | Safety nets, and the code that already has no Vue dependency moved into `src/core/` | Small | Minor |
| 1 | The logic moves into the core; Vue only, its API unchanged | Medium | Minor (see *Risks*: `items` gets a new array) |
| 2 | React hooks and providers, no UI | Medium | Minor, marked experimental |

A React UI kit, a React scaffold and a full React guide set are not part of this proposal (see *Out of scope*).

## What exists today

| What | Where | Effect |
|---|---|---|
| Framework-free core modules | `src/utilities`, `extensions`, `treelist`, `events`, `io`: 2,946 lines | A React app can use them as they are |
| Framework-free code under `src/vue` | `entities/abstractions`, `config`, `navigation`, `entities/utilities`, `http`, `ioc/ServiceProvider.ts`, `formatters`, `auth/auth-service.ts`, `token-manager.ts`, `AuthData.ts`, `error-logging.ts`, `lang/translate.ts` and `formatText.ts` import no framework. Three of them reached Vue's types through an import, which a runtime trace does not show: `SearchObjectBase` imported `ISearchObject` from the `vue/entities` barrel, `EntityDescriptor` imported `IServiceProvider` from the `vue/ioc` barrel, and `auth-service.ts` imported `IAuthOptions` from `auth.ts`. `describers` reaches `Ref` through `IPoolHandler`, so it is not framework-free. `list-view.ts` imports no Vue itself but builds on `useOverviewCore`'s refs; `search-view.ts` imports `computed` and `ref` for its append mode | Phase 0 moved the framework-free files to `src/core` |
| Entry points that load without Vue | Traced through `dist/`: `utilities`, `treelist`, `events`, `io`, `vue/http`, `vue/http/axios`, `vue/ioc`, `vue/entities/abstractions`, `vue/formatters` | `vue/entities` and `vue/ui` pull in `vue` and `vue-router`; `vue/auth` pulls in all three; `vue/lang` and `vue/ui/feedback` pull in `vue` |
| Framework-free logic reachable only through Vue files | `toFeedbackError`, `fieldMessages` and `setErrorTranslator` live in `ui/feedback/feedback.ts`, which imports `vue`; the error mapping's default translator reads `useLang`'s refs. `AuthService`, `TokenManager` and `AuthData` are exported only from the `vue/auth` barrel. `translate` is exported only from `vue/lang` | A React app cannot reach the error mapping, the auth service or the translations without loading Vue |
| Vue-bound code | 4,180 TypeScript lines import `vue`, `vue-router` or `pinia`; 45 single-file components (1,883 lines) in `src/vue` | Phase 1 moves the logic out of the composables among them |
| Peer dependencies | `vue`, `vue-router`, `pinia`, `axios` and `date-fns` were required peers, and the repository's own development relied on npm installing them | Optional peers need the three Vue packages as dev dependencies too, or `npm ci` drops them from the lockfile |
| Logic and state are interleaved | `claimWrite` in `overview/overview-core.ts`, `latestLoadId` in `details/details.ts`, the failure mapping in `form/form.ts`, `createStore` in `auth/store.ts` | The logic exists once, written against Vue refs |
| Derived state | `computed` in `search-view.ts` (`hasMore`), `details.ts` (`routeId`, `isNew`, `isForm`, `isFiche`, `hasFiche`), `listInput.ts`, `ownedCollections.ts`, `feedback.ts` (`isPending`), the auth store (seven) and three auth form composables; a `customRef` for `clientApp` in the auth store; `watchEffect` in the lang plugin | A box covers `ref` only; rule 6 covers the rest |
| Lifecycle inside composables | `onMounted` in `useDetails`, `useRouteOverview`, `useForm`, `useOwnedCollection` and `useLeanOverview`; `watch(router.currentRoute)` in `useDetails` and `useRouteOverview`; `watch(() => props.modelValue)` in `useForm`, `useOwnedCollection` and `useListInput` | These calls cannot move into a framework-free core |
| In-place edits of a ref's contents | Four: in `overview/overview-core.ts`, two `items.value.splice(…)` and one `items.value.push(…)`; in `search-view.ts`, `items.value.push(...fresh)` when append mode loads a page. Every other write in the logic assigns `.value` | A core that only assigns works with any box |
| Shared entity objects, edited in place | `PoolCache` keeps one `Ref` per entity, and every view edits that object (`v-model="item.title"`). `$id` and `$title` are prototype getters, and `EntityServiceBase.requireId` throws when a spread dropped them | React's usual `setItem({ ...item })` breaks the model |
| Named routes | `_template/entity-slice/setup.ts` names `${key}Overview`, `${key}Details`, `${key}Fiche` and `${key}Form`. `details.ts` reads `router.options.routes` and `router.options.history.state.back`. `FormIn.afterInsertRoute` returns vue-router's `RouteLocationRaw` | React Router has no named routes and no `history.state.back` |
| Route meta | `allowAnonymous`, `permissions` and `policy` in `auth/route-guard.ts` | Needs a home on React Router's route objects |
| App wiring | `app.config.globalProperties`: `$services`, `$configs`, `$icons`, `$t`, `$tm`, `$auth`, `$culture`, `$feedback`. Pinia stores in `app/store.ts`, `auth/store.ts` and every slice's `data/store.ts` | React gets a provider and hooks instead |
| Tests | Before Phase 0, 63 files and 694 tests: 426 under `__tests__/vue`, 119 under `__tests__/template`. Composable tests settle service calls by hand (`deferredService` in `overview-fetching.test.js`) or mount with `createApp` and a memory router. *scaffold.mjs output type-checks* in `scaffold.test.js` runs `vue-tsc` over a scaffolded app that reads the package through its `exports`, as an install does | The scenarios can be reused, and the type-check already guards the types a Vue app uses |
| CI | Before Phase 0 the tests ran only inside `publish-npm.yml`; `deploy-docs.yml` builds the docs site | `test.yml` now runs on every push and pull request |
| Unused Vue JSX | `src/vue/ui/feedback/controls.jsx` is imported nowhere; `tsconfig.json` sets `jsx: preserve` | It would break under the React JSX transform |

## Design

### The core's rules

1. **No framework imports.** The core imports only axios, date-fns, the existing utility modules and its own files.
2. **State lives in boxes.** A box is `{ value: T }`, and every controller that keeps state takes `box: <T>(initial: T) => Box<T>`. The Vue layer passes `vueBox`, which keeps what `ref()` keeps; the core's own tests pass a box that freezes what it holds.
3. **Assign, never edit in place.** The core writes `items.value = …`, never `items.value.push(…)`, so a box only has to notice assignments.
4. **No lifecycle, no router, no watchers.** A controller exposes a method for each outside event, such as `load()` or `onModelValueChange(value)`, and the layer calls it from `onMounted` and `watch`, or from `useEffect`. Where the core needs the route, it takes plain values, such as the route id or the current query, and callbacks, such as `navigateAfterInsert(saved)`; never a router. Vue's watchers stay in the Vue layer, so they keep firing when they do today.
5. **Factories, not reactive singletons.** The core exports `PoolCache`, which takes a `box` option, `createLangState`, `createAuthState` and so on; each layer creates its own app-wide instances, as the Vue layer's `defaultPoolCache` and `useLang` state are today. Only plain singletons, such as the default `ServiceProvider` and the registered error translator, live in the core.
6. **Derived values are functions.** The core exposes a derived value, such as `hasMore` or `isPending`, as a function over its boxes. The Vue layer wraps each one in `computed()`, which tracks the boxes because they are refs; the React layer calls it during render. The box function and this rule are the whole bridge. A `customRef` that reads through to another owner, as the auth store's `clientApp` does, stays in the Vue layer, over a getter and a setter the core exposes.
7. **Compare entities by `$id`.** In Vue a box hands back a reactive proxy, in the core and React the object itself, so `===` between an entity in a box and one from outside differs per driver.
8. **Feedback goes to a sink.** A controller takes the four methods `pending`, `success`, `fail` and `reset`, so a `FeedbackOut` a caller passes in works unchanged.

The search view shows the shape:

```ts
// core: written once
export function createSearchView<T extends IEntity, SO extends ISearchObject>({ box, service, searchObject, defaultPageSize }: SearchViewIn<T, SO>) {
    const items = box<Array<T> | undefined>(undefined)
    const isLoading = box(false)
    // …the code of useOverviewCore and useSearchView today, with ref( written as box(
}

// vue: the same signature as today
export function useSearchView<T extends IEntity, SO extends ISearchObject = ISearchObject>(input: IListViewIn<T, SO>): ISearchViewOut<T, SO> {
    return createSearchView({ ...input, box: vueBox }) as unknown as ISearchViewOut<T, SO>
}
```

The cast is safe because at runtime every box the Vue layer gets is a Vue ref. Where a Vue type is a reactive object rather than a set of refs, as `FeedbackOut` is, the Vue layer wraps the core's object in `reactive()`.

### The Vue layer

Each composable calls its core controller with `vueBox`, wires the lifecycle with `onMounted` and `watch`, and binds `emit`. It keeps its declared types. The values that depend on vue-router's shape, such as `isForm`, `hasFiche` and the overview back-link in `useDetails`, stay here. Pinia stays where it is.

### The React layer

- **No JSX in the library.** The hooks and `RegiraProvider` are `.ts` files that call `createElement`, so the library build keeps one JSX setting (`jsx: preserve`, for Vue) and `vue-tsc` emits the React declarations with the rest. `@vitejs/plugin-react` is a dev dependency of the React tests only, if they use JSX.
- **A box that notifies.** Assigning a box bumps a version that the hook reads with `useSyncExternalStore`. Editing an entity's field in place, as a form input does, goes through an `update(item => …)` the hook returns, which re-assigns the box.
- **`RegiraProvider`** holds the language, auth and app-wide feedback. Services come from the existing IoC container.
- **Hooks mirror the composables** that move in Phase 1. Events become callback props: `onSave`, `onRemove`, and `onChange` for `update:modelValue`.
- **React Router glue.** `entityRoutes(config, components)` gives each route a `handle` with the name the Vue `createRoutes()` uses (`${key}Overview`, …) and its auth meta. `useNavigateByName()` resolves those names, and a guard reads the matched handles with `useMatches()` and checks them with the core's `routeAllows`. This needs React Router's data router.
- **Entity stores** are module-level objects resolved lazily from the IoC container, in place of Pinia's `defineStore`.

### Packaging

One package, as today, with two new entries: `./core` and `./react`. The `vue/*` paths re-export what moved, so a Vue app changes nothing. `vue`, `vue-router`, `pinia`, `react`, `react-dom` and `react-router` become optional peers in `peerDependenciesMeta`.

`./core` is one entry rather than one per area: one barrel, one documentation set and one line in `docs/sync-modules.mjs`. Its names are new, so they can be unique where the Vue side repeats one; pooling and auth both export a `createStore` today.

## Catching mismatches

Six layers:

| # | Layer | Catches | Steps |
|---|---|---|---|
| 1 | CI on every push and pull request | everything, at the earliest point | 1 |
| 2 | A snapshot of every `vue/*` entry's exports, next to the existing type-check of a scaffolded app | the refactor changing what a Vue app imports, or how its code type-checks | 2 |
| 3 | A boundary test on `dist/` | the core importing a framework, the React layer importing Vue, or a shared chunk doing either | 3 |
| 4 | Shared scenarios, run by a core, a Vue and a React driver | behaviour drifting between the three, including the order of events | 9, 15 |
| 5 | Lifecycle scenarios | StrictMode, unmounting, shared pooled entities, an entity losing its class | 11, 15 |
| 6 | One consumer app without Vue, installed from `npm pack` | broken `exports`, `typesVersions` or peers | 4, 16 |

A shared scenario is written once. This one is ported from `overview-fetching.test.js`:

```js
export default (driver) => describe(`useSearchView [${driver.name}]`, () => {
    test("a slower earlier search does not overwrite the newer result", async () => {
        const service = deferredService("search")
        const view = await driver.searchView({ service, searchObject: {} })
        const first = view.call("searchHandler"), second = view.call("searchHandler")
        service.resolveWith(1, { items: [{ id: "fresh" }], count: 1 })
        service.resolveWith(0, { items: [{ id: "stale" }], count: 99 })
        await driver.settle(first, second)
        expect(view.read("items")).toEqual([{ id: "fresh" }])
    })
})
```

- `read` unwraps a ref for Vue and reads the latest render for React; `call` wraps the action in `act()` for React. The Vue and React drivers mount a real component with a memory router.
- The core driver's box freezes every array assigned to it, so an in-place edit throws there (rule 3).
- Every driver records the events a controller sends, as Vue emits or React callbacks, in order. A scenario that checks events checks the whole sequence, such as `changeState: pending`, `save`, `update:modelValue`, `changeState: saved`.
- A scenario file lists the drivers it runs on. `react` joins the list when that module's hook exists.

The lifecycle scenarios are new. Vue alone never needed them, and they pin the behaviour before React arrives:

- **Mounting:** one fetch per mount, and the right final state under React StrictMode's double mount in development.
- **Unmounting mid-request:** no state write after unmount, and no warning.
- **A shared pooled entity:** two views on one entity; an edit in one updates the other.
- **The class survives:** after form edits, `item instanceof Entity` holds and `$id` and `$title` still answer.
- **Owned collections:** two appends in the same tick keep both rows.

## Dependencies

- **The core:** none beyond today's `axios` and `date-fns`.
- **`react` and `react-dom`**, version floor per decision 2, and **`react-router`** (decision 1): optional peers, and dev dependencies for the tests.
- **Dev only:** `@testing-library/react`, and `@vitejs/plugin-react` if the React tests use JSX. Versions are pinned when the step that needs them is built.

## Decisions

1. **The React router: React Router or TanStack Router?**
   - React Router: the most used. A route's `handle` carries the name and meta, and `useMatches` reads them back.
   - TanStack Router: typed routes, but further from the named-route model the slices use.

   Recommendation: React Router.
2. **The lowest React version: 18 or 19?** `useSyncExternalStore` exists from 18. Supporting both doubles the React runs of the shared scenarios. Recommendation: 19 only, unless a known consumer app is on 18.

## Steps

### Phase 0: safety nets and the core module

1. **CI on every push and pull request.** A `test.yml` workflow runs `npm ci`, `npm run types`, `npm run build`, `npx vitest run` and `npm run test:consumers`.
2. **An export snapshot.** A test imports every `vue/*` entry from `dist/` and snapshots its export names. With *scaffold.mjs output type-checks*, a change to what a Vue app uses fails CI.
3. **A boundary test.** `__tests__/packaging/boundaries.test.js` traces the imports of every built entry: `core` may reach no framework package, `react` no Vue package, and `vue/*` no React package.
4. **One consumer fixture.** `npm pack`, then install the tarball into `__tests__/fixtures/consumer-no-vue`, a TypeScript app with no Vue installed that imports `@regira/modules/core`. It runs `tsc --noEmit` and a Vite build, under its own `test:consumers` script, because it is slow.
5. **`src/core/` with the code that already has no Vue dependency.**
   - Move `entities/abstractions`, `config`, `navigation`, `entities/utilities`, `http`, `ioc/ServiceProvider.ts`, `formatters`, the auth service files (`auth-service.ts`, `token-manager.ts`, `AuthData.ts`, `error-logging.ts`), `lang/translate.ts` and `formatText.ts`. `describers` and `auth-axios.ts` stay in the Vue layer for now (see *As built*).
   - Move `toFeedbackError`, `fieldMessages` and `setErrorTranslator` too. Their default translator reads `useLang`'s refs, so the core version takes its default from a registration that `vue/ui/feedback` makes when it loads: a Vue app keeps its translated errors, and a React app registers its own translator or shows the server's text.
   - The `vue/*` paths re-export everything that moved; the snapshot from step 2 stays unchanged.
6. **Optional peers.** Mark `vue`, `vue-router` and `pinia` optional in `peerDependenciesMeta`.
7. **Remove `src/vue/ui/feedback/controls.jsx`.** It is imported nowhere.
8. **Docs and release.** `src/core/README.md` and its `ai/` set; the root `README.md` index; `package.json` `exports` and `typesVersions`; a `core` entry in the *Core* group of `MODULES` in `docs/sync-modules.mjs` (AGENTS.md §5). CHANGELOG bullet; minor version.

Done when the fixture builds without Vue, the export snapshot is unchanged, and every existing test passes.

As built:

- The export snapshot records each entry's declared value and type names as well as its runtime names, and a test checks that `core` and the `vue/*` entries hand out the same instances.
- The boundary test also follows `core`'s declarations, including `declare module` and `import("…")` types; the consumer fixture type-checks with `skipLibCheck` off.
- `describers` stays in `vue/entities` until the pool moves in Phase 1, and `auth-axios.ts` stays in `vue/auth` until the auth state moves: its contract is the Pinia store's `$patch`, and a structural copy of that in the core would only rename the coupling.
- The core keeps two error translators: the default a framework layer registers when it loads, and the app's own from `setErrorTranslator`, which wins in whichever order the two are set.
- `vue`, `vue-router` and `pinia` became dev dependencies as well as optional peers. This ships as a minor: the documented install lists all three peers, an app that relied on npm installing them fails its build at once rather than at runtime, and the CHANGELOG entry says which dependency to add.
- `core` exports only names a `vue/*` entry already exports, plus `defaultServiceProvider`. The auth internals the auth guides call internal, such as the `AuthData` class and `maskAxiosError`, stay unexported until Phase 2 settles the controllers' shape.

### Phase 1: the logic moves into the core

9. **Drivers before code.**
   - Create `__tests__/contract/` with a core driver and a Vue driver.
   - Sort every existing test into one of three groups, and commit the table as `__tests__/contract/README.md`:
     - pure logic, which runs against the core only;
     - composable behaviour, which becomes a shared scenario;
     - Vue-only, such as SSR of `DefaultModal`, global registration and rendered components, which stays as it is.
   - Port the feedback, overview and pooling scenarios first.
10. **Prove the pattern on the feedback, the overview and the pool.**
    - Move them into the core under the rules, and wire the Vue layer.
    - Then write a throwaway React hook over the same core, with the notifying box, and test it under StrictMode with two components sharing one pooled entity.
    - If the box falls short, stop and settle that here, before another module moves.
11. **The lifecycle scenarios** from *Catching mismatches*, on the Vue driver.
12. **The remaining modules**, in order:
    1. lang
    2. route-overview: the query mapping and `toRouteValue`
    3. details: the load and its guard
    4. form
    5. owned collections and list input
    6. auth: the state, `onAuthenticated`, and `routeAllows` over a list of route meta

    Each module gets its scenarios first and moves second. After each, the scenarios pass on both drivers, and the export snapshot and the scaffold type-check are unchanged.

Done when those composables are thin wrappers and every scenario passes. Minor release, with the changelog note *Risks* describes.

As built (steps 9 and 10):

- `__tests__/contract/` holds the drivers, the fake services and the scenarios; its README carries the table from step 9. A scenario builds a controller through its driver and reaches the controller's state only through `read`, `write` and `call`; a box an action returns, as the pool's `get` does, it reads by its `value`. The core driver freezes every array, and every object that is not an entity, assigned to a box, so an in-place edit throws. Whether a Vue view updates is Vue's own, tested under `__tests__/vue` (`box.test.js`, `overview-reactivity.test.js`). The Vue driver calls the composables directly; the components that mount, and the memory router, come with the modules that need them in step 12.
- The feedback, the overview (`useOverviewCore`, `useSearchView`, `useListView`) and the pool, with `describers`, are in the core as `createFeedback`, `createOverviewCore`, `createSearchView`, `createListView`, `PoolCache`, `PoolService` and `createPoolHandler`. Their tests are scenarios now, on the core driver and the Vue driver.
- The Vue layer's box, `vueBox`, keeps what `ref()` keeps: a deep reactive value, a readonly or shallow value as it is, and a ref passed in as that ref. An array the core builds from rows it read through a box holds their reactive proxies, so `vueBox` stores the raw rows, as Vue's own array methods do: `toRaw(items.value)` stays plain enough for `structuredClone`.
- The Vue `PoolCache` and `PoolService` are subclasses of the core's: they pass `vueBox` and type the boxes as `Ref`, so the declarations a Vue app compiles against are unchanged. The core `PoolCache` keeps its box factory off the class, so the Vue class has the members it had.
- The controllers stay out of `./core`'s exports until Phase 2 settles their shape. `boundaries.test.js` therefore also reads every source file under `src/core`, since the trace of the built entries never reaches a file `./core` does not export.
- The React spike (`__tests__/contract/react-spike.test.js`) passes under StrictMode. The double mount runs two searches on one controller, and the newest one's rows render. Two components share one pooled entity: an edit through the `update` the hook returns shows in the other component, re-renders only the components that read that entity, and keeps its class. Unmounting ends every subscription, so a search that settles later re-renders nothing. The box needs no change. One point for Phase 2: the pool's `get` creates a box during render when the entity is not cached yet; the hooks should look up in render and add in an effect.
- `react` and `react-dom` 19 are dev dependencies, for the spike; their peer range is decision 2's.

As built (steps 11 and 12):

- The lifecycle scenarios (`__tests__/contract/lifecycle.test.js`) run on the Vue driver, which mounts each view under a memory router (`mount.js`): a details page and a route overview fetch once per mount, two views of one pooled entity share an edit and only they re-render, a form's edits keep the entity's class, and two appends to an owned collection in one tick keep both rows.
- A load that settles after unmount re-renders nothing and warns nothing, which is what the scenario pins; on Vue it cannot fail, since unmounting stops the render. What a late answer still does:
    - a load writes into the unmounted view's own boxes, which nothing reads;
    - a details page that was given an app-wide feedback reports a late failure to it, and names the id of the route the user is on by then — `#undefined` on an overview — since `routeId()` is read after the fetch;
    - a form whose insert answers after the user left still navigates them: `toSavedRoute` swaps the saved id into the route they are on by then, so a Thing saved from `/things/new` sends a user now on `/customers/5` to `/customers/9`, and an `afterInsertRoute` sends them to the saved entity's page from wherever they are.

    Stopping that takes a `dispose()` each layer calls on unmount; it changes what a Vue app sees, so it waits for the React layer, which has the same question.

- Lang, the route overview, details, the form, and the owned-collection editors are in the core: `createLangState` (`useLang` is the Vue layer's one app-wide instance), `createRouteOverview` with `toRouteValue` and `isNewQuery`, `createDetails` with `isOtherItem`, `createForm` with `FormStates`, and `createOwnedCollection`, `createListInput` and `createListItemInput`. Each takes the route or the owner as plain values and callbacks — `routeId()`, `query()` and `navigate(query)`, `modelValue()` and `update(value)`, `navigateAfterInsert(saved)` — and exposes what the layer's `onMounted` and `watch` call: `load()` on details and the route overview, `mount()` on the form and the owned collection, and `onModelValueChange` on the form (with the new value) and the collections (to drop a pending write). A collection's `items` is a getter with a setter, which the Vue layer wraps in a writable `computed`.
- One point for Phase 2: `clientApp` lives in the service options, outside any box, so the core's `setClientApp` notifies nothing; the Vue layer's `customRef` triggers for itself, and the React layer needs its own way to do that.
- One point for Phase 2: the list-item editor's `handleRemove` toggles the row's `_deleted` in place and assigns nothing, as a view edits a row through v-model. A React box sees no assignment, so the hook re-renders nothing until the owner does.
- What reads vue-router's shape stays in the Vue layer: the details page's `overviewUrl`, `isForm`, `isFiche` and `hasFiche`, the route a form replaces `/new` with, and the watchers themselves. So does the lang plugin's message loader.
- The core driver plays a route and an owner itself: a URL whose query values come back as strings and whose navigations run `isNewQuery` / `isOtherItem`, and an owner whose prop catches up only on its next render. Its `frozenBox` leaves a row open — any object with an `$id` or an `id`, such as an entity or a bare `{ id: 0 }` add-row — since a view edits rows in place.
- Auth is in the core as `createAuth`, `createAuthState`, `createOnAuthenticated`, `routeAllows` over a route's records, root first (the Vue layer also passes what `to.meta` says about `allowAnonymous`, since an app's guard can edit it), `addBearerHeader` and `autoLogoutOnFailedRequest`, and the login and password forms. `createAuthState` reads the service when it is used, since a Pinia store can exist before the plugin installs, and takes the route as `isAnonymousRoute()`; `clientApp()` and `setClientApp(value)` read and write the service options, and the Vue layer keeps its `customRef` over them. `autoLogoutOnFailedRequest` takes an `AuthSession` of plain callbacks, so `store.$patch` stays in the Vue layer, in `requireAuth()`.
- What stays in the Vue layer is its wiring: the plugin's install order (the token restored, then the guard, then the interceptor), the timer that revalidates the token, the guard's registration, `$auth`, and which store `onAuthenticated` reads. Phase 2 decides how much of that the provider shares; the tests that pin it stay under `__tests__/vue/auth`.

### Phase 2: React hooks

13. **Tooling.** The Vite entry and `exports` for `./react`; `react`, `react-dom` and `react-router` as optional peers and as dev dependencies; `@types/react`; `@vitejs/plugin-react` for the React tests only, if they use JSX.
14. **The React layer**: the box, `RegiraProvider`, a hook for every module Phase 1 moved, and the React Router glue, as *Design* describes.
15. **The React driver.** Each moved module's scenarios add `react` to their drivers, the lifecycle scenarios included.
16. **The consumer fixture** also imports the hooks, with a hand-written overview and form.
17. **Docs and release.** `src/react/README.md` and its `ai/` set (instructions and signatures, marked experimental), with MCP id `regira_modules.react`; the root `README.md` index; a `react` entry in `MODULES`. CHANGELOG bullet; minor version.

Done when every shared scenario runs on all three drivers and the fixture builds.

As built:

- **Decisions.** React Router, at its current major (8), with a data router; React 19 only (`^19.2.7`, React Router 8's own floor). `react`, `react-dom` and `react-router` are optional peers; the library imports `react` and `react-router` only, and `react-dom` is a peer because every React app has it.
- **The app-wide state is an object made outside React**, `createRegira({ router, lang, auth })`, rather than state the provider creates: an app's `main.ts`, its axios interceptors and an app-lifetime `onAuthenticated` reach it before anything renders, and a test makes one per scenario. `RegiraProvider` hands it down and renders its router. `start()` is called by the app, as `app.use(authPlugin)` is in Vue: it loads the messages and installs auth in the Vue plugin's order. The regira holds one box store per part (language, auth, feedback), so a language switch does not re-render what reads auth.
- **The guard runs after each navigation.** React Router has no `beforeEach`, so the regira subscribes to its router and checks the route a navigation landed on — the check Vue's `checkCurrentRoute` already runs for the first navigation and for a new token. A refused page is replaced with the `forbidden` route (`forbiddenRoute` to name another), as Vue's guard does; `start()` rejects when the router has no route of that name and no `lazy` route that could bring it, as the guard runs inside the router's subscription, where an error would stop the router notifying the rest. `dispose()` undoes `start()`: the timer, the guard, the subscriptions and the axios interceptors, also when it runs while `start()` is still checking the stored token. `isRequired` reads `allowAnonymous` from the router's matched handles, and the subscription re-renders what reads auth after a navigation.
- **Names come from the router's own routes.** `regira.pathByName` and `useNavigateByName` read `handle.name` from `router.routes`, so no registry of names is kept beside the route table. What counts as "the same page" for `isNewQuery` and `isOtherItem` is the deepest match's handle name, else its route id.
- **Hooks hand back snapshots.** Plain values for the render, a setter for each value a view writes (`setSearchObject`, `setItem`), the controller's actions, and the controller itself as `controller`, whose boxes `useRouteOverview` binds to the URL (`useRouteOverview({ ...view.controller, handler })`). A controller is created on the first render and kept; the callbacks and the props it reads later come from the latest render. Edits go through `update(change)`, which edits the entity in place and re-assigns its box.
- **StrictMode.** `useRouteOverview` and `useDetails` remember the route their effect saw last in a ref, which survives StrictMode's second run of the effect, so a mount fetches once in development too; so does `useOnAuthenticated`'s immediate run, while a component an `<Activity>` hid and shows again runs its handler for a token that arrived while it was hidden. A view that fetches in its own effect fetches twice there, and the newest-wins guards keep the result right.
- **The three points this phase was left:** the pool's `get` no longer runs during a render — `usePooledEntity` looks the entity up in render and adds it in an effect; `setClientApp` notifies the auth store itself, and `AuthView.clientApp` is a getter that reads the service options each time, so a direct write to them shows too; the list-item editor re-renders itself after `handleRemove` toggles `_deleted`.
- **The error translator.** `createRegira` registers its messages as the default translator, and `dispose()` hands back the one it found when the last app goes. `setDefaultErrorTranslator` returns the translator it replaces for this; it is not exported.
- **The React driver** reaches each controller through its hook in a component under a `RegiraProvider` and a memory data router, without `act()`: a read flushes the renders React has pending. An owner's collection and a form's props are values outside React that the component reads with `useSyncExternalStore`, so they catch up on React's next render, as a parent's state does. The route overview's scenarios wait with the page's own `settle`, since React searches one render and one effect after a navigation, where Vue's watcher runs straight after it.
- **React-only tests** (`__tests__/react`) replace the spike: StrictMode's double mount, which components a pooled edit re-renders, that an entity is never pooled during a render, that unmounting ends the subscriptions, the guard, `start()`, `useOnAuthenticated`, and the routing helpers.
- **Still open.** The controllers stay out of `./core`'s exports: `./react` exposes them as `controller`, typed with the core's declarations. A late answer after unmount still writes the unmounted view's own boxes, and a form whose insert answers after the user left still navigates them, on both layers; the `dispose()` Phase 1 describes would stop that, and changes what a Vue app sees.

## Out of scope

- **A React UI kit, ejectable React skins, a React scaffold and a full React guide set.** The scaffold and skins are generated from the Vue guides and components (`scripts/build-entity-template.mjs`, `scripts/build-ui-template.mjs`), and the Vue guides alone are 16,505 lines. Matching them is a project of its own, for a separate proposal if a React app needs it.
- **The modal form, the tree, the lean views, and the paging, autocomplete, tabs and screen logic.** They serve the Vue UI kit and stay in `src/vue`.
- **An Angular layer.** It would be a third set of wrappers: a box backed by an Angular signal, and Angular Router glue. The core's rules mean it needs no change to the core; nothing here builds it.

## Considered and left out

- **A separate React port.** Every fix in the composables would have to be made twice, and nothing would show the copies drifting apart.
- **`@vue/reactivity` as the core's engine.** It runs without Vue and would hand back Vue refs with no wrapper. But Vue pins its copy exactly (3.5.43 here, through `@vue/runtime-core`), so an app can end up with two copies and silently lose reactivity; under pnpm the core's import may not resolve at all; and React, and later Angular, would need a bridge to Vue's deep proxies. The box function gives Vue the same refs with no dependency.
- **A router interface in the core.** Plain route values and callbacks cover what the core needs. The logic shaped by a router stays in its layer.
- **Typed event maps and type-parity tests.** Both layers wrap the same core types, and the shared scenarios compare the recorded events.
- **api-extractor reports.** The export snapshot and the existing scaffold type-check cover what Vue apps use, without a new tool.
- **MobX or Valtio.** Either would put a second reactivity system into every Vue app.
- **Separate npm packages.** `publish-npm.yml` publishes one package, and its guards assume it.

## Risks

- **Assigning instead of editing in place.** The four edits become assignments, so after a save, a delete or a loaded page, `items` holds a new array. A Vue component that kept the old array keeps a stale one, and a shallow `watch(items)` now fires where it did not; that is why Phase 1 is a minor release with a changelog note. The overview tests and the core driver's frozen arrays are the guard.
- **Casts in the Vue layer.** Each composable casts the core's boxes to `Ref<T>`, which they are at runtime. A wrong cast would still type-check; the Vue scenarios and the scaffold type-check are the guard.
- **React rendering.** StrictMode mounts twice in development, so fetches run twice there; the newest-wins guards keep the final state right. A box re-renders the whole component that uses it, which suits a form or a page of rows; step 10 measures it.
- **The pool under React.** A component that copies an entity into `useState` drops out of the pool without an error. The React guide says so, and the class-survival scenario guards it.
- **Phase 1 touches the central composables.** The export snapshot, the scaffold type-check, the shared scenarios and the existing tests are the guard, and each module moves in its own change.
- **The MCP's type index.** The knowledge builder reads the `.d.ts` files in `dist/`. Since Phase 0, the declarations of most `vue/*` entries import or re-export from `dist/core/**`: all of `vue/http`, `vue/formatters` and `vue/entities/abstractions`, and part of `vue/ioc`, `vue/entities`, `vue/auth`, `vue/lang` and `vue/ui`. Before releasing Phase 0, confirm that the builder follows `export … from "../../core/…"`, with `get_type` on a moved type from each of these modules; if it reads only the files under a module's own folder, `get_type` comes back empty for every moved type.
- **Two guide sets.** Under AGENTS.md §1, a change to a moved composable's guide may need a React counterpart. The React guide covers the hooks only, which keeps that text short.
