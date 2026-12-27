# regira_modules.react — index card (front-end, experimental)

> The must-know bullets before building a React SPA on `@regira/modules/react` and `@regira/modules/core`. Full guide:
> [react.instructions](react.instructions.md); exact TS surfaces: [react.signatures](react.signatures.md) (never
> guess); worked code: [react.examples](react.examples.md). The entity model, services and `IConfig` come from
> `@regira/modules/core`; never import a `vue/*` entry.

- **The app:** make a **data router** (`createBrowserRouter`; `<BrowserRouter>` is not enough), then
  `const regira = createRegira({ router, lang, auth })` once, outside React; `await regira.start()`; render
  `h(RegiraProvider, { regira })`, which renders the router. Every hook needs the provider above it. The dependency set
  the library is tested against (versions, `tsconfig`, Vite) is in [react.instructions](react.instructions.md) →
  _The tested set_.
- **Routes:** `entityRoutes(config, { Overview, Details?, Fiche?, Form }, access?)` names a slice's routes as Vue's
  `createRoutes()` does (`${key}Overview`, `${key}Details`, `${key}Fiche`, `${key}Form`). A slice edited in a modal
  passes no `Form` and gets the overview route alone. Navigate with `useNavigateByName()`.
  With the guard on, `start()` rejects when no route is named `forbidden` (or `auth.forbiddenRoute`); mark that
  route `allowAnonymous`.
- **Route access:** a `handle` carries `name`, `allowAnonymous`, `permissions` and `policy`. A handle typed
  `RouteHandle` takes a policy over the whole `AuthView`: `policy: (auth: AuthView) => auth.hasRole("Administrator")`.
  Role checks are `hasRole`, never `hasPermission`. `routeAllows(matches, auth)` hides a link the guard would refuse.
- **⚠️ An anonymous visitor on a protected page is not redirected:** the guard only sets `useAuth().authRequired`,
  and the app renders its own sign-in prompt from it (example _Sign-in prompt_). `useAuth().ready` turns true once
  the stored token was checked; show who is signed in only after it.
- **`clientApp`** (in `createRegira({ auth: { axios, tokenManager, clientApp } })`) is the token audience, one of the
  API's configured audiences. It is optional: without it the API issues the token for its configured audience, and
  answers `400` when a token for that audience would not validate (only an `Audiences` list, or an `Audience` the
  list leaves out).
- **Token storage** is core's `ITokenManager` (`LocalStorageTokenManager`, `CookieTokenManager`,
  `MemoryTokenManager`); none hides the token from XSS. The trade-offs are in
  [auth.instructions → Token storage](../../vue/auth/ai/auth.instructions.md#token-storage)
  (`get_package(id: "regira_modules.vue.auth", section: "auth.instructions", heading: "Token storage")`).
- **Hooks hand back snapshots:** plain values for this render plus stable actions. Overviews: `useSearchView` /
  `useListView` take a required `searchObject` (`{}` for none) and fetch nothing on mount; start the first fetch
  with `useRouteOverview` (search in the URL) **or** `useOnAuthenticated(() => view.searchHandler())`, not both and
  no extra `useEffect` (except beside `useOnAuthenticated` on a page signed-out visitors use:
  [react.instructions](react.instructions.md) → _Fetching_). `usePaging` gives the page numbers and hrefs; the app
  renders them.
- **Details and forms:** `useDetails` loads on mount; its answer already carries every include the API's Details
  registers, so it needs no `includes`. A save's does too, unless the API narrows it (`SetReadBehavior`), but never
  a value only a `DetailsQuery` handler adds: what is left out still exists on the server
  ([react.instructions](react.instructions.md) → _Fetching_).
  `useForm` saves; its `onSave` gets a `SaveResult` (exported from `@regira/modules/react`). `useModalForm` /
  `useOwnedModal` hold a modal's logic; the app renders the dialog.
- **Owned rows:** a removed row is marked `_deleted: true`, never spliced out (`useListItemInput` toggles it). The
  service leaves those rows out of what `insert` and `update` send, at every depth, so a service needs no
  `prepareItem` filter of its own.
- **Paging size:** `IConfig.defaultPageSize` sets rows per page and is required (`DEFAULT_PAGESIZE`, 10, is the usual
  value); `0` means every row, on one page.
- **No UI kit:** there is no component, modal dialog or `Autocomplete` component in React; `useAutocomplete` holds a
  combobox's logic. For the finished look import `@regira/modules/theme.css` after Bootstrap's CSS and before the
  app's own styles, and give the app's markup its `rg-*` classes.
