# Changelog

Release summary for the `@regira/modules` npm package — newest first. Every user-visible change adds one
bullet under **Unreleased** in the same change, and leaves `version` in `package.json` higher than
the last published release. On release, the Unreleased block becomes a `## x.y.z — YYYY-MM-DD`
heading, consolidated into upgrade notes, new, fixes and guides ([AGENTS.md](AGENTS.md) §8).

## Unreleased

- `vue/ui`, `_template`, `theme.css`: a long word in a modal's title breaks instead of pushing the close button off a narrow screen.
- `vue/ui`, `_template`: `DefaultModal` sets its `min-height` (`60vh` with `fullWidth`) in `style.css` instead of inline, so an app's rule on `.modal-content` wins without `!important`. An app that does not load `style.css` loses that height. An ejected copy keeps its inline height until it is ejected again.
- Guides — **ui:** how a `LoadingButton` keeps its label while busy.
- `core`, `vue/lang`, `react`: a message without a text in the active language falls back to the fallback language when arguments are passed too. `translate`, `translateMessage`, `$t` and `$tm` threw a `TypeError` there; with no text in either language they answer `undefined`, as without arguments.
- **Upgrade note** — `core`, `vue/auth`, `react` (security): **the bearer token goes to the API's own origin only**: the scheme, host and port of the axios `baseURL`, or the page's origin without one. It used to go with every request on the shared instance, so an absolute URL (an attachment `uri` on blob storage, say) handed it to that host. Where another origin did need the token, its requests fail with a `401`, which opens no sign-in prompt; list that origin in the new auth option: `tokenOrigins: ["https://files.example.com"]`. Check for:
  - a second API called through the shared instance;
  - an instance without a `baseURL` that calls the API by absolute URLs, or a `baseURL` set per request;
  - a request interceptor of the app's own that changes `url` or `baseURL`: set `axios.defaults.baseURL` before installing auth instead, since the interceptor runs after the token was decided on;
  - an API behind a proxy that builds an attachment's `uri` from its internal host, or with `http`: have it honour the forwarded headers rather than listing that origin.
- `core`, `vue/http`: new types `HttpClient`, `HttpRequestConfig`, `HttpResponse` and `HttpInterceptorManager`, the part of an axios instance the library uses. `EntityServiceBase`, `JSONService`, `AuthService`, the Vue auth plugin and `createRegira` take an `HttpClient`. An axios instance is one, so existing code compiles unchanged, and `this.axios` in a service keeps its axios type. It prepares for the next major version, in which a client of the library's own, built on `fetch`, becomes the default and axios stays supported as an optional choice.
- `vue/ui`, `_template`: `<Feedback>` is as high as its message. It took its parent's full height, so in a stretched flex or grid item it ran past the content below it. In the scaffolded overview and selector toolbars the message box gets slightly lower than the buttons beside it.
- `react`: the comment on `useForm`'s `original` says that it is the item as last loaded or saved, and that `item` starts as the owner's `value` itself and is edited in place.
- Guides — **react:** a page that signed-out visitors use, without `useRouteOverview`, starts its first fetch in a mount `useEffect`, since `useOnAuthenticated` never runs for them.
- Guides — **core:** `EntityServiceBase` turns `created` and `lastModified` into `Date`, and `liftDates` does it for any other date field.
- `treelist`: `TreeList.remove` and `TreeNode.remove` remove every descendant of the node. They skipped every other child, so a removed branch left nodes behind in the list.
- Guides — **react**, **core** (security): `createRegira` and the Vue auth plugin reset the list `registerCredentialUrls` adds to, so an endpoint registered before them has its request body, a password included, logged when the request fails. Name the app's own endpoints that take a password or token in `auth.credentialUrls`, or register them afterwards. The React guide also says how to post a sign-up form.
- Guides — **bootstrap**, **vue/entities:** the full account surface includes sign-up when visitors create their own account, and points to its section in the auth guide.
- `vue/app`: `onAppReady` runs its callback once. In a component's setup it ran twice when the app became ready between setup and mount; that second run, after the mount, is gone, so use `onMounted` for what needs the DOM.
- `utilities`: `flattenObject` (and `toFormData`, which uses it) flattens an array inside an array (`a[0][1]`), where it ran out of stack.
- **Announced for the next major version:** two more deprecated members are removed, and their comments say so. `vue/ui`: `handleClose` on the modal's `footer-submit-button` slot; use `handleSubmit`, the same function (`handleClose` on `header-close-button` stays). `core`, `vue/auth`: `siteName` of the forgot-password input and options, which the API ignores; leave it out. The autocomplete's `resultOffset` was announced before.

## 6.7.2 — 2026-12-25

### ⚠️ Upgrade notes

- `vue/online` (security): the guide's recipe for writes made while offline stores the user with each queued request and replays it only while that user is signed in. An app that built its queue from the earlier recipe can save one person's changes under the next person's account on a shared device: store with each entry the user id of the token it will carry, compare it right before each replay, and park the entries already queued without one, since nobody can tell whose they are.

### Fixes

- `core`, `react`: the types say that a success hides itself after 1500 ms unless `autoHideDelay` says otherwise (`0` keeps it up), and that `handleSort` only passes its argument to `onSort` and reorders nothing.
- `vue/entities`, `vue/auth`, `react`: the comments on `searchHandler`, `onAuthenticated` and the React overview hooks say that `useRouteOverview` runs the first search, in a hand-written view too, so a view that uses it starts none of its own.
- `react`: the comment on `feedback.error` says it holds the server's field map only, and that the text of a refusal without one (a 403, 404 or 409) is in `message`.
- `_template`: the join row's comment and the scaffolder's `--picker` help say that only a scalar the user edits calls for the editable table: a read-only field the API stamps may be added, as optional; the config comment, the scaffolder's `--rel` hints and the model comment it writes say that `baseQueryParams.includes` is also for a to-one the API gates to leave it out of a save's answer; the reset-password view's comment says to bind `requestLogin` when the home page is public; the search object's comment says which filter types the `as number` cast hides.

### Guides

- **README:** the npm landing page covers installation per framework (Vue, React, core), getting started, styling and the full module index; the docs site's getting-started guide and module stack cover React and Core, and present the `@/regira` alias as legacy. The npm description names the React hooks too.
- **vue/entities:** how a form keeps the relations a save's answer leaves out, and a value only the API's `DetailsQuery` handler adds; after a pooled `patch`, only rows rendered through `fromPool` update, and what to do about what its answer leaves out; who runs the first search; when `baseQueryParams.includes` names a to-one; the inline table for owned rows points to the variant whose rows pick another entity; a form whose answer must leave out a collection it edits reads the row again; a host of the attachments view or file manager that adds rows itself assigns a new array; what a save answers when someone else deleted or archived the row meanwhile, and how to show a text of your own; the card names the 100-row page cap and the API call that raises it.
- **react:** the route guard runs after the navigation has settled, so a refused page can have mounted and sent its first request by then, and a layout that renders its outlet through `routeAllows`, once `auth.ready`, keeps it from mounting; `get(key)` builds a new service on every call, so a component takes its service once before listing it in an effect's dependencies, as the examples do; the password forms are named with the `siteUrl` the forgotten-password form needs, and the guide points to the routes `AuthService` calls; what a save's answer lacks when the API uses `SetReadBehavior` or a `DetailsQuery` handler, and where to keep it; the reference declares `FeedbackIn`; `useModalForm().item` is `undefined` until the first open, so a form renders only while `isOpen`; how to read preloaded rows back with `fromCache()`.
- **vue/auth:** with a public home page, the "Sign in" of the scaffolded reset-password view and of a confirm-email page binds `requestLogin`, since sending the visitor home no longer opens the login modal; a sign-in endpoint of the app's own has a heading of its own.
- **vue/ui:** the accent swap says it is for an app without `theme.css`, and which of its rules an app with it keeps, and sets the links' hover colour; what `theme.css` leaves in Bootstrap's colours.
- **core:** *One package, one instance* says `get(key)` runs the factory on every call; the entity-config example spells `api` as the URL contract does (`"/products"`).
- **io:** the resize example keeps the picked file's type and name, where it wrote every picture as `thumbnail.jpg`, and says what `resize` writes without a `type` and for one the browser cannot encode.

## 6.7.1 — 2026-12-19

### Fixes

- `core`: `upload`'s `filesParameterName` says it defaults to `"file"`, where `toFormData`'s own default is `"files"`.
- `react`: `useModalForm().open` says a saved item is fetched again (archived included), so a list row is enough, and that none starts a new item with the defaults.
- `_template`: the relation-filter comments say the scaffold's `as number` cast hides a widened filter type from vue-tsc, and how to bind a field that code fills with several ids; the route hint after scaffolding names the controller that serves the entity instead of `<Entity>Controller`.

### Guides

- **vue/entities:** the scaffold leaves two TODOs in `selecting/` besides the eight `(c)` files (`InputSelector.vue`'s `createDefaults`, `Autocomplete.vue`'s detail line); showing a stored file behind the guard in `<img>` or `<iframe>` has a recipe heading of its own, which the troubleshooting table points to.
- **react:** the card and the setup example say no token manager hides the token from XSS, and point to the trade-offs in the Vue auth guide.

## 6.7.0 — 2026-12-16

### ⚠️ Upgrade notes

- `core`, `vue/entities`: **`searchUrl` defaults to `api + "/search"`**, the counted endpoint every Regira entity controller and mapped endpoint group serves. A trailing slash on `api` is dropped. Before, it defaulted to `api`, the List endpoint, which sends no `count`, so `hasMore`, `loadMore` and paging stopped after the first page, and `searchUnion()` posted to the create route. A config that sets `searchUrl` is unchanged. **An app whose server has no `/search` route sets `searchUrl: api`.**
- `core`, `vue/entities`: **`defaultPageSize: 0` lists every row** in the overviews, the lean overview and the scaffold's paging, as it already did in the service, and the paging shows one page. A config that used `0` to get the default 10 rows sets `10`. A route overview reads a URL without a page size with the size its paging started with, unless it is given a `defaultPageSize` of its own.
- `vue/entities`: **`useRouteOverview` reads URL values typed after the view's search object**: its current one first, then the one it started with.
  - A key holding an array comes back as an array, even for one value (`?categoryId=12` → `["12"]`).
  - A number or a boolean comes back as that type (`?open=false` → `false`), and so do the items of an array of numbers or booleans.
  - A key with no value in the search object keeps its string, as does a value that is not a number.

  A view that compared such a value to a string, or wrapped a single value in an array itself, gets the typed value.
- `vue/entities`: **`useDetails` clears `item`** while another id loads and after a 403 or 404, so a missing item shows no stale row under the "not found" banner. A reload of the same id keeps its item, also after a network error or a 500. The new `isLoaded` is false until the latest load finishes, `new` included: `!isLoaded` means not fetched yet, and `isLoaded && !item` means not found.
- `vue/entities`: **a view ignores an answer that arrives after it unmounted.**
  - A form left while it saved no longer navigates after the insert, nor emits `save`, `update:modelValue` or the final `changeState`. It still reports the outcome to its `feedback`.
  - A details page no longer reports a late failure to an app-wide `feedback`, and a failure names the id it loaded.
- `vue/entities`: **`useFilter`'s `handleUpdate` and `handleReset` emit `filter` with the object just emitted** as `update:modelValue`. After a reset, the payload was the pre-reset model. `handleFilter` still emits the model as it is. The scaffold's `Filter.vue` relays `FilterInline`'s payload as it arrives.
- `vue/ui`: **built-in markup changed.**
  - `btn-default`, `text-muted` and `bg-light` are gone from the built-ins.
  - `DefaultModal`'s header and footer spacing moved from `py-*` utilities into restyleable rules, and its buttons carry `rg-modal__close`, `rg-modal__cancel` and `rg-modal__submit`.
  - `InputSelectorInline` renders one field with its chips inside.

  App CSS aimed at the old classes no longer matches.
- `core`, `vue/entities`: **`EntityServiceBase` leaves owned rows marked `_deleted` out of what `insert` and `update` send**, at every depth, before `prepareItem` runs, so a `prepareItem` no longer sees them. A service needs no filter of its own (one that has it keeps working), and the scaffold no longer writes one. The form's model keeps its marks.
- `core`, `vue/entities`: **`EntityServiceBase` no longer writes the `*Url` fields it resolves into the app's config object**; it keeps them in a config of its own that inherits from it. Code that read `config.searchUrl` from its own object after creating the service reads the service's config instead.

### New

- `react`: **`@regira/modules/react`, new and experimental**: React 19 hooks over the same controllers the Vue composables wrap. It needs React Router 8 with a data router. `react`, `react-dom` and `react-router` are optional peers, so a Vue app installs none of them. There is no UI kit: the hooks hand back state and actions, and the app renders them.
  - **Data views:** `useSearchView`, `useListView`, `useOverviewCore`, `useRouteOverview` (the search in the URL), `useFilter`, `useDetails`, and `useDetailsRoute` (`isForm`, `isFiche`, `hasFiche`, and `overviewPath` back to the overview the app came from).
  - **Forms:** `useForm`, the modal forms `useModalForm` (with `open(item)`) and `useOwnedModal`, the owned-collection editors, and the four auth forms.
  - **Pool:** `usePooledEntity` with `createStore` / `defineEntityStore`, and `preload` / `whenPreloaded`.
  - **Screen and paging:** `useScreen`, one shared, debounced window size (`SCREEN_SIZES` sets the breakpoints for both layers), and `usePaging`, with a budget that halves below the sm breakpoint and `pagedHref`.
  - **App and auth:** `createRegira({ router, lang, auth })` holds the app-wide state. `start()` installs auth in the Vue plugin's order, and `dispose()` undoes it, the axios interceptors included. `RegiraProvider` hands it down and `useRegira` reads it. Also `useLang`, `useAuth` (with `ready`), `useOnAuthenticated`, `useFeedback` / `useAppFeedback` and `useOnline`.
  - **Routing:** routes carry Vue's route names in their `handle` (`entityRoutes`, `useNavigateByName`, `pathByName`). A guard checks `allowAnonymous`, `permissions` and `policy` after each navigation, and `start()` rejects a router without a `forbidden` route.
    - `RouteHandle` types `policy` over the whole `AuthView`.
    - `entityRoutes(config, { Overview })` without a `Form` gives the overview route alone; a `Details` or `Fiche` without a `Form` does not compile.
    - `pathByName` and `useNavigateByName` write an array in `search` as a repeated key (`categoryId=5&categoryId=22`), as the overview reads it, and leave out `null` and `undefined` items.
  - **UI:** a headless `useAutocomplete`, with the Vue `Autocomplete`'s combobox logic and panel placement.
  - The package re-exports `SaveResult`.
  - The guides include a `react.card.md` index card and the dependency set the library is tested against.
- `vue/entities`, `vue/ui`, `vue/online`: the overview, filter, details, form, modal form, collection, pool and preloader composables, `useScreen`, `usePaging`, `useAutocomplete` and `useOnlineChecker` run on **core controllers shared with `react`**. Their API is unchanged. `useOnlineChecker`'s ref is a `customRef` over the shared online state.
- **`@regira/modules/theme.css`**, an opt-in, finished look over Bootstrap 5 for the entity views and modals, in light and dark:
  - a tinted page with surfaces;
  - every selector one field with its chips inside;
  - two-line suggestions, stacked above modals and sticky bars (`--rg-dropdown-z`) and scrolled when long, with a pointer cursor;
  - full-screen modals on phones, with a modal form's buttons as a sticky footer;
  - touch-sized controls under a coarse pointer;
  - `.entity-list--scroll-x` for a list whose rows cannot fit.

  It is framework-free: Vue, React and plain markup import the same file. It re-themes through Bootstrap's variables, the `rg-*` hooks and the tokens `--rg-accent`, `--rg-radius`, `--rg-surface-*`, `--rg-page-bg`, `--rg-control-height` and `--rg-dropdown-z`. The app shell imports it. A React app imports it without `style.css`, which styles the Vue components.
- `_template`: **the attachments slice's `FileManager`** shows an entity's files as folders.
  - Browse, create, rename and move folders; move and rename files; upload into a folder by dropping on the pane, a folder row or a breadcrumb; delete or restore a folder with its files.
  - A file's folder is part of its name (`contracts/2026/nda.pdf`), so it needs no API change. It binds the same `v-model` and saves through the same overrides as the list: `<FileManager v-model="item.attachments" :readonly="readonly" />`.
  - Paths stay unique (`nda (2).pdf`), names compare without regard to case, and a change past the API's 256 characters is refused.

  Its guide is `entities.filemanager.template.md`. A slice scaffolded before gets it with `scaffold.mjs --attachments --force`, which also rewrites `data/Entity.ts`, or by copying `data/paths.ts`, `explorer/**`, the `FileManager` export and `saveAll` / `download` from `data/functions.ts`.
- `_template`: **the scaffold wears the new look.**
  - The overview has a page header, a primary New button and `entity-list__*` rows.
  - The filter and `InputSelector` are one field each.
  - Suggestions offer "Create '…'" and "Browse all".
  - `FormModalButton` shows an avatar and exposes `open()`, and reads `itemDefaults` when it opens.
  - The selector modal shows its selection as a footer chip and opens on a search with `open(q)`.

  The shell's translations add `createItem`, `browseAll` and `selected`, and `scaffold.mjs` names them when an older shell lacks them.
- `_template`, `scaffold.mjs`:
  - `<Entity>` registers the slice in `src/entities/index.ts` (the `--dir` folder's `index.ts`) with `--modal`, `--data-only` and `--no-auth` alike, or prints the step when the file is missing or holds no single plain `plugins` array.
  - `--always-visible` after a `--rel` (or its `--as`) shows that relation's overview column at every width.
  - `--shell` prints the shape of `navigation.navbar`.
  - The slice's `SelectorDropdown` emits `select` on a pick, with the row or `undefined` for the empty option, as `InputSelector` does; filling `v-model` emits nothing. A slice scaffolded before copies the emit and `handlePick` from the template.
- `vue/ui`, `react`: **autocomplete footer and keyboard.**
  - `Autocomplete`'s default slot gets `parts`, the text split around the match.
  - A `footer` slot (`{ q, items, close }`) stays in view. The keyboard reaches it: ↓ past the last result focuses its first action, the arrows, Home and End move between actions, ↑ returns to the input, and Escape or Tab closes the panel. `useAutocomplete` hands back `handleFooterKeydown`, bound on the `.rg-autocomplete__footer`, and `footerIndex`.
  - The panel lines up with the closest `.rg-anchor` around the input before an `.input-group`.
- `vue/ui`:
  - The new icon keys `folderOpen` and `folderNew`; the Font Awesome set adds `folder`, `restore`, `pdf`, `docx`, `xlsx`, `zip`, `csv` and `xml`.
  - `InputSelectorInline` marks a chip added since the last save with `is-new`.
  - `style.css` keeps the panel and list baselines without `theme.css`.
- `core`, `vue/auth`, `react`: the login form returns `failedStatus`, the HTTP status of the last failed sign-in (`401`, `429`, …): `undefined` before a failure, after one without a response, and once a new attempt starts. A form can word a rate limit itself; the stock `LoginForm` shows no text of its own for it.
- Package: `pinia` 4 is accepted alongside 3 (`^3.0.4 || ^4.0.0`). `useAppStore` and `useAuthStore` are typed as pinia's `SetupStoreDefinition`.

### Fixes

- `vue/ui`, `react`: `Autocomplete` / `useAutocomplete` show the newest search only. Closing the panel by Escape, a selection, a click outside or the owner clearing it drops the search in flight and clears the loading row, as does unmounting or a React `<Activity>` hiding it. Unmounting also drops a pending close after a click outside. The input no longer searches again when it regains the focus while the panel is open, and arrow keys no longer log with `console.debug`.
- `vue/entities`: a service factory that throws fails only its own `preload` entry, where it made `ready()` wait for a later batch. A type with no service registered fails with `No service is registered for "Country"…`, not a `TypeError`.
- `core`, `vue/entities`: a details load answered `403` or `404` logs with `console.warn`, not `console.error`. The auth interceptor's `axios error` line for the same response is still an error.
- `vue/ui`: `FileDropZone`'s `isDropping` resets after a drop, even one a child stops, and stays set while the pointer crosses the zone's children. Only a drag carrying files sets it and emits `drop-files`. Every drop on the zone is still cancelled.
- `_template`: the attachments save sets an uploaded file's `newFileName` to its name, so a folder in the name no longer depends on the browser. `download` saves under the current name, without the folder.
- `_template`: an `InputSelector` with `:can-edit="false"` keeps the buttons that open the selected row and each chip, opening it read-only. It still offers no "new" button, and neither does its browse modal: `SelectorModalButton` and `SelectorSearch` take `canEdit` too.
- `_template`:
  - `ListItem.vue` formats the created date in the app's `$culture`.
  - `TheFooter.vue` shows the app's own title, not "© Regira".
  - `scaffold.mjs --no-auth` strips the whole multi-line `onAuthenticated` call and leaves `SelectorSearch.vue`'s comment whole.
  - The scaffolded `Overview.vue` and `Details.vue`, the ejectable `LoginForm` and the shell's `Forbidden.vue` / `Unauthorized.vue` come out Prettier-formatted.
  - `scaffold.mjs --owns` says a shadow FK, with no C# property, needs no client field.
- `core`, `vue/entities`: the warning for a navigation entry that matches no entity config first asks whether the slice's plugin is in `src/entities/index.ts`.

### Guides

- **bootstrap:** a React SPA starts at `regira_modules.react` (`react.instructions` → `react.examples` → `core.examples`), under *Reading order*.
- **entities:**
  - **Access:** `useAccess` reads an empty role list as any signed-in user and an absent entity as nobody.
  - **Service and query:**
    - Custom endpoints use `getFile` / `upload` from `@regira/modules/core`, and `saveAs` to save a download.
    - Only `save()` returns a `SaveResult`.
    - `baseQueryParams` is sent by list and search only.
    - A user-chosen sort is `sortBy?: string | Array<string>`.
  - **Forms:**
    - `FormModalButton` re-reads its row with `details()` before the form opens.
    - `useForm`'s `original` is a copy, and `item` starts as `props.modelValue` itself.
    - The nested owned rows recipe purges both levels on copies.
    - The FK-from-the-route recipe links the defaults for a new item.
  - **Attachments:**
    - The views emit their own array, mutated in place.
    - The `FileManager` goes after the form's section or in a `#files` tab.
    - Toolbar actions go in `overview/Overview.vue`, and app notices through `useAppFeedback()`.
    - The contact-data and address recipes ship no component source.
  - **Shell and setup:**
    - vue-router's active class ignores the query.
    - Per-account state is reset in `onAuthenticationChange`.
    - `--picker` covers rows another aggregate owns.
    - `preloaderPlugin`'s `install` does nothing.
  - **Advanced example:** the Vehicle's interventions are a related list, saved by their own service, not an owned collection.
  - **Scope:** licensing is a back-end concept: the front end has no license key, and neither the guides nor `scaffold.mjs`'s owned-child hint count registrations against a budget.
- **auth:**
  - Resend a confirmation through the API's `UserControllerBase<TUser>`.
  - A signed-out deep link shows its 401 banner behind the login modal until the fetch after sign-in.
  - A reload with a stored token shows the shell's login modal until `validateToken` resolves.
- **security:** the sign-up section says a taken name answers `200`, as a new one does, so a stranger cannot learn which addresses are registered.
- **http:**
  - `createQueryString` sends `null` and `undefined` as text; clean a search object with `cleanQueryParams` first.
  - The download example saves the file with `saveAs`.
- **core:**
  - `getFile` returns the Blob, and `saveAs` downloads it.
  - The declaration comments cover `defaultPageSize`, `list`'s page size clamp, `SaveResult`, `FeedbackView.error` and `getFile`.
  - `toFeedbackError` starts each segment of the server's field keys lower-case, under *Errors of a failed request*.
  - `IConfig.defaultPageSize` is required, with `DEFAULT_PAGESIZE` (10) as the usual value, in its declaration comment and the entities and React guides.
  - `IConfig.baseQueryParams` goes under the search object, which wins per key, so a filter the client must not lift belongs on the API: in its declaration comment, the entities signatures and the config doc.
- **react:**
  - The examples pass `clientApp`, which is optional, to `createRegira`.
  - A new example edits owned rows with `useListItemInput`.
  - A dev API proxy goes in `vite.config.ts`.
  - The route names `entityRoutes` gives are the key as written (`productForm`).
  - A details answer carries every registered include.
  - An anonymous visitor on a protected page only sets `authRequired`.
  - Some core symbols are imported from `@regira/modules/react`.
  - *The finished look* lists the dialog markup `theme.css` styles, the `modal-backdrop` that dims the page, and the classes of the suggestion panel, its listbox and its options; the modal and combobox examples carry them.
  - The finished look needs `bootstrap` 5.3 beside the tested set.
  - `FeedbackView` names the `FeedbackStatus` values, and says `error` is a message or a field map.
  - `useDetails` loads archived rows too.
  - The overview hooks' signatures show the core inputs they take: `searchObject` is required, `{}` for none.
  - *Pool* keys stores and services on `Product.name`, which the pool's own keys match, and keeps the names unique in a production build: entity classes in the entry chunk, or `keepNames`.
  - *What does not exist in React* names the `entity-attachments` slice and points to the framework-free *Files in the creating request* recipe.
  - The overview hooks' `applySave` and `applyRemove` change the server only, and `handleSave` and `handleRemove` show the result.
  - Without `confirmSelection`, each arrow key in `useAutocomplete` selects and fires `onSelect`, so a picker whose selection acts at once sets it.
  - A search view with `append` and its filters in the URL passes `handler: () => view.searchHandler(true)` to `useRouteOverview`, and `loadMore` and `searchHandler` say what each fetches.

## 6.6.3 — 2026-11-18

- Scaffold: Fix: the `--owns` slice's `Overview.vue` translates its button titles and placeholders, and its ↺, × and +
  buttons carry an `aria-label`, like the other templates.
- Guides — `onAuthenticationChange` says when it fires: on each change of `isAuthenticated` (sign-in, restored token,
  sign-out, expiry), not on a first load without a token, and once at startup when `enabled: false`.
- Guides — `--rel` says it writes no form picker: the run prints the `<…InputSelector>` line to add to `details/Form.vue`.
- Guides — a `clientApp` that is not the API's JWT audience fails at sign-in: the API answers `400`
  (`Regira.Security.Authentication.Web` 6.6.3), which the login form shows as a failed sign-in, where the guides said
  every later call answers `401`.
- `utilities` / `io`: Fix: `resizeByScale`, and so `ImageHelper.resize`, lets the browser scale: a first draw to a canvas of
  at most 4096 px per side, then halving draws to the target size. A photo larger than the browser's canvas limit
  (iOS Safari: 4096 × 4096) no longer comes out blank, and a transparent PNG or WebP keeps its transparency when it is
  resized to a type that has one (`options.type`; the default output is JPEG).
- `utilities` / `io`: Fix: `imageToBlob`, and so `ImageHelper.getBlob(image)`, answers an image of `blobToImage` with
  the Blob it was made from and decodes a `data:` source instead of fetching it (an image on another `blob:` URL is
  still fetched, and is drawn to a canvas and encoded, as PNG unless a `type` is asked, when that fetch fails or a
  `type` is asked), so a `Content-Security-Policy` whose `connect-src` leaves out
  `data:` and `blob:` no longer stops it. `blobToImage` releases its object URL once the image has loaded or failed,
  so an image no longer stays in memory until the page unloads; the image still draws and converts, but its `src`
  loads nothing more.
- `utilities`: Fix: `resize` draws the source image; it drew its empty helper canvas onto itself, so the result was blank.
- `vue/ui`: Fix: `DefaultModal` is a `role="dialog"` with `aria-modal="true"`, named by its title (`aria-labelledby`; a
  `title` slot gets the id as `titleId`). Tab and Shift+Tab stay inside it, and the page behind it no longer scrolls
  while a modal is open; nested modals give the scroll back once, when the last one closes. The ejectable copy in
  `_template/ui` carries the same.
- `vue/lang`: Fix: `LangSelector` renders a `<button type="button">` per language, with `aria-pressed` on the current
  one, so a keyboard reaches it. The `rg-lang-selector` hook and the `select` event stay.
- `vue/online`: Fix: `useOnlineChecker()` returns one shared ref everywhere, outside a component's setup and without the
  plugin too; it follows the browser's `online`/`offline` events and is made on first use, so an import has no side
  effect. The plugin provides that same ref. It is writable, so an app can set it from its request results.
- `core` / `vue/entities`: New: the entity views' own feedback texts ("Saved", "Saving {title} failed", "Not allowed",
  …) pass through the translator `toFeedbackError` uses — the app's `useLang` messages, or its `setErrorTranslator` —
  with the English text as the key and the fallback, and `{title}` / `{id}` as args. Without a translation nothing
  changes. A translation an app already keeps under one of these keys (`Saved`, `Deleted`, `Not found`, …) for
  another purpose now shows in the views' feedback too.
- `vue/entities`: Fix: `useModal` reports a row it could not open when the request got no response (a network error);
  it threw while building the message instead.
- Guides — `--rel` says the relation filters land after the placeholder `searchObject.title` input in `FilterAdv.vue`,
  which stays to be rebound or removed like every placeholder.
- Guides — *Owned rows with a relation and scalars* wires Enter on the add-row picker: a `@keydown.enter` on its column
  adds the row once a product is picked, as the prose said, where only the scalars carried one.
- Guides — `utilities.signatures` says `imageUtility.resize(img, n)` makes an n × n image without keeping the aspect
  ratio, that `[w, 0]` or `[0, h]` keeps it, and that `ImageHelper.resize` bounds the longest side.

## 6.6.2 — 2026-11-11

- Guides — the signature line and doc comment of `fieldMessages` say it takes the model's field name, as `toFeedbackError`
  starts each segment of the server's keys lower-case (`CategoryId` → `categoryId`), and only its first letter
  (`VATNumber` → `vATNumber`).
- Guides — the startup order marks `isOnlinePlugin` as optional, as the shell template leaves it out, and the setup's
  plugin table lists it: without it `useOnlineChecker()` reads `navigator.onLine` once. The entities card lists the
  `formatDateTime` tokens: no weekday or month names. A `--rel` to a string-keyed slice still gets `number` keys from
  the scaffold, and the gotcha says which fields to type `string`.

- Scaffold: New: the generated `InputSelector` takes a `multiple` attribute. `v-model` then holds an array and
  `v-model:idsValue` replaces `v-model:idValue`; the selected rows show as chips, and `@select` fires on every change
  (the added row, or `undefined` when a chip is removed). Without the attribute the control behaves as before. A
  slice scaffolded earlier keeps its own copy: copy `selecting/InputSelector.vue` and `selecting/Autocomplete.vue`
  from the template to use it.
- Scaffold: Fix: the generated `InputSelector` takes `null` on `v-model:idValue`, as the API sends a nullable FK, so a
  model can type it `number | null`; vue-tsc refused that before. A slice scaffolded earlier changes `idValue?: number
  | string` to `idValue?: number | string | null` in its own `selecting/InputSelector.vue`.
- `vue/ui`: New: `Autocomplete` takes `confirmSelection`: the arrow keys only highlight a result, and Enter or a click
  selects it. Once the results are in, Enter or a click outside the control also selects a result whose exact text is
  typed, and Enter with nothing to select leaves the panel open. The generated `InputSelector` passes it on, and its
  `multiple` picker always sets it.
- `vue/ui`: New: Escape closes `Autocomplete`'s result panel and clears text that selected nothing, without selecting; a
  modal around the control stays open until the next Escape. `useAutocomplete` returns `handleEscape` for skins.
- `vue/ui`: Fix: with nothing selected, an arrow key on `Autocomplete`'s closed panel searches and opens it instead of
  selecting a row nobody can see.
- `vue/ui`: Fix: `Autocomplete` decides whether to open above its control from the height the panel wants. It measured
  the panel at the limit it had already been given, so a long list could stay below as a sliver cut off by the screen,
  a panel that had flipped dropped back below when the page scrolled, and the `Loading...` row made a short list flip
  while it fitted below or bounced a panel on every keystroke.
- `vue/ui`: Fix: the arrow keys scroll `Autocomplete`'s result panel to the row they reach, and no longer throw while
  results are loading.
- `vue/entities`: Fix: `filterIsActive` no longer counts an empty array as an active filter.
- `vue/entities`: `useSearchView`, `useListView` and `useOverviewCore` hand `items` a new array after a save, a delete or
  a loaded page (`handleSave`, `handleRemove`, `loadMore`) instead of editing the array on screen. A shallow
  `watch(items)` now fires on each, and code that kept the old array keeps a stale copy: read `items.value` again.
  An array of rows assigned to `items` is kept with each row's raw object in place of its reactive proxy, as Vue's
  own array writes keep it, so code that holds that array finds the raw rows in it.
  The logic of the feedback, the overview and the route overview, the pool, the details page, the form, the
  owned-collection editors, the language state and auth (the store's state, `onAuthenticated`, `routeAllows`, the
  axios interceptors, the login and password forms) now runs in the framework-free core; the exports and types of
  `vue/ui/feedback`, `vue/entities`, `vue/lang` and `vue/auth` are unchanged.
- `core`: New: `@regira/modules/core`, the part of the Vue modules that needs no framework, for an app without Vue —
  the entity model and `EntityServiceBase`, navigation, the shared axios instance, the service container
  (`defaultServiceProvider`), the formatters, `AuthService` (with `IAuthService` and `IAuthData`) and the token managers, `translate`/`formatText`, and
  `toFeedbackError` with `fieldMessages`, `fieldLabel` and `setErrorTranslator`. The `vue/*` entries export the same
  modules and instances as before, so a Vue app changes nothing. Without a framework layer, `toFeedbackError` shows
  a validation message as the server sent it until the app sets a translator.
- Package: `vue`, `vue-router` and `pinia` are optional peer dependencies, so npm no longer installs them into an app
  that does not use the Vue modules. ⚠️ Upgrade: an app that never listed them in its own `dependencies` adds them
  there: `vue-router` when it imports `vue/ui`, `vue/entities` or `vue/auth`, and `pinia` when it uses `vue/auth`,
  `vue/app` or the entity stores. The known-good dependency set in the entities setup guide already lists all three.
- `vue/auth`: Fix: `AuthData` decodes the token's payload as base64url over UTF-8, as a JWT carries it. A bare `atob`
  threw on the `-` or `_` a claim's bytes produce at some offsets, so signing in failed although `POST auth` answered
  200, and it read a non-ASCII claim (a display name such as "Zoë") as Latin-1.
- `vue/auth`: Fix: the store's `refresh(o?)` takes its query object as optional, as the auth service does, so
  `authStore.refresh()` type-checks; `IDefineAuthStore` and `IAuthStore` declared it required.
- Guides — the *Paging* pattern and the entities card name `useSearchView({ append: true })` with `loadMore()` and
  `hasMore` for a list that grows as the reader scrolls.
- `vue/ui`: New: `LoadMore`, the "Show more" button under an `append` list that is also its infinite-scroll sentinel:
  `<LoadMore :has-more="hasMore" :load="loadMore" />` loads the next page as the reader scrolls near it or clicks it,
  waits for the page before it loads again, follows a page that leaves it in view with the next one, and falls back to
  the button without `IntersectionObserver`. `label` and `rootMargin` props, `loadMoreDefaults`; ejectable with
  `scaffold.mjs --ui LoadMore`.
- `vue/entities`: Fix: `debouncedSearchHandler` takes `resetPaging?: boolean`, as `searchHandler` does and as the
  implementation already forwarded, so a debounced keyword box on an `append` list can start the list over
  (`debouncedSearchHandler(true)`) instead of fetching every page on screen again.
- Scaffold: Fix: `--attachments` lifts the owner's `attachments` into `EntityAttachment` in its `toEntity`, so a row
  read from the API has its `fileName` (a getter); the model typed the rows as `EntityAttachment` while they stayed
  plain objects. The manual wiring steps it prints name the lift too.
- Scaffold: New: the shared `entity-attachments` overview has an `extra` slot beside each row (`{ row, readonly,
  change }`), for an extra field on the link (a featured flag, a caption) without editing the slice.
- Guides — the front-end URL contract adds the API prefix with `UseCentralRoutePrefix(new RouteAttribute("api"))`,
  where its `RoutePrefixConvention("api")` line did not compile; the entities card says to set a code-side filter in a
  handler of your own, passed to `useRouteOverview({ handler })` and called from the scaffold's `onAuthenticated` line,
  which calls `searchHandler(false)` directly; the attachments wiring lists four edits, the `toEntity` lift included.

## 6.6.1 — 2026-10-28

- `vue/auth`: Fix: the plugin no longer re-validates the token in a tight loop. Its timer waits at most 2^31-1 ms
  (24.8 days), where a longer lifetime overflowed it and the browser fired it every few milliseconds (about 250
  `POST auth/validate` a second per tab). `AuthData.expires` takes a token's lifetime from `iat` when it has no
  `nbf`, where `exp` alone read as the epoch timestamp and looped the same way; a token with neither, or without
  `exp`, starts no timer, and signing out stops it.
- `vue/auth`: New: the account components take their text as props, English by default, so a translated app uses them
  as shipped: `labels` on `LoginForm` (`LoginFormLabels`), `ChangePasswordForm` (`ChangePasswordFormLabels`),
  `ResetPasswordForm` (`ResetPasswordFormLabels`) and `LogoutForm` (`LogoutFormProps`), `LoginModal` hands its
  `labels` to its default form, and `ForgotPasswordModal` takes a `title`. ⚠️ Upgrade: `LogoutForm` reads
  "Sign out {name}" by default, where it read "{name} afmelden"; a Dutch app passes `:labels="{ signOut: '{name}
  afmelden' }"`.
- Scaffold: the shell's account screens pass their forms translated `labels` (`App.vue`'s `LoginForm`,
  `views/AccountView.vue`'s `ChangePasswordForm`, `views/ResetPasswordView.vue`'s `ResetPasswordForm`) and the
  recovery modal a `title`, from 15 new keys in `translations.json` (`password`, `signingIn`, `forgotPassword`,
  `forgotPasswordTitle`, `signInFailed`, `lockedOut`, `notConfirmed`, `currentPassword`, `newPassword`,
  `confirmPassword`, `passwordsDontMatch`, `passwordChanged`, `changePasswordFailed`, `passwordReset`,
  `resetPasswordFailed`), which `--no-auth` leaves out with the other account texts. ⚠️ Upgrade: copy the `:labels`
  and `:title` bindings from the three files and add the keys.
- `vue/entities`: New: `useSearchView({ append: true })` grows the list instead of turning pages. `loadMore()` adds the
  server's next page below the rows on screen and `hasMore` says whether there is one; a refresh (`searchHandler()`)
  fetches every page on screen again, one request per page, so the list keeps its length and the reader's place.
  `loadMore()` fetches the last page again before the next one and drops the rows already shown, so no row shows
  twice and rows that moved up because a row left the server's result since (up to a page of them, a row the screen
  keeps included) are not skipped; a list that drifted further is realigned by a refresh. It does nothing while a
  search runs. `pageSize` must stay within the API's `MaxPageSize`.
- `vue/entities`: Fix: a save or delete (`applySave`, `applyRemove`) that starts while a `useSearchView` search or a
  `useListView` fetch runs no longer drops that fetch's rows, which left the previous filter's rows on screen under the
  new one.
- Guides — the entities card says `service.save()` returns `{ saved, isNew }`, not the API's `{ item }`; the
  front-end bootstrap's multilanguage bullet points to the account forms' `labels`; `ui.customize`'s *Built-ins that
  hide their own text below a breakpoint* is a heading, so the `ui.signatures` pointer to it resolves.
- `vue/entities`: New: `liftDates(item, ...fields)` (with `DateKeys<T>`) converts the named ISO-string fields of an
  item to `Date`, in place, for a service's `toEntity`. It converts only a string, so a second call changes nothing,
  and it takes only fields the model types as `Date`, so a `DateOnly` string field is a type error. New:
  `IConfig.canWrite?: () => boolean`, whether the signed-in user may create, edit and delete the entity; the
  scaffolded views read it. Fixes: the overview's `handleRemove` lowers `itemsCount` (never below 0) and `handleSave`
  raises it for a new row, so the result count and the paging follow a delete or an add without a fetch; a new row
  that a fetch settling after the save already brought is replaced, not listed twice.
- Scaffold: new flags `--modal` (`isComplex: false`, with the advanced-filter toggle kept on in `filter/Filter.vue`)
  and `--data-only` (`config/`, `data/`, a `setup.ts` without routes and an `index.ts` without views; refused with
  `--rel`, `--owns`, `--attachments` and `--modal`). `overview/Overview.vue` and `details/Details.vue` read
  `config.canWrite`: while it answers `false` there is no "New" button, and the rows and the form are read-only.
  `config/config.ts` shows the `canWrite` line commented out, and `data/EntityService.ts` points to `liftDates`. The
  header search's placeholder is one translation, `searchIn` ("Search {title}"), so a language can place the title
  itself, where two joined translations read "Zoeken Opleidingen". Fix: the overview's "New" button of a modal entity
  re-runs the search on `remove` as it does on `save`, so a row created and then deleted in the same modal leaves the
  list. ⚠️ Upgrade: copy the `canWrite` computed and its bindings (`overview/Overview.vue`, `details/Details.vue`), the
  New button's `@remove="searchHandler(false)"` (`overview/Overview.vue`), the placeholder
  (`entity-navigation/NavSearch.vue`) and the `searchIn` key.
- Scaffold: the `entity-attachments` slice can replace a file. Each row has a replace button (`replaceFile`) that stages
  the new file in place, keeping the row's position. On the owner's save a stored row `PUT`s the file to
  `{api}/{id}/files/{linkId}` and takes its name; a row that is not saved yet just swaps its staged file.
  `useEntityAttachments` returns `triggerReplace(row)` and `handleReplace(row, file)`, and the shell's translations add
  `replaceFile`. ⚠️ Upgrade: copy `data/functions.ts`, `overview/Overview.vue` and `overview/ListItem.vue` from the
  template, and add the `replaceFile` key. Re-scaffolding with `--attachments --force` instead overwrites every file
  of the shared slice, a customised `data/Entity.ts` included.
- `vue/auth`: Guide: a public storefront with on-demand sign-in, as code — an app-wide request flag, the gate that
  reads it beside `isRequired`, and the `@close` that drops it.
- Guides — `ui.customize` names the two places a built-in needs `!important` (the `FormSection` header bar and the
  labels hidden below a breakpoint), and the Tabs signature says an icon tab hides its title below `lg`; the
  `AuthData` signature names the claims `displayName` and `culture` come from; the type-import advice for slices
  covers an import beside a value import from the same barrel; the permission-gated UI recipe sets `config.canWrite`;
  the worked examples' `ListItem` forwards `remove` from its `FormModalButton`; in the recipe for owned rows with a
  relation and scalars, Enter in an add-row scalar adds the row instead of submitting the parent form.
- `vue/entities`: New: `FormIn.afterInsertRoute?: (saved) => RouteLocationRaw`, the route an insert goes to once
  saved, in place of the form's own route with the new id. It replaces `/new`, so Back skips the emptied form, and a
  popup form does not use it. A navigation in a `@save` handler cannot do this: the form's own route replace runs
  after the emit and cancels it.
- Scaffold: new `--no-filter` after a `--rel` (or its `--as`) leaves that relation's advanced filter out — no
  `SearchObject` field and no `FilterAdv.vue` control — for an API whose `SearchObject` cannot filter on it, where a
  parameter it lacks answers every row. The `--owns` wiring hint for `toEntity` names the child model's import.
- Scaffold: `overview/Overview.vue` opens with a page heading, the config's `overviewTitle`. The shell's header hides
  the entity menu and the search while auth is enabled and nobody is signed in, so a search from the sign-in or reset
  page opens no page that answers 401; an app with public (`allowAnonymous`) entity pages drops the two `v-if`s. ⚠️
  Upgrade: copy the heading (`overview/Overview.vue`) and the `NavBar` and `NavSearch` guards (`layout/TheHeader.vue`).
- Guides — the upload-rights recipe sends the files of a user who may create the owner but not update it inside the
  create (_Files in the creating request_); the `FormLabel` import line says it is a caption below its input; the
  `vue/auth` sign-up warns to link a new account to an existing record only by a confirmed e-mail address or a stored
  external login, and the on-demand sign-in recipe says to drop the header's two `v-if`s for public pages.
- `vue/ui`: **Type change:** `Tab.create(key, values?)` types `values` as `Partial<Omit<ITab, "key">>`, where it took
  any `object`, so a misspelt tab field is a type error: an object literal with a key `ITab` lacks no longer compiles
  (TS2353); drop the key. Every documented call passes only `ITab` keys.
- Scaffold: `selecting/SelectorDropdown.vue` takes a `placeholder` prop, the text of its empty option (empty when not
  given). ⚠️ Upgrade: copy the `defineProps` line and the `{{ placeholder }}` in the empty `<option>`.
- Guides — an `OverviewEmits` interface with a body declares only the events it lists at runtime, so it lists the
  inherited events the component emits too, or Vue warns on each (the gotcha row, the advanced example's lists and the
  scaffold's `selecting/SelectorList.vue`); the `ConfirmButton` props comment names its exposed `open()` / `close()`.

## 6.6.0 — 2026-10-20

- `vue/auth`: **behaviour change — `$auth.isRequired` is the route-driven `isRequired`** (it was the sticky
  `authRequired` flag); **behaviour change — the route guard re-checks the page on screen on every new token**, so a
  page the new identity may not see goes to `forbidden`. New: `routeAllows(route, store)`, `LoginModal`'s `showClose`,
  a typed `close` on `LoginModal`/`ForgotPasswordModal` (`LoginModalEmits`, `ForgotPasswordModalEmits`),
  `useLoginForm().isNotAllowed` (unconfirmed account). `siteName` on `forgotPassword` is `@deprecated`. Fixes:
  `isLockedOut` clears on a new attempt; `LoginForm`'s inputs get ids, names and valid `autocomplete` tokens.
- `vue/ui`: **behaviour change — `DefaultModal` focuses its dialog on open** (Esc closes it at once) and gives focus
  back on close; **behaviour change — `FormSection`'s body is padded** (`--rg-form-section-padding`, `0` for flush);
  icon-only buttons get accessible names; `ConfirmButton` renders no `name` attribute (it carried the icon name, so a
  `button[name=delete]` selector needs a hook of its own). `footer-submit-button` passes `handleSubmit` (`handleClose`
  there is deprecated); ⚠️ an ejected `DefaultModal` that declares `ModalSlots` passes it too, or TS2345. Fixes:
  `toFeedbackError` lower-cases each segment of a nested field key; `DateInputEmits` is `Date | undefined`.
- `vue/entities`: **behaviour change — a save refused with any `4xx` reports "Saving failed: …"** ("Server error" is
  left to a `5xx` or no answer). New: `EntityServiceBase.patch(id, changes)` (JSON merge patch; optional on
  `IEntityService`, required on `IPoolService`; ⚠️ a subclass with its own `patch` of another shape fails with TS2416),
  `useForm().failure`, `PoolCache.clear()`, `InputSelectorInline`'s `readonly`. Fixes: `useOwnedCollection` leaves an
  unset collection unset (a save deleted every row); it and `useListInput` keep two appends in one tick and negative
  temp ids; a refused save keeps its `_deleted` marks, since `prepareItem` works on a shallow copy (protected
  `copyForSave`), not the caller's object; an `undefined` search field keeps its `baseQueryParams` default.
- `vue/http`: Fixes: an error without a request or response (a network failure) passes the blob-error interceptor
  unchanged, where it threw a `TypeError`; a JSON-typed blob error body that does not parse (an empty
  `application/problem+json`) stays a Blob and the request still rejects, where the download never settled.
- `vue/online`: **behaviour change — `useOnlineChecker()` inside a component's `setup` returns the plugin's live
  ref**, so the component re-renders when the connection changes; outside `setup`, or without the plugin, it returns
  a ref seeded once from `navigator.onLine`, as before.
- Scaffold: **behaviour change — Enter in the owned editor's add row no longer submits the parent form**; `Roles.ADMIN`
  is `"Administrator"`; navigation hides what `routeAllows` refuses; Details reloads when another account signs in, and
  Details, Overview and `SelectorDropdown` clear the previous account's rows first (a reload refused for the new
  account left them on screen); staged attachment previews release their object URLs when the rows are re-mapped;
  sign-out clears the pool; the sign-in modal shows no X while sign-in is required;
  icon-only controls get `aria-label`s (new keys `edit`, `clear`, `filter`, `select`, `remove`, `download`, `menu`);
  the language is remembered without auth too; the shell sets `strictPort` and `"culture"`; `--owns` declares its
  fields on the parent and prints the `toEntity` lift; string-key slices pass `vue-tsc`; attachments rows carry
  `newBytes`; `--picker` chips take `readonly`; `InputSelector` survives a `403`; the advanced filter's Cancel closes
  it; a self `--picker`, a `--dir` outside `src/`, an `--owns` folder clash, a non-PascalCase `--owns`, a `--plural`
  that is not a lower-case kebab-case folder name or a value flag without its value (`--api --no-auth`) stops before
  writing; the catch-all redirect passes `params: {}` (vue-router 5 warned R0100 on every unknown URL); an `--owns` name
  that already ends in a plural `s` (`PartyContactDetails`) keeps it as its folder name, where it got `-detailses`; the
  advanced filter's title and buttons are translated (new key `advancedSearch`); the header search pushes no empty `?q=`,
  which made the overview report active filters; `SelectorList` declares its emits in `OverviewEmits`' tuple shape, so
  an added event keeps the inherited ones; the sample form field has an `aria-label`. ⚠️ Upgrade:
  copy `hasAccess` (`entity-navigation/functions.ts`), the `onAuthenticated` lines and their import
  (`overview/Overview.vue`, `details/Details.vue`), the cleared `items` in the load's `catch`
  (`selecting/SelectorDropdown.vue`), the `try`/`catch` around the load (`selecting/InputSelector.vue`), the
  `:show-delete` test (`details/Form.vue`), the re-map's `revokeObjectURL` (`entity-attachments/data/functions.ts`),
  the add row's `@keydown.enter.prevent` (owned `Overview.vue`), the modal's `@cancel`, translated `title` and `labels` (`filter/Filter.vue`), the `query` (`entity-navigation/NavSearch.vue`), the `Emits` (`selecting/SelectorList.vue`), the
  redirect's `params: {}` (`router/routes.ts`), the pool clear in `onAuthenticationChange` (`main.ts`) and the new
  keys.
- Guides — corrected and extended (also JSDoc, READMEs and template comments): sign-up, confirm and reset links, own
  sign-in endpoints, token storage, first-load `401`/`403`s; owned rows, route pre-fill, permission-gated UI,
  attachments, patching; eager route imports and the not-found redirect; http downloads and uploads; an offline outbox
  and the live online flag; the refresh query string, `TabContainer` mounting only the active tab, `FormSection`'s
  `!important` header, `isComplex` apart from the licensing count, a labels editor without `vuedraggable`, and an extra field on the attachment link.

## 6.5.0 — 2026-10-04

- `vue/ui`: **`toFeedbackError` translates validation errors.** Every field message of a 400 is looked up in the
  app's `useLang` messages, so a server validator can return a translation key (`ValueTooLarge`) instead of a full
  message: a key found there shows its translation, in the active language and else the fallback one, with `{name}`
  placeholders filled from the error's `args` in the body's `errorDetails`, whatever the case of their names. Any
  other message shows as the server sent it, as before. Every entity form and overview gets it through
  `toFeedbackError`. The bare field map and the ProblemDetails `errors` are read as before, and a field `errors`
  lists that `errorDetails` does not name shows too; an `errorDetails` entry in another shape is left out on its own, one without a
  key counting as the whole entity's. Keys alike once lower-cased share their messages, from either source, where in
  `errors` the later one replaced the earlier. An app that translates
  with another library sets its own translator once with `setErrorTranslator((message, args) => …)` — for vue-i18n,
  `te(key) ? t(key, args) : undefined` — and `undefined` restores the `useLang` default; a translator that throws is
  logged and the message shown. A field named like a member every object has (`Constructor`, `ToString`) is keyed like
  any other.
- `vue/lang`: `formatText(input, args, { ignoreCase: true })` fills a placeholder whatever the case of its name and
  its arg's, as `toFeedbackError` does with a server's args. A value is inserted as written, where one holding `$&` or
  `$1` was rewritten, a placeholder whose name holds a regular-expression character such as `.` or `+` is filled, and
  only the args' own names count, so `{constructor}` stays as written.
- `vue/ui`: **`fieldMessages(error, name)` reads one field's messages** from a field map — `feedback.error`, or a
  client-side map — as an array, empty when the field has none or the error is text or unset. It reads the map's own
  keys only, so a field named like an object member (`constructor`) no longer finds the inherited one, as
  `feedback.error[name]` does. The `entities.patterns` form example's `fieldError` reads through it.
- Guides (`vue/ui`, `vue/lang`, `vue/entities`): the 400 an Entities API answers is a ProblemDetails, with
  `errorDetails` for a rule refusal, and `ui.instructions` → feedback describes how its messages pair with
  translation keys.

- `vue/entities`: **`useForm`'s `changeState` ends a refused write in `error`, and only there.** Every write
  emitted its success state from a `finally`, so a delete the server refused — a validator's `400`, a `409` while
  the row is still referenced — reported `error` and then `removed`, and a failed save or restore `error` and then
  `saved`. A consumer keyed on the last state read the refused write as done. A write now emits `pending`, then
  `saved` or `removed` when it succeeded and `error` when it did not. The scaffold's
  `isLoading = $event == FormStates.pending` binding behaves as before. A save or delete whose promise rejects
  without a reason ends in `error` too, where it threw from its own error handler and left the feedback pending.
  A save or restore the server took ends in `saved` even when the form's own work with the answer throws — the
  error is logged and the handler resolves — where it reported `Server error` and `error`. A `404`, `409` or
  `500` shows the server's `detail` also when its body lists errors, where it showed the request's own message.
- `vue/ui`: `ErrorSummary` keys each message of a field by its position, so a field whose messages repeat one
  text no longer trips Vue's duplicate-key warning. Its summary buttons are disabled, and the popup button hidden,
  while there is no error to show — none, an empty map, a map whose fields hold no message, or an empty string — as
  for every failure `Feedback` shows without a field map (a `404`, `409` or `500`), and the summary lists only the
  fields that hold a message.
- Guides (`vue/entities`): a refused delete can be a validator's `400` with an error map, beside a `409` or `403`.
  The failure table in `entities.patterns` covers the delete handlers, and its `fieldError` example shows every
  message of a field. The overview's `applyRemove` is described as it reports — under `Removing <title> failed`, with
  no per-status mapping — and the note under the form example gates the button on `feedback.isPending`, as the example
  does.
- `vue/ui`: the barrel exports the `FeedbackError` and `FeedbackIn` types, so `toFeedbackError`'s return type and
  `fail()`'s error argument import from `@regira/modules/vue/ui` like the functions; a type import from there failed
  with TS2724. `vue/ui/feedback` still exports both.
- `vue/ui`: **`Feedback` heads each field of a failure by its label.** The field-error list showed each raw key
  (`dueDate`) as its heading, and an error that belongs to no one field under an empty one. The new `fieldLabel(name)`
  translates the key as the messages are — through `setErrorTranslator`'s translator, else the `useLang` messages — and
  else writes it in words: `dueDate` reads "Due date", a foreign key `categoryId` "Category". The errors under the key
  `""` show without a heading. A form that shows each field's errors at its input with `fieldMessages` sets the new
  `hideFieldErrors` prop, so the summary keeps only the message, a text error and the `""` errors. The scaffolded
  slices keep the list, since their forms show field errors nowhere else; the `entities.patterns` form example sets the
  prop.
- `vue/ui`: `Paging`'s page-1 link drops the `page` parameter from the query; it deleted `p`, which the links never
  set, so the first page kept `?page=1`.
- Package: the build runs on `prepack`, before `npm pack` and `npm publish` and when installing from git, instead of
  on `prepare`, so installing a packed tarball no longer meets an install script npm asks to approve. A registry
  install never built.
- Scaffold: a `--rel X --as y` slice's eager-load hint names the navigation, `q.Include(x => x.Y)`, where it named the
  related class.
- Scaffold: `--shell` sets `config.json → api` to `/api` and writes a Vite proxy forwarding `/api` to
  `https://localhost:7001` with `xfwd`, so the SPA calls its own origin in development as in production. It wrote
  `https://localhost:7001` as the development API and no proxy, which matched neither setup in *The URL contract*:
  against an API serving its controllers under the `api` prefix, every call 404'd. The scaffold says to point the proxy at the API's launch URL.
  The `entities.setup` config examples follow.
- Scaffold: `--shell --no-auth` leaves out the `#loginModal` host in `index.html` and the sign-in, account and
  password-recovery texts in `translations.json` (`signIn`, `signOut`, `account`, `username`, `resetPassword`,
  `recoveryMailSent`, …), which nothing in a no-auth app shows.
- Scaffold: `--shell` writes no `loginUrl` in `config.json`. Its placeholder, `https://accounts.example.com/auth/`,
  reached the auth plugin as the login endpoint, so a scaffolded app with sign-in posted every login to a host that
  does not exist instead of to the API's `auth`, the default the guides tell an app to keep. The scaffold says to set
  `clientApp` to the API's JWT audience, and the `entities.setup` config examples drop `loginUrl` too; the minimal
  runtime-config example sets `api` to `/api`, as the shell does.
- Scaffold: `--shell --no-auth` leaves out `infrastructure/permissions.ts`, whose role and permission names only
  `user-plugin.ts` reads, and the `/401` "please sign in" page, `views/Unauthorized.vue`, with its route.
- Scaffold: a slice's `FilterAdv.vue` passes its reset `IconButton` only the props it declares; `:showText="true"`
  reached the `<button>` as a `showtext` attribute. The `entities.examples` and `entities.advanced.example` filters
  drop it too.
- Scaffold: `--shell` installs `loadingPlugin` without an image, so every loading state shows the built-in spinner.
  It passed a transparent 1×1 GIF as `img`, which replaces the spinner, so loading showed nothing. The
  `entities.setup` bootstrap and plugin table, and the `vue/ioc` example, no longer pass an image either: `img` is
  optional, for an app that brands the indicator. A `--no-auth` `routes.ts` drops the comment about the sign-in modal.
- Scaffold: `--shell` writes a placeholder `public/favicon.svg` and links it from `index.html`, so a page load no
  longer logs a 404 for `/favicon.ico`.
- Scaffold: a slice's `config.ts` sets `api` and `searchUrl` only; it also restated `saveUrl`, which defaults to
  `api` like every other URL. The `entities.examples` configs drop the restated URLs too. A comment in `Form.vue` no
  longer writes a closing `FormSection` tag, which edits matching the markup by text took for the real one.
- `vue/entities`: `InputSelectorInline` takes `labels: { remove, restore }` for its delete button's title, which was
  the untranslatable lower-case `remove` / `restore`; it reads "Remove" / "Restore" by default.
- Guides (`vue/entities`, bootstrap): *Item hydration* says a `DateOnly`/`TimeOnly` field stays a string, since a
  `Date` sent back answers 400. The form checklist explains a save that sends nothing: the browser's own validation
  stops the submit before `useForm` runs. The advanced example gates on `hasRole`, as the auth card says, and
  names its routes and icons by `config.key`, as the scaffold does, where it used `Entity.name`, which a production
  build minifies, so its route names stopped matching `config.json → navigation` and a route pushed by name; it names
  the other slices' icons by their key, so it imports their models as types only. Bootstrap step 7 says any drivable browser verifies the app, Playwright
  among them.
- `utilities`, `extensions`: **`stringifyDate` — so `dateExtensions.use()`'s JSON dates — writes a half-hour or
  45-minute time zone correctly.** It wrote the offset as hours divided by 60 (`+5.5:30` in India, `-2.5:30` in
  Newfoundland) and shifted the time by whole hours only, so the API could not parse a date sent from such a zone.
  Whole-hour zones serialize as before. The guides describe the format as what it is, the local wall-clock time with
  its UTC offset, where they said "without a timezone shift".
- `vue/ui`: **`useFeedback` no longer wipes a failure that follows a success.** `success()` schedules its auto-hide,
  and `fail()`, `pending()` and `reset()` now cancel it; a failure or a new pending shown within `autoHideDelay`
  (1.5 s) of a success was reset by that timer a moment after it appeared — on an overview's shared feedback too.
- Scaffold: a `--rel` run says the relation's form control is not written, with the `InputSelector` line to add to
  `details/Form.vue`; the run printed the list, filter and column lines only, so a required FK scaffolded into a form
  that could not save.
- Guides (`vue/entities`, `vue/auth`, `vue/ui`): a `DateOnly` field stays a string in the slice template's date
  comment, binds a native `<input type="date">`, and `DateInput` — which emits a `Date` — is for `DateTime`.
  `onAuthenticated` runs its handler at the call when a token is present, so the guide and its JSDoc say to register
  it below every `const` it uses. A route only some roles may open is gated with `meta.policy`, not `beforeEnter`,
  which runs before a stored token is restored and sent an administrator who reloaded to `forbidden`.
- Scaffold: `_template/README.md` says `--shell` writes the toolchain (`index.html`, `vite.config.ts`, `tsconfig*`) and
  skips files that exist, so only `package.json` is set up first; it said to set up the toolchain before `--shell`,
  which then kept a hand-written `index.html` — without the `#modals` host every modal broke.
- `vue/auth`: **the route guard checks the first navigation too.** The plugin registers the guard only after
  `validateToken` restores a stored token, and the router's first navigation had already gone through by then, so a
  reload or deep link to a page gated with `meta.policy` or `meta.permissions` showed it to a signed-in user without
  the role. Once the guard is registered, the plugin now runs the same check for the route already shown and
  replaces it with `forbidden` when the check fails. `routeGuard` returns that check, where it returned nothing.
- Guides (`vue/ui`, `vue/entities`, `vue/auth`, bootstrap): `ui.signatures` and `entities.signatures` match the built
  `.d.ts`. `loadingPlugin`'s `img` and the feedback, icon, paging, modal and screen plugin options are optional,
  `ErrorSummary` takes `hideFieldErrors`, `NullableCheckBox` emits `change`, `OverviewEmits` takes its `SO` generic,
  and the index lists `useAppFeedback`, `fieldLabel` and `ErrorSummary`. `FilterIn`, `FilterOut`, `OverviewProps`,
  `SCREEN_SIZES` and `IScreen` are marked as not importable; `entities.namespaces` listed the filter shapes as exports.
  `ui.instructions` and the `vue/ui` README describe `useFeedback`'s auto-hide: only `success()` hides itself, and
  `fail()`, `pending()` and `reset()` cancel a pending hide. The auth guides say to register `onAuthenticated` below
  everything its handler uses, and the auth card and bootstrap gate a role-only route with `meta.policy`, never
  `beforeEnter`. Bootstrap step 5 says `--shell` writes the toolchain itself. The advanced example's config sets `api`
  and `searchUrl` only, as the scaffold does, and the owned-m2m recipe names `InputSelectorInline`'s `labels`.
  The advanced example's slice barrel exports `SelectorDropdown`, `SelectorModalButton` and `List`, as the scaffold's does, where it
  named a `SelectorDropDown` file and export that do not exist. The docs site's MCP client config uses
  `"type": "http"`; a `"transport"` key is not read, so the server was skipped.

## 6.4.0 — 2026-09-26

- `vue/ui`: **`Autocomplete`'s result panel is no longer clipped inside a modal or any scroll container.**
  The panel was absolutely positioned inside the form, so `DefaultModal`'s scrollable body — or any card or
  list with `overflow` other than `visible` — cut off every result below its edge, and the viewport guards
  could not help because they saw room the clipping box did not grant. The panel now renders on `<body>`
  (a `Teleport`) with `position: fixed`, placed from the control's viewport box: it keeps opening below,
  flipping above and capping its height against the viewport as before, follows the control every frame while
  open — a scroll, a resize, or the form shifting around it — and hides while the control is scrolled out of
  its scroll container. `overflow: visible` workarounds on a modal can go. A style rule scoped to an ancestor
  of the input (`.my-form .autocomplete-items`) no longer reaches the panel — use `resultClass` /
  `itemsClass` / `itemClass` or a global `.autocomplete-items` rule. Nor does anything the panel inherited
  from an ancestor: a `--rg-dropdown-max-height` / `--rg-dropdown-z` override set on a container instead of
  `:root`, or a font size, colour or `data-bs-theme` from a themed region around the form. And a
  `v-click-outside` on an ancestor now sees a click on a result as outside. A replacement skin built on
  `useAutocomplete` should render its panel in `<Teleport to="body">` too; `resultStyle` sets
  `position: fixed` inline, so an ejected copy that does not yet teleport still escapes the clipping. The
  ejectable copy (`scaffold.mjs --ui Autocomplete`) follows.
- `vue/ui`: **`Autocomplete` is an ARIA combobox.** The input carries `role="combobox"`, `aria-expanded`,
  `aria-controls` and `aria-activedescendant`; the results are a `listbox` of `option`s (`aria-busy` while
  loading). Screen readers announce the list and the arrow-key selection, and the input stays tied to its
  results now that the panel lives on `<body>`. Attributes passed to `Autocomplete` still win, so an app's own
  `aria-*` overrides these. `useAutocomplete` returns the ids — `listboxId` and `optionId(index)`, unique
  across every skin on the page — so a replacement skin wires the same pattern and an ejected copy never
  shares an id with the library's own `Autocomplete`. The ejectable copy follows.
- `vue/ui`: **`useAutocomplete().resultOffset` is deprecated.** Nothing ever updated it — it always reads
  `{ top: 0, left: 0 }`; the panel's placement is `resultStyle`. It will be removed in the next major version.
- `vue/ui`: **confirm dialogs can be translated.** `DefaultModal`'s footer buttons were hard-coded English
  ("Cancel" / "Submit"), so a translated app still asked every delete question in English. `ModalProps` gains
  `labels: { cancel?, submit? }` and `ConfirmButton` a `modalLabels` it forwards; `FormButtonsRow`'s delete
  dialog answers with its own `labels.cancel` / `labels.delete` (default "Cancel" / "Delete" instead of
  "Submit"). A branded modal registered through `modalPlugin` should honour `labels` too. The ejectable
  `DefaultModal`, `ConfirmButton` and `FormButtonsRow` copies follow.
- `_template`: **`scaffold.mjs --plural` / `--singular` name the i18n keys too.** `Person --plural people` put
  the slice under `people` but still titled it `persons` (`overviewTitle`), and `--singular` changed nothing
  at all. Both now set the camelCase keys in `config.ts` (`--plural intervention-types` → `interventionTypes`).
- `_template`: **the scaffolded delete confirmation shows the row's title and translates.** The shell's
  `deleteItem` translation read "Delete" although `ListItem` passes `{ title }`, so the dialog never named the
  row; it is now `"Delete {title}?"`, and the dialog takes its title and buttons from the new `delete` /
  `cancel` keys. The scaffolded `Form.vue` passes the same keys (plus `save` / `restore`) to `FormButtonsRow`,
  so a slice confirms a delete in the app's language from the form as well as from the list.
  ⚠️ **Upgrade:** a slice scaffolded into an app whose shell predates this release uses keys its
  `public/data/translations.json` lacks — `save`, `cancel`, `delete`, `restore` — and `$t` renders a
  missing key raw, so its buttons would read `save` / `delete`. Add them (`"Save"`, `"Cancel"`, `"Delete"`,
  `"Restore"`) and change `deleteItem` to `"Delete {title}?"`; `scaffold.mjs` names the missing keys when it
  generates a slice.
- Guides: the entities card calls `useFeedback().isPending` what it is — a plain reactive field read without
  `.value` — instead of "a computed". The custom-endpoint example maps through `processItem`, so
  `created`/`lastModified` arrive as `Date` like every built-in read, rather than `toEntity`, which left them
  strings. The front-end bootstrap describes `scaffold.mjs <Entity> --attachments` as it works now (it writes
  and wires the shared file slice itself), `entities.template` lists the slice's real tokens, and the
  worked-example list rows and forms translate their delete dialogs like the scaffold does.

## 6.3.3 — 2026-09-22

- `vue/ui`: **`NullableCheckBox` now follows `modelValue` after mount.** The prop seeded the internal
  value once and was never re-read, so the box reflected its own clicks and the value it mounted with, and
  nothing else — a filter's Clear, a programmatic reset or a form re-filled from the server updated the bound
  model while `checked`, `indeterminate` and the dimmed `opacity` all stayed on the previous state. A deep
  link rendered correctly, because the value was already right at setup, which is what made it easy to miss.
  Standalone use without `v-model` still keeps its own state: the control syncs on a prop _change_, so a
  prop that never moves never overrides a click.
- `vue/ui`: **`FormButtonsRow` renders no buttons on a `readonly` form.** It hid Save but kept Cancel and showed
  Delete and Restore disabled, so every read-only form — every scaffolded one included — carried a toolbar that
  could do nothing: Cancel only discards unsaved edits (`useForm`), which a read-only form cannot have. The way
  back is the page's overview link or the modal's close button, both of which were already there. A custom form
  whose `@cancel` navigates away needs its own link on a read-only form now. The ejectable copy
  (`scaffold.mjs --ui FormButtonsRow`) follows.
- Scaffold: **the generated `InputSelector` follows `idValue` whenever it changes**, not only on mount. A
  parent that assigned, reassigned or cleared the FK after the control mounted — a deep-link prefill in its own
  `onMounted`, a programmatic reset — left the control blank or showing a stale row, with no warning. A response
  for an FK that has since moved on is dropped, and a control bound with `v-model` alone is never cleared. Existing slices: copy `_template/entity-slice/selecting/InputSelector.vue`
  over the slice's own — it is boilerplate with no entity tokens, not one of the `(c)` files.
- Scaffold: a `--rel` overview cell renders the related entity's `FormModalButton` only when the relation is
  set. Bound to nothing the button is a "create new" button, so an optional FK put one on every row without it.
- Guides: `ui.signatures` → _Icons_ lists every registered `bs` key (a test keeps it equal to the icon map);
  owned rows edited through `useOwnedCollection` extend `EntityBase` while chip rows may stay interfaces;
  `DateOnly`/`TimeOnly` fields stay strings bound to native date/time inputs; a count is
  `formatNumber(n, culture, 0)`; a larger app keeps entity-free helpers in `src/utilities/`, leaving
  `src/infrastructure/` to app-wide glue.

## 6.3.2 — 2026-09-19

- `vue/auth`: **a 403 from `auth/validate` now clears the stored token**, as 401 already did. The endpoint
  answers 403 for a token whose signature is valid but whose user no longer exists — deleted, deactivated, or
  the database reseeded under it — and keeping that token made the failure permanent: every reload replayed
  it, the app rendered unauthenticated with no sign-in gate, and only clearing site data by hand recovered.
  Scoped to the validate call: a 403 from an ordinary resource still means "signed in, not allowed here" and
  does not sign the user out.
- `vue/ui`: the modal teleport hosts are lifted out of Bootstrap's fixed band in the shipped stylesheet —
  `#modals` to `--rg-modal-z`, `#loginModal` one above. `.fixed-top` on those hosts is `position: fixed` **and**
  `z-index: 1030`, which makes each host its own stacking context and clamps every teleported modal to 1030
  however high the mask's own z-index is. An app with fixed chrome above that — a sticky footer, a bottom tab
  bar, a FAB, a toast host — painted over modals that had opened correctly.
- Guides: `fromPool` is documented as read-through — for an id already cached it returns the cached instance
  and discards its input, so landing a custom endpoint's payload with it keeps the stale row behind a 200 and
  an unchanged UI; `set` / `setMany` are the writes. `ui.customize` lists which built-ins hide their own text
  below which breakpoint (`FormButtonsRow` labels under `md`, `TabNavigation` titles under `lg` when the tab
  has an icon, `FormLabel` with `auto-hide`) — a functional decision for a phone-first app, not a cosmetic
  one. The overview column budget states its arithmetic: `col-N` is a fraction of the whole row, not of what
  `col-auto` left, so a fourth proportional column starves the flexible title; past three, give every column
  an explicit width class. `toFeedbackError` is named with its `vue/ui` specifier where the entities card
  teaches it.
- `extensions`: the guides send you to the utilities module's own guides for the signatures behind the
  wrapped helpers — `utilities.instructions` from the opening description, and `utilities.signatures` →
  *arrayUtility* from the list of methods injected onto `Array.prototype`. Both had pointed at a bare
  source path that resolved to no file.
- `vue/ui`, `vue/auth`: six exports the barrels carry reach `*.signatures.md`. `vue/ui` gains the two
  injection keys (`LOADING_COMPONENT_KEY`, `MODAL_COMPONENT_KEY`), each noted as the lower-level form of
  `injectLoading()` / `injectModal()` — those fall back to the built-in component where a bare `inject`
  of the key yields `undefined` if the plugin was never installed — plus `LoadingInput` (loadingPlugin's
  option type), `IconsConfig` (what iconPlugin provides under `"icons.config"`, which a replacement `Icon`
  injects to resolve glyph names the same way), and `ErrorSummary`'s props and slots, declared in the SFC
  and so not importable as types. `vue/auth` names `LoginModalSlots` and `ForgotPasswordModalSlots`, for
  typing a wrapper that forwards the slot.
- `events`: the guides describe the mixin on its own terms — inject it into a service or manager that
  broadcasts state changes, with a session manager's `login`/`refresh`/`logoff` as the illustration.
  They had pointed at `src/identity` as the worked consumer, which is legacy and marked don't-use, and
  the *See also* entry for the entities client pointed at the dormant `src/entities` rather than
  `vue/entities`.
- Docs site: the root `README.md` links [the published site](https://regira.github.io/Regira-Modules/),
  and `AGENTS.md` documents it — §7 for how `sync-modules.mjs` copies each module's `README.md` +
  `docs/*.md` into the generated, `.gitignore`d `docs/reference/`, §2 and §3 for the layout and the
  `docs:dev`/`docs:build` commands that run from `docs/` against its own dependencies, §1 for the fact
  that a module doc edit publishes itself on the next push to `main`, and §5 for the hand-maintained
  `MODULES` array a new module has to be added to — the sync skips an unknown module with a warning, so
  omitting it drops the module from the site on a green build.

## 6.3.1 — 2026-09-17

- `vue/ui` + `vue/entities`: **new `toFeedbackError(ex)`** — field errors from an `EntityInputException` reach
  the form. The API answers that 400 with a flat field map (`{ "CategoryId": ["…"] }`), while every failure
  path read only the ProblemDetails `errors` of model binding, so a prepper's rule breach showed as a bare
  "Saving failed". `toFeedbackError` reads both shapes, starts each key lower-case to match the model's field
  names, and falls back to the server's `detail` / `message` text (or a plain-text 400 body) when there is no
  field map; `useForm` and the overview composables use it. `fail()` takes the text of an
  `Error` passed in place of a map, and keeps a map whose field is named `message`. A 409's ProblemDetails
  `detail` is now shown.
- `vue/ui`: **type change** — `FeedbackError`'s map values are `string | string[]`, which is what the server
  sends. Code that reads a field as a plain string (`const m: string = feedback.error?.[k]`) no longer
  compiles; take the first message (`[feedback.error[k]].flat()[0]`). The keys `toFeedbackError` returns start
  lower-case for model-binding errors too, so a lookup by the C# name (`feedback.error?.Price`) finds nothing — use
  the model's field name (`price`).
- `vue/entities`: `useForm` reads `readonly` and `isPopup` when a handler runs instead of once at setup, so a
  permission-gated form whose access resolves after mount (`:readonly="!canWrite(…)"` before the stored token
  is restored) no longer stays locked.
- `vue/entities`: `useRouteOverview` keeps the view's search object on the first search when the URL carries no
  search parameters, so defaults passed to `useSearchView` apply, and a hash-only navigation (a tab selection)
  no longer re-runs the search. A `Date` filter is written to the route as ISO-8601 with its offset;
  vue-router's `String()` coercion sent `Date.prototype.toString()`, which the API rejects with a 400.
- `vue/ui`: `TabContainer` (the ejectable copy under `_template/ui` carries the same changes):
  - With `useRouteNav` it no longer navigates on mount and writes the hash only on a select. The mount-time
    route write cancelled a navigation still pending, which left a form that switches to tabs after an insert
    on `/new`.
  - With `useRouteNav` a URL without a hash shows the `active` tab. It showed the default tab, so a tabbed form
    passing `:active="initialTab"` with `:use-route-nav="!isPopup"` ignored `initialTab` outside a popup.
  - A hash or `active` naming a disabled, hidden or unknown tab is skipped (a hash falls back to `active`, then
    to the default tab) instead of showing an empty area or a disabled tab's content, and a click on a disabled
    tab is ignored. A tab the hash names shows once it turns enabled, such as a gated tab after the first save.
  - `select` fires on mount and whenever the tab on screen changes, Back/Forward included, in both modes. It
    fired on a click only, plus on mount with `useRouteNav` and no `active`.
  - A click is compared with the tab on screen, so after Back the previously selected tab can be selected again.
- Scaffold: `SelectorDropdown` loads its own rows (on mount and when a token arrives), sharing one request
  between the dropdowns of a slice that load at the same moment, and logs any failure other than a 401. It read
  the pool cache, which is not reactive to new ids, so it stayed empty after a hard reload unless something
  else had listed the entity first.
- `vue/entities`: `FormModalIn` / `FormModalOut` are exported, with `FormIn` / `FormOut` listed in the
  namespaces.
- Docs:
  - `entities.signatures` gives `useForm`'s side effects (the post-insert `router.replace` and when it is
    skipped), expands `FormIn`, and types `FeedbackOut` with `FeedbackError`. It states that
    `useRouteOverview` owns the search object (restored values are strings) and that pooled reads return copies
    to pass through `fromPool`.
  - *Permission-gated UI* covers upload rights without edit rights, which the attachments flush turns into a
    403 on the owner's `PUT`.
  - The dev-proxy example forwards the SPA's origin (`xfwd`, plus `UseForwardedHeaders` after the HTTPS
    redirect), so the absolute attachment URIs the API builds stay same-origin.

## 6.3.0 — 2026-09-16

- `treelist`: `TreeList.move` recomputes `level` for the moved node and all its descendants. It kept the
  depth set at construction, so indentation driven by `node.level` was wrong after a drag-move until the
  tree was rebuilt. Moving a node under itself or one of its descendants now throws, instead of leaving a
  detached cycle that hung `getRoots` and overflowed the stack in `getAncestors` / `getOffspring`.
- `vue/ui` + `vue/entities`: **behaviour change — `readonly` now gates Restore** (hence the minor version). `FormButtonsRow` disabled Save and Delete on
  `readonly` and left the Restore button live, and `useForm`'s `handleRestore` was the one write handler that
  never called `checkReadonly()` — so a read-only form on an archived row offered an enabled button that
  un-archived it. Both layers now answer to the prop, matching `handleSubmit` / `handleRemove`, and the
  ejectable copy under `_template/ui` carries the same fix — an app that ejected `FormButtonsRow` before this
  release keeps its own copy and must apply it there. An app that rendered a form `readonly` *in order to*
  offer Restore alone must now render its own button.
- Docs: **Permission-gated UI** — a new pattern (and `how_to` recipe) in `vue/entities`, the gap that made an
  otherwise correct application offer "New", edit and delete to every signed-in user and let the API answer
  403 for the click. It carries the `useAccess()` mirror of the server's write tiers, the three affordances to
  gate per slice, row-level locks, and the reason a `readonly` form should render why it is locked rather than
  a lone Cancel button. The *Functionality contract* gains the matching capability row, so a custom design is
  held to it like the others.
- Docs: `vue/auth` states that `$auth` is a **discriminated union** (`IGlobalAuth | { enabled: false }`).
  The templates all narrow it with `$auth.enabled &&`, but nothing said so, and a hand-written
  `v-if="$auth.isAuthenticated"` is a TS2339 build failure.
- Docs: `vue/ui` — `FormLabel` renders **below** its input, which makes `align-items: flex-end` the wrong
  choice for a row mixing labelled fields with buttons (it lines the button up with the caption, ~20px low)
  and misaligns a `.form-check` whose label is a badge rather than plain text. `FormButtonsRow`'s signature
  states what `readonly` suppresses: Save hidden, Delete and Restore disabled, **Cancel always rendered**. The icon-key
  gotcha points at the declarations the package actually ships
  (`dist/vue/ui/icons/bootstrap-icons.d.ts`, 124 keys) instead of a source path absent from the published
  package.
- Docs: attachments — `useAxios()` is how a service reaches `upload` / `getFile`. Typing the constructor
  parameter as `AxiosWithFilesInstance` does not narrow `this.axios`, which `EntityServiceBase` declares as a
  plain `AxiosInstance`; the guide and the scaffolder's hints said otherwise.
- Docs: the advanced (Vehicle) example's `EntityService.addAttachment` compiles against the shipped
  `entity-attachments` slice. It imported a `save` helper the slice never exported; it now posts the file with
  `useAxios().upload` and maps the returned `data.item`, and the attachments guide and recipes show that call.
- `_template`: `readonly` reaches the whole overview row. The generated `ListItem.vue` honours the prop it
  already declares (and `List.vue` already passes) — it drops its delete button and opens its
  `FormModalButton` read-only, so a modal-form entity is gated like a page one — and `List.vue` drops the
  header's matching delete spacer, whose `.btn` box would otherwise leave the trailing columns misaligned.

## 6.2.1 — 2026-09-05

- `vue/formatters`: `formatDate` no longer lets a bad culture abort the render. `toLocaleDateString` raises
  `RangeError` for a tag it cannot parse, and that fires *during render*, aborting the component subtree and
  blanking a region of the page — while `vue-tsc` and `npm run build` stay green, because `formatDate(date,
  culture)` and `formatDateTime(date, mask)` are both `(Date, string)`. The tag is now reported on the console
  (naming the mask-taking sibling, the usual cause) and the browser's default locale is used instead. Which of
  the two arguments was meant is deliberately **not** inferred: `"dd-MM"`, `"MM-dd"` and `"yy"` are well-formed
  BCP-47 tags while `"en_US"` — the underscore form .NET `CultureInfo`, Java `Locale` and POSIX `LANG` use —
  is not, so a validity test misreads a real mask *and* a real culture.
- `vue/entities`: `importNavbar` drops a navigation group once `hasAccess` has filtered every child out. The
  group was emitted regardless, so a role that may see none of a group's entities got a dropdown that opened
  onto nothing; `importDashboard` already filtered this way.
- `vue/entities`, `vue/auth`: declaration comments correct four contracts an agent otherwise infers wrongly.
  `useSearchView`/`useListView` fetch **nothing** on mount — the scaffolded overview's first search comes from
  `useRouteOverview`, and a hand-written view owns its own (`onAuthenticated(() => searchHandler(true))`, and
  nothing on mount beside it, which `onAuthenticated`'s `immediate` option had wrongly named `useSearchView`
  for). `searchObject` goes in as a plain instance and comes back as a `Ref` — a ref passed in is only a
  compile error when the type arguments are written out. `fromPool` is read-through: for an id already cached
  it returns the cached ref and discards its argument, so `set()`/`setMany()` are what land a custom
  endpoint's response. `onAuthenticated` inside a composable is scoped to the first component that calls it,
  so app-lifetime state registers once from `main.ts`.

## 6.2.0 — 2026-09-04

- `vue/ui`: `Autocomplete`'s result panel flips **above** the control when the results do not fit below it
  and there is more room above — a field at the foot of a modal used to drop its options off screen. The
  panel also clamps its height to the room on the side it opens to, so a list that fits neither way scrolls
  inside the viewport instead of running past its edge; `--rg-dropdown-max-height` stays the ceiling.
  `useAutocomplete` returns a `resultEl` ref for this and `Autocomplete` binds and exposes it — a
  replacement skin must put `ref="resultEl"` on its panel next to `:style="resultStyle"`, or the panel is
  never measured and keeps opening downwards.
- `vue/auth`: new **`onAuthenticated(handler, { immediate?, store? })`** — runs a handler whenever an
  authenticated token arrives: sign-in, a refresh (a tenant switch included), and a token restored from
  storage on a hard reload. It replaces hand-rolled `authStore.$onAction(… "login" …)` hooks, which silently
  never fired on a reload — the plugin restores a stored token through the **`validateToken`** action, and
  views mount before it resolves, so a fetch guarded on `isAuthenticated` was skipped and never retried (a
  blank panel, no error, no failed request). Watching the token also re-runs on a refresh that swaps
  identity, which `isAuthenticated` alone cannot see, while staying quiet when the plugin re-validates the
  same token. `$onAction` is unchanged and existing code keeps working. With the plugin installed disabled
  (`enabled: false`) no token ever arrives, so it honours `immediate` once rather than waiting forever —
  a slice keeps its hooks in that mode; an explicit `{ store }` still names the store to watch. Plugin
  install order does not matter either way: the store is resolved per read, so a hook registered before
  `app.use(authPlugin, …)` — from inside a pinia store, say — follows a custom `authStore`, and sees an
  `enabled: false` install, as soon as the plugin lands. Installing **no** auth plugin at all is the one
  state it cannot detect, being indistinguishable from "not installed yet", so a no-auth app leaves the
  hooks out (`scaffold.mjs --no-auth`) rather than relying on them.
- `vue/auth`: `IAuthData` exposes the raw **`token`** it was decoded from — the identity signal
  `onAuthenticated` watches. It is defined **non-enumerable**, so it is absent from `{ ...authData }` and
  `JSON.stringify(authData)` while `authData.token` still reads normally. The plugin hands `authData`
  straight to `onAuthenticationChange` — whose documented use is welcoming the user and preloading, i.e.
  exactly where an app calls its telemetry SDK — so a plain field would put a live bearer credential into
  whatever that path serializes.
- `vue/auth`: `useGlobalAuth()` (`$auth`, script-side) is reactive — reading it inside a computed or watcher
  tracks the plugin install itself, so a reader that ran before `app.use(authPlugin, …)` re-evaluates when it
  lands instead of being stuck with the `undefined` it first saw.
- `_template/entity-slice`: the scaffolded `Overview.vue`/`Details.vue` reload hooks move to
  `onAuthenticated(…, { immediate: false })`; `immediate: false` because `useRouteOverview`/`useDetails`
  already own the mount fetch. `scaffold.mjs --no-auth` strips the hook together with its
  `@regira/modules/vue/auth` import and the comment block describing it.
- `treelist`: `TreeList.init` builds correctly from values shuffled across more than one level. A parent
  synthesised while visiting one of its children handed back `undefined` as soon as it had a parent of its
  own, so the child was attached as a spurious root and the parent was created a second time when `init`
  reached it in `values` — three rows could yield four nodes and two roots. `init` now resolves a value to
  its existing node wherever it already sits in the tree, and tracks the values it is resolving, so cyclic
  input terminates instead of recursing without bound: the edge that closes the cycle is skipped and its
  child stays a root, mirroring what the .NET `TreeList` does with `ThrowOnError = false`.
- `treelist`: **behaviour change, classed as a fix:** `getOffspring` and `getValues` return distinct
  results, like `getRoots` and `getAncestors` always have. Whole-tree `tree.getOffspring()` used to repeat a
  node once per ancestor above it (an `R → A → B` chain reported three descendants: `A`, `B`, `B`), and
  `getValues()` repeated a value once per parent it hangs under. The old output was not a contract anyone
  could have relied on deliberately — the repetition count was an artefact of tree depth, the method's own
  doc comment already said "all (distinct) values", and the two sibling methods had always deduplicated —
  which is why this ships as a minor rather than a major. A caller that did want a node per path should walk
  `node.children` itself.
- `vue/entities`: `useTree`'s `init` drops the dedupe pass that pruned the duplicate nodes the `treelist`
  fix removes at the source. It only ever handled one level of nesting, and against a correctly built tree
  it removes legitimate nodes. **Visible in a multi-parent dataset without any code change on your side:** a
  value that genuinely hangs under two parents now renders as two nodes, where the pass used to delete one
  of them — the correct shape for a tree the data says is a diamond, and the reason this is a fix rather
  than a break, but check any view that renders `nodes` or `offspring` from such a dataset.

## 6.1.3 — 2026-08-26

- `_template/scaffold.mjs`: `--overwrite-slice` no longer deletes owned sub-slices it does not regenerate.
  The clean replace wiped the whole slice folder first, so re-running the flag without repeating the original
  `--owns` destroyed the hand-authored child files and exited 0. The replace is now scoped to the template's
  own entries, and everything that survives is named in the output — owned sub-slices to re-pass `--owns`
  for, anything else to review by hand.
- `vue/entities` guides + `_template/entity-slice`: the scaffolded `data/Entity.ts` names `created`/
  `lastModified` as the only auto-hydrated dates — every other `Date`, nested rows included, arrives as a
  string and needs a guarded lift in `EntityService.toEntity`. The rule was stated only where the field is
  not being added, so one reached a template as a string and threw at runtime with `vue-tsc` green.
- `vue/entities` guides: the `filter/FilterAdv.vue` example binds `minCreated`/`maxCreated` with `DateInput`
  instead of a raw `<input type="date">`, which takes `yyyy-MM-dd` only and so never prefilled from a `Date`.
- `vue/auth`: **no credential this module handles reaches the console any more.** An axios error carries the
  request that produced it, and every `catch` used to log that error whole — the bearer header everywhere,
  and the posted password or reset token on the auth calls; `validateToken` logged the raw JWT by name on a
  path that runs on every app load. Everything now goes through one internal masking helper: the error field
  by field, plus a copy of the request with the `Authorization` header and axios' `auth` field redacted and
  the body, `params` and query string dropped for credential-bearing endpoints. The signed-in user is logged
  by named field (`isAuthenticated`, `userId`, `name`, `role`), not as a spread of `authData` — which shipped
  the whole decoded claim bag, since `_decodedToken` is private to TypeScript only. Nothing is mutated, so a
  rejected error still holds the real header for a retry, and a request that failed before it was built (no
  `config`) no longer throws out of the interceptor.
- `vue/auth`: new **`registerCredentialUrls(...urls)`** export and matching **`credentialUrls`** plugin
  option, so an app can name its OWN credential-bearing endpoints. The interceptor logs every failed request
  the SPA makes, but only this module's endpoints are credential-bearing by construction — a consumer's
  `users/*/password` or invite-accept had its body printed in full, with no way to add it to the list. A
  `string` matches a whole path or its trailing segments, `*` standing for one segment; a `RegExp` is tested
  against the lower-cased path. Unregistered endpoints still log their body, which is a real diagnostic.
- `vue/entities`: `useSearchView`'s `searchHandler`, `useListView`'s `listHandler` and the core's `applySave`
  and `applyRemove` share one "newest wins" gate — only the newest of them writes `items`, `itemsCount`,
  `feedback` and `isLoading`. They genuinely overlap (a mount fetch racing the slice's login/refresh reload
  hook, a filter change, a row saved mid-fetch) and the one that settled last used to win: a stale 401
  painting `feedback.fail` (which does not auto-hide) over rows already on screen, or a save clearing the
  spinner the fetch still owned. Only the shared state is gated — `applySave`/`applyRemove` still return what
  the server said, so `handleSave`/`handleRemove` apply to the list either way.
- `vue/entities`: `useDetails`' `load` lets only the newest call write `item`, `feedback` and `isLoading`,
  matching the overview composables. A deep-linked details page fails once while anonymous and is retried
  after sign-in, and the 401 landing after the retry succeeded painted its banner over the loaded item or
  cleared the retry's spinner. Navigating to `/new` mid-fetch clears that spinner too, instead of leaving it
  turning over a loaded form.
- `vue/entities`: **`useListView` now sends the search object** it was given. It read `.value` off the
  constructor argument — a plain search object, not the ref — so the spread was always empty and every
  `service.list()` carried paging alone, dropping UI filters and anything `useRouteOverview` restored from
  the URL. `ISearchObject` extends `Record<string, any>`, which typed the stray `.value` as `any`, so
  `vue-tsc` never saw it. **Expect list requests to carry filter parameters they did not before** — a
  back-end that rejects unknown query parameters will notice.
- `vue/ui`: `DateInput` emits `undefined` when the field is cleared instead of `new Date("")`. An Invalid
  Date is truthy, so a search-object field bound to it stayed "active" (`value != null` lights the filter
  badge, the control renders `is-invalid`) while `createQueryString` dropped the value and nothing filtered.

## 6.1.2 — 2026-08-16

- `vue/entities` guides: new **Contact data & address editors** blueprint — phone/email rows with
  type-sniffed `tel:`/`mailto:` actions and address lists with a shared formatter and `GMapButton`, as
  owned-collection editors composed in the owner's form; `how_to` keys `contact-data-editor` and
  `addresses-editor`. Sibling of the labels editor; the polymorphic-entity blueprint now points at it.

- `vue/entities`: `useForm`'s `handleSubmit` and `handleRestore` no longer re-throw after setting feedback,
  matching `handleRemove`. The scaffolded `@submit.prevent="handleSubmit"` binding logged an unhandled
  rejection on every failed save; consumers wrapping the call in `try/catch` can drop the wrapper, and code
  that needs the outcome branches on `feedback` instead. Shipped as a patch because the rejection was never
  a supported signal — the guides only ever documented wrapping the call, and `handleRemove` already behaved
  this way. If you nonetheless placed work *after* `await handleSubmit()` that relied on the throw to
  short-circuit — `router.push(...)` on the next line — guard it on `feedback.status`, or it now runs on a
  failed save. Same for the **readonly** guard in `handleSubmit`/`handleRemove`: it reported
  `fail("Readonly")` and then threw, which — because both handlers are `async` — surfaced as a rejected
  promise, not a synchronous throw, so it produced the very unhandled rejection this change removes. The
  guard now returns early after setting feedback; no save or delete was ever attempted in that branch, so
  the only difference is the absent rejection.
- `scaffold.mjs`: the shell's `$isAdmin` now wires to `authStore.hasRole(Roles.ADMIN)` against a `Roles` map
  in `infrastructure/permissions.ts`, the Identity + `AddRoles` default the guides prescribe — it previously
  generated `hasPermission("admin")`, which reads a claim a standard Identity backend never mints, leaving
  `$isAdmin` false for every user. Permission-claim backends swap to `hasPermission` per the file's comment.
- `scaffold.mjs`: entity-slice barrels export `SearchObject`, so another slice can reach the **type**
  (`import type { SearchObject } from "@/entities/vehicles"`) without patching the barrel. Constructing one
  is a value import — take the leaf module (`…/filter/SearchObject`, a default export) per
  `entities.namespaces`.
- Guides: extending an emit contract now says to match the shape being extended. The call-signature
  contracts (`FormEmits`, `FilterEmits`, …) take `(e: "reload"): void`, as `FormModalEmits extends
  FormEmits` already does; **`OverviewEmits` is the exception** — declared as tuple properties, so a custom
  event on it must be a tuple member (`{ "reload": [] }`). A call signature there flips `defineEmits` to the
  call-signature branch and every inherited two-argument emit stops compiling, which the previously
  documented fix ran into. The two worked examples that extend `OverviewEmits` are corrected.
- Guides: tab lists drop a responsive tab with `undefined` and no filtering step (`null` does not satisfy
  `TabContainer`'s prop type, and neither `.filter((t) => t)` nor `.filter(Boolean)` narrows it away);
  `vue/formatters`, `vue/lang` and `vue/app` added to the wiring table, with the mask-vs-culture split
  spelled out; `setup.md`'s infrastructure snippets brought in line with the generated shell.

## 6.1.1 — 2026-08-12

- `vue/auth`: `hasRole(role)` on the auth store and `AuthData` — probes the three role-claim spellings a
  raw token can carry (`role` for a self-issued JWT, `roles` for Entra, the `ClaimTypes.Role` URI for
  ASP.NET Identity's default), mirroring the backend's `FindRoles()`. `hasPermission` reads the
  `permissions` claim and is unsuited for role gating. **Note:** `hasRole` is a required member of the
  exported `IAuthData`, so a hand-rolled test double typed as `IAuthData` needs the method added.
- `vue/auth`: `AuthData.role` is populated — the first role found across the three spellings, for display.
- `vue/auth`: new package index card (`auth.card.md`) served by the MCP's `get_package_card`.
- `scaffold.mjs`: `--owns … --fk <fkName>` sets the owned child's FK property to the parent when the C#
  property is not named after the parent class (a `QCreditRequest` child carrying `RequestId` takes
  `--fk requestId`); without the flag the run names the derived default. `--fk` on a `--picker` join is
  rejected — the join row carries no parent FK on the client. A `--rel` naming the entity being scaffolded
  is skipped with a hand-wiring hint (its generated imports would cycle into the slice's own barrel).
- `_template/entity-slice/data/Entity.ts`: the model skeleton notes that API-projected fields are plain
  assignable properties — a class getter named after a JSON key makes hydration throw at runtime while
  `vue-tsc` stays green.
- `scaffold.mjs --shell`: the output names the `$isAdmin` claim choice (`hasPermission("admin")` vs
  `hasRole("Admin")` on a role-based backend).
- Licensing: `@regira/modules` is now licensed under the **Apache License 2.0** (previously the Regira
  Commercial License). `package.json` `license` is the SPDX expression `Apache-2.0`, and the repository
  ships the Apache-2.0 `LICENSE` plus a `NOTICE` file. No code changes — the library never contained
  license validation.

## 6.1.0 — 2026-08-08

- `vue/ui`: `useFeedback()` returns a `reactive()` object instead of a bag of refs, so its fields bind
  straight from a template — `:disabled="feedback.isPending"` now type-checks where it previously failed
  `vue-tsc` with `TS2322`. **Migration:** drop `.value` from every `FeedbackOut` field read
  (`feedback.status.value` → `feedback.status`). `vue-tsc` reports each one
  (`Property 'value' does not exist on type 'FeedbackStatus'`); an app that does not type-check reads
  `undefined` instead — falsy, so re-check any `v-if`/`:disabled` bound to feedback. As with any reactive
  object, destructuring it snapshots the values: pass the object, or `toRefs()` it.
- `vue/ui`: new `useAppFeedback()` returns the app-wide `FeedbackOut` the feedback plugin installs, for a
  handler that owns no panel of its own. Throws when the plugin was never installed.
- `vue/ui`: `DateInput` takes `showTime`, rendering `<input type="datetime-local">` and keeping the time on
  the emitted `Date`. `vue/formatters` gains the matching `dateTimeInputString`.
- `_template/scaffold.mjs`: `--owns <Join> --picker <Target>` scaffolds a pure many-to-many join as
  `InputSelectorInline` chips over a plain join-row interface, instead of the scalar editable table that has
  to be discarded for a join carrying nothing but its two foreign keys. The DOM-global collision warning now
  also covers `--owns`/`--rel` class names, and runs before any file is written.
- `vue/ui` guides: the registered icon keys are named as a source of truth, with the `bs`/`fa` sets flagged
  as different rather than mirrored — switching `source` silently blanks any key the `fa` set omits.
- `vue/entities` setup guide: the _Install_ section now describes the npm-registry install (prebuilt
  `dist/`, no on-install build), with the `github:Regira/Regira-Modules` specifier kept only as the
  unreleased-commit fallback — matching the README and getting-started guide.
- `vue/entities` guides and `_template/`: the owned-collection lift in `toEntity` is shown with its
  idempotency guard (`if (e.lines?.some((row) => !(row instanceof Line)))`). `toEntity` runs inside
  computeds, so an unconditional `map` rebuilds the array on every call and throws
  `Maximum recursive updates exceeded` **against a library component** — the guard was documented for date
  conversion but the collection-lift recipe, which the card instructs you to write, omitted it.
- `vue/entities` card and setup guide: a relation on a form binds the nested object directly —
  `InputSelector`, `Autocomplete`, `Selector` and `SelectorList` pool `modelValue` themselves, so the
  manual `fromPool` round trip applies only to relations the app renders itself. Cross-slice **value**
  imports (`FormModalButton`, `useEntityStore`, `InputSelector`) are also documented as the remaining
  barrel-cycle edge: `import type` is erased and safe, a value import is not, and `--rel` emits them.
- `vue/entities` signatures: `updateOverviewRoute` pushes onto the **current** route, so a slice
  `Overview` can be embedded in an app-owned view without hijacking navigation — paired with the
  constraint that `routeWatcher` only re-runs while the route name is unchanged.

## 6.0.0 — 2026-08-05

- Package published as **`@regira/modules`**. Every import specifier carries the scope:
  `import { EntityBase } from "@regira/modules/vue/entities"`, `import "@regira/modules/style.css"`,
  `node node_modules/@regira/modules/_template/scaffold.mjs …`. The `exports` subpaths themselves are
  unchanged — only the package name they hang off. The opt-in `@/regira` consumer alias keeps its name;
  retarget it at `node_modules/@regira/modules/dist`.
- Documentation accuracy pass: module READMEs and the `vue/entities` docs re-verified against source — directive registration (`app.use`, not `app.directive`), `Autocomplete`'s click-outside plugin requirement, `useAuth` vs `$auth`/`useGlobalAuth`, `clipboardUtility` call form, unreachable `objectUtility` members, attachments-service constructor guidance, `useFilter`'s `Constructor` input and `service.list()` return shape all corrected; root README now lists the `entities`, `firebase` and `identity` export subpaths.
- Docs site: `docs/sync-modules.mjs` now rewrites source-tree-relative links to published `/reference/<id>/` paths (or GitHub URLs for unpublished targets), fixing 30+ broken links on the generated reference pages.
- Version set to 6.0.0 for the initial public npm release (the unscoped name `regira` is refused by the registry's name-similarity filter, hence the scope).
- Added the npm publish workflow (`.github/workflows/publish-npm.yml`) with guards verifying the tag matches `package.json`, the version is not already on npm, and the changelog has the release heading.
- Install docs switched from the `github:Regira/Regira-Modules` specifier to the npm registry (a plain `npm install @regira/modules`, always resolving the latest published version) in the README, getting-started guide and the shipped `ai/` guides; the `git`-on-`PATH` and SSH caveats now apply only to the unreleased-commit fallback.
