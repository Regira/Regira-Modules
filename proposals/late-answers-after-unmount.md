# Late answers after unmount

As of 2026-12-08. Sources: `Regira-Modules`, branch `wip` at `7744465` (6.7.0, unreleased): `src/core/entities`,
`src/vue/entities`, `src/react`, `__tests__/contract/lifecycle.test.js`.

**Status: proposal, nothing implemented. One decision is open (see *Decisions*).**

## The problem

A controller in `src/core` keeps working after the view that made it is gone. A request that answers after unmount
still runs the rest of its action, on both the Vue and the React layer:

| Controller | What a late answer does |
|---|---|
| Every controller that loads (`createDetails`, `createSearchView`, `createRouteOverview`, …) | Writes into the unmounted view's own boxes. Nothing reads them, so nothing re-renders; `lifecycle.test.js` pins that |
| `createDetails` given an app-wide `feedback` | Reports a failure to that feedback, named by `routeId()` read **after** the fetch, so it names the route the user is on by then: `#undefined` on an overview |
| `createForm` | After an insert, `navigateAfterInsert(saved)` still runs. Without `afterInsertRoute`, `toSavedRoute` swaps the saved id into the route the user is on by then, so a Thing saved from `/things/new` sends a user now on `/customers/5` to `/customers/9`. With `afterInsertRoute`, it sends them to the saved entity's page from wherever they are |

The last one is a real bug: a user who leaves a form while it saves is navigated away from the page they chose.

## Recommendation

Give the controllers that act on an answer a way to stand down, and have each layer use it.

- **The core.** `createDetails`, `createForm` and the overview controllers take an
  `active(): boolean` callback (default `() => true`). After each awaited request, a controller that is not active
  stops: it writes no box, sends nothing to a feedback that is not its own, emits nothing and does not navigate.
  The newest-wins guards already end an action this way when a newer request has started, so this is one more
  condition at the same points.
- **Vue.** The composable passes `active: () => mounted`, a flag that `onMounted` sets and `onBeforeUnmount` clears.
- **React.** The hook passes `active` over a ref that its mount effect sets and its cleanup clears. This has to be a
  flag, not a one-way `dispose()`: `useController` keeps the controller in `useState`, which survives StrictMode's
  simulated unmount, so the same controller is mounted again straight after its cleanup.
- **`routeId()` in details** is read once, before the fetch, so a failure names the id that was loaded.

## Decisions

1. **A callback per controller, or `dispose()`/`resume()` methods on it?** A callback keeps the controllers free of
   lifecycle (the core's rule 4: no lifecycle, a method per outside event) and needs no new public members.
   Recommendation: the callback.

## Steps

1. Scenarios in `lifecycle.test.js` on the `vue` and `react` drivers: a form whose insert answers after unmount does
   not navigate; a details page with an app-wide feedback reports nothing after unmount; a details failure names the
   id it loaded. Each fails before step 2.
2. `active` in the core controllers, and `routeId()` read before the fetch.
3. The Vue composables and React hooks pass it.
4. `CHANGELOG.md` under *Unreleased*: a Vue-visible fix (a form no longer navigates after the user left it), and
   the version per AGENTS.md §8. Guides: the form and details sections of `entities.instructions.md` and
   `react.instructions.md` state that a view stops acting on answers once it is gone.

## Risks

- **An app that relied on the late navigation.** A host that unmounts a form while it saves, and expects the
  navigation to happen anyway, no longer gets it. The changelog bullet says so; `emit("save")` on a mounted form is
  unchanged.
- **A popup form** (`isPopup`) never navigates after an insert, so only its late `save` and `update:modelValue`
  events stop; the modal that hosted it is gone too, so nothing listens for them.

## Also left open by the React layer

- **The controllers are not exported from `./core`.** `./react` hands each one out as `controller`, typed with the
  core's declarations, and `vue/*` wraps them. Exporting them makes them public API, with an export snapshot and a
  guide of their own; decide that when an app without either layer asks for them, or when an Angular layer is built.
