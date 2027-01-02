# Regira React — API Signatures Reference

The exports of `@regira/modules/react` (experimental), as the build declares them in `dist/react/*.d.ts`. Do not
guess — look up here first. The core types they name (`IEntity`, `IEntityService`, `ISearchObject`, `IConfig`,
`IAuthData`, …) are in [core.signatures.md](../../core/ai/core.signatures.md).

The entry also exports these symbols of the core unchanged: `FeedbackStatus`, `FormStates`, and the types `Box`,
`FormFailure`, `SaveResult`, `ModalItemDefaults`, `IPoolHandler`, `IPoolCache`, `PoolCacheOptions`, `ForgotPasswordOptions` and
`RouteAccess`. Import them from `@regira/modules/react`: `@regira/modules/core` itself exports only `SaveResult` of
them. The members of `IPoolHandler` (`fromCache`, `fromPool`, `set`, …) are in
[entities.signatures.md §7](../../vue/entities/ai/entities.signatures.md), with a `Ref` where React has a `Box`.

## The app: `createRegira`, the state it holds, and `AuthView`

```ts
/** the data router an app makes with `createBrowserRouter` (or `createMemoryRouter`, `createHashRouter`) */
export type DataRouter = ReturnType<typeof createBrowserRouter>
export type RegiraLangOptions = {
    /** the active and the fallback language; `"en"` when left out */
    defaultLang?: string
    /** the messages, or a function that loads them, which {@link Regira.start} awaits */
    messages: ITranslationMessages | (() => Promise<ITranslationMessages>)
}
export type RegiraAuthOptions = IAuthOptions & {
    tokenManager: ITokenManager
    axios: HttpClient // what initAxios returns
    /** `false` installs auth disabled: nothing is gated, and `onAuthenticated` handlers run once (default `true`) */
    enabled?: boolean
    /** checks every route a navigation lands on, and the page on screen when a new token arrives (default `true`) */
    enableRouteGuard?: boolean
    /**
     * the named route a signed-in user is sent to for a page they may not see, with `?url=` the page (default
     * `"forbidden"`); with the route guard on, `start()` rejects when the router has no route of that name. The name
     * goes in the route's own `handle`, not one its `lazy` brings, which is unknown until the route has loaded
     */
    forbiddenRoute?: string
    /** runs whenever the user signs in or out */
    onAuthenticationChange?(auth: IAuthData): void
}
export type RegiraOptions = {
    /** the app's data router; the route guard, `isRequired` and `useNavigateByName` read its routes */
    router?: DataRouter
    lang?: RegiraLangOptions
    /** left out, the app has no auth: `onAuthenticated` handlers run once, and nothing is gated */
    auth?: RegiraAuthOptions
}
export type OnAuthenticatedOptions = {
    /** run the handler straight away when an authenticated token is already present (default `true`) */
    immediate?: boolean
}
/** The app-wide state a React app shares: one per app, made before it renders, and handed to `RegiraProvider`. */
export interface Regira {
    readonly router?: DataRouter
    lang: LangState & {
        /** the messages are in: a view can wait for them before it shows text */
        loaded: Box<boolean>
    }
    /** the auth setup — the service, the token manager, the audience — when the app has auth */
    readonly auth?: IAuth
    authState: AuthState
    /** what the axios interceptor needs of the auth state, for an app that installs it on another axios instance too */
    authSession: AuthSession
    /** the app-wide feedback */
    feedback: FeedbackState
    /**
     * auth started: the stored token was checked. Until then a page is not guarded, as no one is signed in yet. A
     * component reads it as `useAuth().ready`, and re-renders when it flips
     */
    ready: Box<boolean>
    /**
     * Loads the messages, and starts auth: the bearer header, a check of the stored token, the timer that checks it
     * again before it expires, the route guard, and the interceptor that asks for a sign-in after a 401 — in the order
     * the Vue plugin installs them. Call it once, before or after the first render.
     */
    start(): Promise<void>
    /**
     * Stops the token timer, the route guard and every subscription the app made, takes its interceptors off the
     * axios instance, and hands back the error translator it replaced. A `start()` still checking the stored token
     * installs nothing more once it is done, and a `start()` after it installs no auth.
     */
    dispose(): void
    /**
     * Runs `handler` whenever an authenticated token arrives — signing in, a refresh, a stored token restored on a
     * reload — for app-lifetime work. Returns the function that stops it. A component uses `useOnAuthenticated`.
     */
    onAuthenticated(handler: () => unknown, options?: OnAuthenticatedOptions): () => void
    /** the URL of a named route of the router; throws for a name no route has */
    pathByName(route: Parameters<typeof pathByName>[1]): string
}
export declare function createRegira({ router, lang: langOptions, auth: authOptions }?: RegiraOptions): Regira
/** what a component reads of the auth state on this render */
export interface AuthView {
    /**
     * auth started: the stored token was checked (`regira.ready`). Until then no one is signed in yet, so a view that
     * shows who is signed in, or sends a visitor to sign in, waits for it
     */
    ready: boolean
    enabled: boolean
    setEnabled(value: boolean): void
    authData: IAuthData
    setAuthData(value: IAuthData): void
    /** a sign-in is needed: what a sign-in prompt shows for */
    authRequired: boolean
    setAuthRequired(value: boolean): void
    /** auth is enabled and the page is not open to anonymous visitors */
    isRequired: boolean
    isAuthenticated: boolean
    displayName: string | undefined
    hasPermission(permission: string): boolean
    hasRole(role: string): boolean
    hasClaim(type: string, value?: string): boolean
    getClaimValue(type: string): string | Array<string> | undefined
    /** the JWT audience, read from the service options, which own it, each time it is read: the view keeps no copy */
    readonly clientApp: string | undefined
    setClientApp(value?: string): void
    login(input: { username: string; password: string }): Promise<boolean>
    validateToken(): Promise<boolean>
    /** Re-issues the token: `o` is sent as the query string of `POST auth/refresh/` (e.g. `{ tenantId }`). */
    refresh(o?: Record<string, unknown>): Promise<boolean>
    logout(): void
}
```

## The provider and the app-wide hooks

```ts
export type RegiraProviderProps = {
    regira: Regira
    /** what to render; the regira's router when left out */
    children?: ReactNode
}
/** hands `regira` to every hook below it, and renders its router unless it is given children */
export declare function RegiraProvider({
    regira,
    children,
}: RegiraProviderProps): import("react").FunctionComponentElement<import("react").ProviderProps<Regira | undefined>>
/** the app's {@link Regira}, from the nearest `RegiraProvider` */
export declare function useRegira(): Regira
/** the active language and its messages, on this render */
export interface LangView {
    langCode: string
    fallbackLangCode: string
    setFallbackLangCode(value: string): void
    messages: ITranslationMessages
    /** the messages are in */
    loaded: boolean
    /** the key's message in the active language, else in the fallback language */
    translate(key: string, formatArgs?: IFormatInput): string
    translateMessage(message: ITranslationMessage, formatArgs?: IFormatInput): string
    /** an empty code leaves the language as it is */
    setLangCode(value: string): void
    replaceMessages(value: ITranslationMessages): ITranslationMessages
    loadMessages(values: ITranslationMessages): ITranslationMessages
}
/** the app's language: a switch re-renders every component that uses it */
export declare function useLang(): LangView
/**
 * who is signed in: re-renders on a sign-in, a sign-out, a refresh, a navigation (for `isRequired`) and when auth has
 * started (`ready`)
 */
export declare function useAuth(): AuthView
/** the app-wide feedback */
export declare function useAppFeedback(): FeedbackView
/**
 * Runs `handler` whenever an authenticated token arrives while the component is mounted: signing in, a refresh (a
 * tenant switch included), and a token restored from storage on a reload. Re-validating the same token does not run it.
 * With `immediate` (the default) it also runs on mount when a token is already there, so a view's first fetch can be
 * this call and nothing else. A page that signed-out visitors use too fetches on mount itself and passes
 * `{ immediate: false }` here, to fetch again after sign-in. The handler on the latest render is the one that runs.
 * The immediate run happens once per mount, StrictMode's second run of the effect included. A component hidden by an
 * `<Activity>` runs it when it shows again if a token arrived in the meantime.
 */
export declare function useOnAuthenticated(handler: () => unknown, { immediate }?: OnAuthenticatedOptions): void
export type NavigateByName = (route: NamedRoute, options?: NavigateOptions) => void
/** navigates to a named route of the regira's router: `navigateByName({ name: "ThingForm", params: { id } })` */
export declare function useNavigateByName(): NavigateByName
```

## Routing

```ts
/**
 * What a route's `handle` carries: the name the Vue `createRoutes()` gives the same page (`${key}Overview`, …), and
 * who may see it. A mark of a route stands for its children until one of them says otherwise, as Vue's route meta does.
 * The guard calls `policy` with the whole `AuthView`, so a role check is a policy too:
 * `handle: { policy: (auth: AuthView) => auth.hasRole("Administrator") }`.
 */
export type RouteHandle<S = AuthView> = RouteAccess<S> & {
    name?: string
}
/** what `routeAllows` needs of the auth it checks a route's `permissions` against; an `AuthView` has it */
export type AuthCheck = {
    hasPermission(permission: string): boolean
}
/** a matched route, as `useMatches()` holds it (`id`, `handle`) or a data router's state (`route.id`, `route.handle`) */
export type Match = {
    id?: string
    handle?: unknown
    route?: {
        id?: string
        handle?: unknown
    }
}
/**
 * Whether `auth` passes every `policy` and `permissions` on the matched routes, root first — the check the route guard
 * runs for a signed-in user. A page marked `allowAnonymous` always passes. Use it to hide what the guard would refuse,
 * such as a navigation entry: `routeAllows(matchRoutes(routes, "/approvals") ?? [], auth)`.
 */
export declare function routeAllows<S extends AuthCheck>(matches: Array<Match>, auth: S): boolean
export type NamedRoute = {
    name: string
    params?: Record<string, string | number | undefined>
    /** the query string: an object (an array value → a repeated key, as the overview reads it), or text with or without its `?` */
    search?: string | Record<string, unknown>
    hash?: string
}
/** the URL of a named route in `routes`; throws for a name no route has */
export declare function pathByName(routes: Array<RouteObject>, { name, params, search, hash }: NamedRoute): string
/**
 * The pages of a slice: with a `Form`, the overview and the details routes; without one, the overview alone, for an
 * entity edited in a modal from its overview, which then takes no `Details` or `Fiche` either.
 */
export type EntityRouteComponents =
    | {
          Overview: ComponentType
          /** the page around the fiche and the form, rendering an `<Outlet />`; an `<Outlet />` alone when left out */
          Details?: ComponentType
          /** the read-only summary on `…/:id/details`; no such route when left out */
          Fiche?: ComponentType
          Form: ComponentType
      }
    | { Overview: ComponentType; Details?: never; Fiche?: never; Form?: never }
/**
 * An entity slice's routes, named as the Vue `createRoutes()` names them: `${key}Overview` on `/${routePrefix}`, and
 * `${key}Details` on `/${routePrefix}/:id` with `${key}Fiche` (`details`) and `${key}Form` (`edit`) below it; `:id`
 * alone goes to the form. Without a `Form`, the overview route alone: the slice is edited in a modal. `access` marks
 * the routes, for the route guard.
 */
export declare function entityRoutes(
    config: Pick<IConfig, "key" | "routePrefix">,
    components: EntityRouteComponents,
    access?: RouteAccess<any>
): Array<RouteObject>
```

## Overviews

The hooks take the core controllers' inputs (from `@regira/modules/core`), less `box` and `feedback`, which the hook
fills. `searchObject` is required: `{}` for a view without a filter.

```ts
/** (from the core) */
export type OverviewCoreInput<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackState> = {
    box: BoxFactory
    service: IEntityService<T>
    /** the initial search object; the controller keeps it in the `searchObject` box, which the view writes */
    searchObject: SO
    defaultPageSize?: number
    /** where the controller reports; a feedback of its own when left out */
    feedback?: F
    /** whether the view is still there; once it is not, a late answer leaves the spinner and `feedback` alone. Always, when left out */
    active?(): boolean
}
/** (from the core) */
export type ListViewInput<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackState> = OverviewCoreInput<
    T,
    SO,
    F
> & {
    debounceDelay?: number
}
/** (from the core) */
export type SearchViewInput<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackState> = ListViewInput<
    T,
    SO,
    F
> & {
    append?: boolean
}
```

```ts
type Input<I> = Omit<I, "box" | "feedback">
export type OverviewCoreIn<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = Input<
    OverviewCoreInput<T, SO>
> & {
    /** where the view reports; a feedback of its own when left out */
    feedback?: F
}
export type OverviewCoreOut<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = {
    searchObject: SO
    setSearchObject(value: SO): void
    pagingInfo: IPagingInfo
    setPagingInfo(value: IPagingInfo): void
    items: Array<T> | undefined
    itemsCount: number | undefined
    isLoading: boolean
    feedback: F
    /** saves on the server only (`undefined` when it failed): pass the result to `handleSave` to show it */
    applySave(item: T): Promise<SaveResult<T> | undefined>
    /** deletes on the server only, `false` when refused: `if (await applyRemove(item)) handleRemove(item)` */
    applyRemove(item: T): Promise<boolean>
    /** puts a saved row in `items`: replaces it by `$id`, or appends a new one and raises `itemsCount` */
    handleSave(result: SaveResult<T>): void
    handleRemove(item: T): void
    resetPage(): void
    /** the controller itself: its boxes are what {@link useRouteOverview} binds the URL to */
    controller: OverviewCore<T, SO, FeedbackSink>
}
export type ListViewIn<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = Input<
    ListViewInput<T, SO>
> & {
    feedback?: F
}
export type ListViewOut<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = OverviewCoreOut<
    T,
    SO,
    F
> & {
    listHandler(): Promise<void>
    debouncedListHandler(): Promise<void>
    controller: ListView<T, SO, FeedbackSink>
}
export type SearchViewIn<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = Input<
    SearchViewInput<T, SO>
> & {
    feedback?: F
}
export type SearchViewOut<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = OverviewCoreOut<
    T,
    SO,
    F
> & {
    /**
     * with `append`: without `resetPaging` it fetches every page on screen again, one request per page, so a refresh
     * keeps the list's length and place; `searchHandler(true)` starts the list over at one page, as a changed filter
     * needs (`useRouteOverview({ ...view.controller, handler: () => view.searchHandler(true) })`)
     */
    searchHandler(resetPaging?: boolean): Promise<void>
    debouncedSearchHandler(resetPaging?: boolean): Promise<void>
    /** `append` only: adds the server's next page below the rows on screen */
    loadMore(): Promise<void>
    /** `append` only: the server has rows past the pages fetched so far */
    hasMore: boolean
    controller: SearchView<T, SO, FeedbackSink>
}
/**
 * The state and the writes an overview shares, without a fetch of its own. It fetches nothing on mount: the view does
 * that, or {@link useRouteOverview} does.
 */
export declare function useOverviewCore<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView>(
    input: OverviewCoreIn<T, SO, F>
): OverviewCoreOut<T, SO, F>
/**
 * a paged search over the service; it fetches nothing on mount: the view starts the first search, or
 * {@link useRouteOverview} does
 */
export declare function useSearchView<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView>(
    input: SearchViewIn<T, SO, F>
): SearchViewOut<T, SO, F>
/**
 * one page of the list over the service (page 1, `defaultPageSize` or 10 rows, and every row with `defaultPageSize: 0`;
 * a `pageSize` in the search object is overwritten by the paging). It fetches nothing on mount: the view starts the
 * first fetch, or {@link useRouteOverview} does
 */
export declare function useListView<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView>(
    input: ListViewIn<T, SO, F>
): ListViewOut<T, SO, F>
export type RouteOverviewIn<SO extends ISearchObject = ISearchObject> = {
    /** the boxes the URL is bound to: a search view's own, `useRouteOverview({ ...view.controller, handler })` */
    pagingInfo: Box<IPagingInfo>
    searchObject: Box<SO>
    /** the page size of a URL that names none; left out, the page size `pagingInfo` started with */
    defaultPageSize?: number
    /** the search; it runs on mount and after each navigation to another query on this page */
    handler(): Promise<void>
}
export type RouteOverviewOut = {
    /** writes the search object and the paging into the URL, which runs the search */
    updateOverviewRoute(resetPaging?: boolean): void
    routeSearchHandler(): Promise<void>
}
/**
 * The search in the URL: the first search reads the query on mount, `updateOverviewRoute` writes the search object
 * and paging into it, and a navigation to another query on the same page (Back included) searches again. A hash-only
 * change, such as a tab, does not. Needs React Router's data router.
 */
export declare function useRouteOverview<SO extends ISearchObject = ISearchObject>({
    pagingInfo,
    searchObject,
    defaultPageSize,
    handler,
}: RouteOverviewIn<SO>): RouteOverviewOut
```

## Details

```ts
export type DetailsOut<T extends IEntity, F extends FeedbackSink = FeedbackView> = {
    item: T | undefined
    setItem(value: T | undefined): void
    /** edits the item in place — `update((item) => (item.title = value))` — and re-renders what shows it */
    update(change: (item: T) => void): void
    /** the route's `:id`; `"new"` for an entity yet to be created */
    routeId: string
    isNew: boolean
    /** the page's route name: `${key}Form`, `${key}Fiche` */
    page: string | undefined
    isForm: boolean
    isFiche: boolean
    /** a request is in flight */
    isLoading: boolean
    /** the latest load has finished, succeeded or failed. Not fetched yet = !isLoaded; not found = isLoaded && !item */
    isLoaded: boolean
    feedback: F
    load(): Promise<void>
    controller: Details<T, FeedbackSink>
}
/**
 * The item of the route's `:id`, or a new one on `…/new`: loaded on mount, and again when the route moves to another
 * id on the same page — not from `new`, whose form became the saved item. It loads archived rows too, so an archived
 * item opens and can be restored. Needs React Router's data router.
 */
export declare function useDetails<T extends IEntity, F extends FeedbackSink = FeedbackView>(
    service: IEntityService<T>,
    feedback?: F
): DetailsOut<T, F>
export type DetailsRouteOut = {
    /** the page's route name: `${key}Form`, `${key}Fiche` */
    page: string | undefined
    /** the page is a form: its route name contains "Form" */
    isForm: boolean
    /** the page is a fiche: its route name contains "Fiche" */
    isFiche: boolean
    /** the router has a fiche for this entity: a route named like the page with "Form" made "Fiche" */
    hasFiche: boolean
    /**
     * Where a "back to the list" link goes: the entry the app came from when that is an overview page — its query
     * string kept, so the list shows as it was left — and else the overview route named like the page with
     * "Form" / "Fiche" made "Overview", its params filled from the page's. `undefined` when the router has no such route,
     * and on a page that is neither a form nor a fiche.
     */
    overviewPath: string | undefined
}
/**
 * What a details page reads of its route: whether it is the form or the fiche, whether a fiche exists, and the way
 * back to the overview. The names are the routes' `handle.name`s, as `entityRoutes` gives them; needs a
 * `RegiraProvider` whose regira has the router. The entry the app came from is the one before the current entry when
 * the page mounted, as far as the regira's router has seen; after a reload it does not know it, and the overview
 * route is the way back.
 */
export declare function useDetailsRoute(): DetailsRouteOut
```

## Form

```ts
export type FormIn<T extends IEntity, F extends FeedbackSink = FeedbackView> = {
    service: IEntityService<T>
    /** the item the form edits, as its owner holds it: a new one hands the form another item */
    value: T
    /** read when a handler runs, so a permission-gated form unlocks once access resolves */
    readonly?: boolean
    isPopup?: boolean
    feedback?: F
    /**
     * where an insert goes once it is saved, in place of the form's own route with the new id: `(saved) =>
     * \`/tickets/${saved.$id}/conversation\``. It replaces the current entry, as the default does, so Back skips the
     * emptied `/new` form; not used when `isPopup` is set.
     */
    afterInsertRoute?: (saved: T) => To
    /** the saved or restored item, a copy of what the server answered: the owner's new `value` */
    onChange?(item: T | undefined): void
    onSave?(result: SaveResult<T>): void
    onRemove?(item: T): void
    onRestore?(item: T): void
    onCancel?(arg: { canceled: T; original?: T }): void
    /** `pending` as a write starts, then one final state: `saved`, `removed` or `error` */
    onChangeState?(state: FormStates): void
}
export type FormOut<T extends IEntity, F extends FeedbackSink = FeedbackView> = {
    item: T
    setItem(value: T): void
    /**
     * edits the item in place — `update((item) => (item.title = event.target.value))` — and re-renders the form. The
     * item keeps its class, so `$id`, `$title` and its getters still answer: never copy it with a spread.
     */
    update(change: (item: T) => void): void
    /**
     * a copy of the item as last loaded or saved (`undefined` on the first render): read stored state here, since
     * `item` starts as the owner's `value` itself and is edited in place
     */
    original: T | undefined
    feedback: F
    /**
     * the last write the server refused or that failed: its HTTP status (none for a network failure) and the
     * ProblemDetails `title`; `undefined` once the next write starts or a new `value` arrives
     */
    failure: FormFailure | undefined
    handleCancel(): void
    handleSubmit(): Promise<void>
    handleRemove(): Promise<void>
    handleRestore(): Promise<void>
    controller: Form<T, FeedbackSink>
}
/**
 * A form over one item: saving, deleting, restoring and cancelling, with the server's refusals mapped to feedback.
 * Its events are the callback props. After an insert outside a popup it replaces the route with the saved item's.
 * Needs React Router's data router.
 */
export declare function useForm<T extends IEntity, F extends FeedbackSink = FeedbackView>(input: FormIn<T, F>): FormOut<T, F>
```

## Filter

```ts
export type FilterIn<SO extends ISearchObject = ISearchObject> = {
    /** the search object the filter edits, as its owner holds it: a search view's `searchObject` */
    searchObject: SO
    /** the search object's class: its keys are the ones that make a filter active; `DefaultSearchObject` when left out */
    Constructor?: new () => SO
    /** a shallow copy of the search object (`handleUpdate`), or one with every key `undefined` (`handleReset`): the owner's new `searchObject` */
    onChange?(searchObject: SO): void
    /**
     * after `onChange`, with the same object `onChange` was handed; or on its own from `handleFilter`, with the search
     * object of the last render: run the search
     */
    onFilter?(searchObject: SO): void
    /** `handleToggle`: show or hide the advanced filter */
    onToggleAdv?(): void
}
export type FilterOut<SO extends ISearchObject = ISearchObject> = {
    /** whether a key the search object's class declares holds a value, for this render's `searchObject` */
    filterIsActive: boolean
    handleToggle(): void
    handleFilter(): void
    /**
     * calls `onChange` with a shallow copy of `next`, or of the last render's search object, then `onFilter` with that same
     * copy. Hand it the edited search object when the edit and the update happen in one event: the last render has not
     * seen the edit yet.
     * As an event handler, bind it as `() => filter.handleUpdate()`, so it is not handed the event.
     */
    handleUpdate(next?: SO): void
    handleReset(): void
    controller: Filter
}
/**
 * A filter over its owner's search object: whether it filters, and the events that hand the owner a new search object
 * and run the search. Its events are the callback props; the handlers read the latest committed render's search object.
 */
export declare function useFilter<SO extends ISearchObject = DefaultSearchObject>(input: FilterIn<SO>): FilterOut<SO>
```

`controller` is the core's `Filter`: `{ filterIsActive(): boolean, handleToggle, handleFilter, handleUpdate, handleReset }`; its `handleUpdate` takes no `next`.

## Modal forms

```ts
/** values a new item starts with, or a function that finishes the item `open` fetched */
export type ModalItemDefaults<T extends IEntity> = Record<string, unknown> | object | ((item: T) => Promise<T>)
export type ModalFormIn<T extends IEntity> = {
    service: IEntityService<T>
    /**
     * the item `open` opens, read when it runs from the latest committed render; none opens a new one. A handler that
     * picks the item and opens it in one go passes it to `open(item)` instead.
     */
    value?: T
    /** values a new item starts with, or a function that finishes the item `open` fetched */
    itemDefaults?: ModalItemDefaults<T>
    closeOnSave?: boolean
    closeOnCancel?: boolean
    closeOnDelete?: boolean
    /** where a failed fetch is reported; the app's feedback when left out */
    feedback?: FeedbackSink
    /** the item it opened, and a setter that replaces it */
    onOpen?(item: T, setItem: (newItem: T) => void): void
    onClose?(item: T | undefined): void
    onSave?(result: SaveResult<T>): void
    /** the saved item: the owner's new `value` */
    onChange?(item: T | undefined): void
    onRemove?(item: T): void
    onCancel?(arg: { canceled: T; original?: T }): void
}
export type ModalFormOut<T extends IEntity> = {
    /**
     * the item the modal shows. `undefined` until it first opens, which its type does not say: read it only while
     * `isOpen`, and render the form then
     */
    item: T
    isOpen: boolean
    setItem(newItem: T): void
    /**
     * edits the item in place — `update((item) => (item.title = value))` — and re-renders; never copy it with a spread.
     * Does nothing before the first open, when there is no item.
     */
    update(change: (item: T) => void): void
    /**
     * opens `item`, or `value` when none is given; a saved item (one with an id) is fetched again, archived included,
     * so a list row is enough, and none starts a new item with the defaults. Call it from a handler
     * (`() => modal.open(row)`), not as one:
     * `onClick={modal.open}` would open the click event.
     */
    open: (item?: T) => Promise<void>
    close(): void
    handleSave(result: SaveResult<T>): void
    handleRemove(): void
    handleCancel(e: { canceled: T; original?: T }): void
    controller: ModalForm<T>
}
/**
 * A modal over one item, hosting a form: `open` starts a new item with the defaults when there is no `value`, or fetches
 * the saved one again (archived included); a failed fetch goes to the feedback and the modal stays closed. The
 * `closeOn…` flags are read when the form answers. Its events are the callback props. Needs a `RegiraProvider`.
 */
export declare function useModalForm<T extends IEntity>(input: ModalFormIn<T>): ModalFormOut<T>

export type OwnedModalIn<T extends IEntity & { id: number }> = {
    /** the item as the owner holds it, read when the modal opens */
    value?: T
    itemDefaults?: Record<string, unknown>
    /** the edited item, handed back on submit: the owner's new `value` */
    onChange?(item: T | undefined): void
    /** `isNew` when the item's `id` is 0 */
    onSave?(result: SaveResult<T>): void
    onCancel?(): void
}
export type OwnedModalOut<T extends IEntity & { id: number }> = {
    item: T
    isOpen: boolean
    setItem(value: T): void
    /** edits the item in place — `update((item) => (item.title = value))` — and re-renders; never copy it with a spread */
    update(change: (item: T) => void): void
    handleOpen(): void
    handleCancel(): void
    handleSubmit(): void
    controller: OwnedModal<T>
}
/**
 * A modal over an item its owner keeps, such as a row of an owned collection: `handleOpen` builds a fresh `Entity` from
 * `value` with a copy of `itemDefaults` over it, and `handleSubmit` hands the edited item back. Nothing goes to a server.
 */
export declare function useOwnedModal<T extends IEntity & { id: number }>(Entity: { new (): T }, input: OwnedModalIn<T>): OwnedModalOut<T>
```

## Owned collections

```ts
type CollectionIn<T> = {
    /** the owner's collection, as it holds it now; it may be unset */
    value?: Array<T>
    /** hands the owner a new collection: its next `value` */
    onChange?(value: Array<T>): void
    /** receives what the app passed to `handleSort`, unchanged */
    onSort?(e: any): void
}
type CollectionOut<T> = {
    /** never `undefined`: an unset collection reads as an empty one, and stays unset until a row is added */
    items: Array<T>
    setItems(value: Array<T>): void
    /** only hands `e` to `onSort`, and reorders nothing: the app's drag code writes the new order with `setItems` */
    handleSort(e: any): void
    handleSave(result: SaveResult<T>): void
}
export type OwnedCollectionIn<T> = CollectionIn<T> & {
    /**
     * Mints the add-row. Pass the owning model's named constructor — `createRow: () => OrderLine.create()` — and the
     * row arrives with its class field defaults and getters; without it the row is a bare `{ id: 0 }`.
     */
    createRow?: () => T
}
export type OwnedCollectionOut<T> = CollectionOut<T> & {
    /** the add-row; minted on mount */
    newItem: T | undefined
    resetNewItem(): Promise<void>
}
/**
 * An editor of a collection the owner holds (an order's lines): it hands the owner a new collection through
 * `onChange` rather than editing the one it was given, and never writes an unset collection on its own — a save sends
 * `[]` as "delete every row" and an unset one as "leave the rows alone". Two appends before the owner re-renders keep
 * both rows.
 */
export declare function useOwnedCollection<
    T extends IEntity & {
        id: number
    },
>(input: OwnedCollectionIn<T>): OwnedCollectionOut<T>
export type ListInputOut<T> = CollectionOut<T> & {
    /** the add-row, a bare `{ id: 0 }` */
    newItem: T
}
/** an editor of a list the owner holds, as {@link useOwnedCollection} without a model's add-row */
export declare function useListInput<
    T extends IEntity & {
        id: number
    },
>(input: CollectionIn<T>): ListInputOut<T>
export type ListItemInputIn<T> = {
    item: T
    /** the row's save: `{ saved: item, isNew }`, for the list's `handleSave` */
    onSave?(result: SaveResult<T>): void
    /** the row was marked deleted, or not any more */
    onRemove?(item: T): void
}
export type ListItemInputOut<T> = {
    item: T
    handleSave(): void
    /**
     * toggles the row's `_deleted` mark: an owned row is never spliced out. The API knows no `_deleted`: the owner's
     * service leaves the marked rows out of the save, and an absent row is what deletes it
     */
    handleRemove(item: T): void
}
/** one row's editor in a list */
export declare function useListItemInput<
    T extends IEntity & {
        id: number
        _deleted: boolean
    },
>(input: ListItemInputIn<T>): ListItemInputOut<T>
```

## Pool

```ts
/** One box per entity, shared by every view that shows it: an edit re-renders the views of that entity only. */
export declare class PoolCache extends CorePoolCache {
    constructor(options?: PoolCacheOptions)
}
/** the pool every store shares unless it is given another */
export declare const defaultPoolCache: PoolCache
/** the pooled store of an entity type over its service: its reads land in the pool, and `fromPool` reads it back */
export declare function createStore<T extends IEntity>(
    service: IEntityService<T>,
    type: string,
    cache?: IPoolCache,
    persistent?: boolean
): IPoolHandler<T>
/**
 * The store of an entity type, made on first use with the service the IoC container holds under `type`, in place of
 * Pinia's `defineStore`: `export const useProductStore = defineEntityStore<Product>(Product.name)`. The function is a
 * plain one, so it can be called outside a component too.
 */
export declare function defineEntityStore<T extends IEntity>(
    type: string,
    {
        cache,
        persistent,
    }?: {
        cache?: IPoolCache
        persistent?: boolean
    }
): () => IPoolHandler<T>
/**
 * One pooled entity — the instance every view of its id shares — and the way to edit it: `update((item) => …)` edits
 * it in place and re-renders every component that shows it, and only those. Copying the entity into `useState` drops
 * it out of the pool. An entity that is not pooled yet is added after the render, so a render never writes the pool.
 * A new entity (no id) is not pooled: the hook keeps the first one it is given while the id it is given stays the
 * same, and `update` edits it and re-renders this component. To start over on another new item, or to show the same
 * id from another store, remount the component with a `key`.
 */
export declare function usePooledEntity<T extends IEntity>(pool: IPoolHandler<T>, item: T): [T, (change: (item: T) => void) => void]
```

### Preloading

```ts
/** one settled `list` per preloaded type, in the order the types were given (from the core) */
export type PreloadResult = Array<PromiseSettledResult<unknown>>
export type PreloadOptions = {
    /** the pool the rows land in; `defaultPoolCache`, the one `defineEntityStore` reads, when left out */
    cache?: IPoolCache
}
/**
 * Lists every row of each entity type (`{ pageSize: 0 }`) into the pool, with the service the IoC container holds
 * under the type's name, as `defineEntityStore` finds it: `preload([Country, Currency])`. The types are kept through
 * the pool's cleanup. A type with no service registered fails its own entry, with a message that names it; the others
 * still preload. Each call replaces the batch the one before started. Returns `whenPreloaded()`. One preloader
 * serves the app; call it outside a render — from `regira.onAuthenticated`, an effect or a route loader.
 */
export declare function preload(
    types: Array<{
        name: string
    }>,
    { cache }?: PreloadOptions
): Promise<PreloadResult>
/**
 * Settles once every list of the latest `preload` has settled, a failed one included: one `PromiseSettledResult` per
 * type, in the order they were given. Called before any `preload`, it settles at once with no results.
 */
export declare function whenPreloaded(): Promise<PreloadResult>
```

## Screen and paging

```ts
// from the core, re-exported unchanged
export interface IScreenSize extends Array<number> {}
export interface IScreen {
    get size(): number[]
    get isExtraSmall(): boolean
    get isSmall(): boolean
    get isMedium(): boolean
    get isLarge(): boolean
    get isExtraLarge(): boolean
    get isExtraExtraLarge(): boolean
    get layout(): string
    updateSize(newSize: IScreenSize): void
    isSize(size: string): boolean
}
/** the breakpoints by minimum width (xs 0, sm 576, md 768, lg 992, xl 1200, xxl 1400): one shared object, assign a key to override */
export declare const SCREEN_SIZES: Record<string, number>

export type ScreenOut = {
    /** the viewport as [width, height], for this render */
    size: IScreenSize
    /** the breakpoints of `size`; `updateSize` assigns the shared size, which re-renders every component that reads it */
    screen: IScreen
}
/**
 * The viewport and its breakpoints. Every component reads the one window-size source the Vue `useScreen` reads too,
 * kept by a single debounced (250 ms) resize and orientationchange listener. A resize re-renders the components that
 * read it.
 */
export declare function useScreen(): ScreenOut

export type PagingIn = {
    /** the owner's paging: `page` and `pageSize`, as a search view's `pagingInfo` holds them */
    pagingInfo: IPagingInfo
    /** how many items there are in all */
    count: number
    /** the button budget on a viewport from the sm breakpoint up; half of it (rounded up) below. 9 when left out */
    maxPages?: number
    /** the page size when `pagingInfo.pageSize` is not a number; `DEFAULT_PAGESIZE` (10) when left out */
    defaultPageSize?: number
    /** `handleChangePage`: the owner's new paging info, `pagingInfo` with the chosen page */
    onChange?(pagingInfo: IPagingInfo): void
}
export type PagingOut = {
    page: number
    totalPages: number
    /** how many page buttons show: the budget, or fewer when there are fewer pages */
    totalVisiblePages: number
    firstPage: number
    lastPage: number
    /** the page numbers the buttons show, around `page` */
    pages: Array<number>
    /** the effective button budget — half of `maxPages` below the sm breakpoint */
    visibleMaxPages: number
    /**
     * the current location's href on page `p`: the rest of the query stays, page 1 drops `page`, and the hash goes, as
     * vue-router's `pagedRoute` does, the query encoded as `URLSearchParams` encodes it
     */
    pagedHref(p: number): string
    /** hands the owner `pagingInfo` with page `p` through `onChange` */
    handleChangePage(p: number): void
}
/**
 * A paging control's numbers: the page buttons around the current page, within a budget that halves on a phone and
 * follows the viewport, each page's href on the current location, and the handler that hands the owner the chosen
 * page. Reads React Router's location, so it renders inside a router.
 */
export declare function usePaging({ pagingInfo, count, maxPages, defaultPageSize, onChange }: PagingIn): PagingOut
```

A `pageSize` that is not a number counts as `defaultPageSize`, `DEFAULT_PAGESIZE` (10) when left out, and a page size of `0` is every row, on one page. `handleChangePage` keeps one identity, reads the
latest committed render's `pagingInfo` and `onChange`, and calls nothing once the component has unmounted.

## Feedback

```ts
/** what a feedback shows on this render, and the four methods a controller reports through */
export interface FeedbackView extends FeedbackSink {
    /** FeedbackStatus.none (""), pending ("Pending"), success ("Success") or failed ("Failed") */
    status: FeedbackStatus
    message: string
    /**
     * the server's field map (toFeedbackError) of a refused save or remove, with entity-level messages under "" — render
     * it beside message. Undefined for a refusal without one (a 403, 404 or 409, no answer): its text is in `message`, so
     * show `message` whenever `status` is FeedbackStatus.failed. FeedbackError = string | Record<string, string | Array<string>>
     */
    error: FeedbackError | undefined
    /** busy flag — `status === FeedbackStatus.pending`, so a view can disable its buttons without re-deriving it */
    isPending: boolean
}
/**
 * A feedback of the component's own. Pass it to another hook (`useSearchView({ …, feedback })`) and both report to
 * it; the methods keep one identity across renders.
 */
export declare function useFeedback(input?: FeedbackIn): FeedbackView
type FeedbackIn = {
    /** ms before a success hides itself (default 1500; 0 keeps it up); a pending or failed message stays */
    autoHideDelay?: number
}
```

## Online

```ts
export type OnlineOut = {
    /** the browser's online state, or what the app last set */
    isOnline: boolean
    /** sets the app's one online state — from what a request answered, say — and re-renders every `useOnline` user */
    setOnline(value: boolean): void
}
/**
 * The app's one online state, which follows the browser's online and offline events: every component that uses it
 * re-renders on a change. Needs no `RegiraProvider`; on a server it is online.
 */
export declare function useOnline(): OnlineOut
```

## Auth forms

```ts
export type LoginFormIn = {
    /** the username the form starts with */
    username?: string
    onSigningIn?(username?: string): void
    onSuccess?(username?: string): void
    onFail?(username?: string): void
    onForgotPassword?(username?: string): void
}
export type LoginFormOut = {
    username: string
    setUsername(value: string): void
    password: string
    setPassword(value: string): void
    failed: boolean
    signingIn: boolean
    isLockedOut: boolean
    /** the password was right but the account (or its e-mail/phone) is not confirmed yet */
    isNotAllowed: boolean
    /** the HTTP status of the last failed sign-in (401, 429, …); `undefined` before a failure and after one without a response */
    failedStatus: number | undefined
    handleSubmit(): Promise<void>
    handleForgotPassword(): void
}
/** a sign-in form over the app's auth state */
export declare function useLoginForm(input?: LoginFormIn): LoginFormOut
export type ChangePasswordFormIn = {
    onSuccess?(): void
    onFail?(ex?: any): void
}
export type ChangePasswordFormOut = {
    currentPassword: string
    setCurrentPassword(value: string): void
    newPassword: string
    setNewPassword(value: string): void
    confirmPassword: string
    setConfirmPassword(value: string): void
    isLoading: boolean
    isSuccess: boolean | undefined
    passwordsMatch: boolean
    isFormValid: boolean
    handleSubmit(): Promise<void>
}
export declare function useChangePasswordForm(input?: ChangePasswordFormIn): ChangePasswordFormOut
export type ForgotPasswordFormIn = {
    /** the username the form shows; a new one replaces what was typed */
    username?: string
    options: ForgotPasswordOptions
    onSuccess?(username?: string): void
    onFail?(ex?: any): void
    onLogin?(username?: string): void
}
export type ForgotPasswordFormOut = {
    username: string
    setUsername(value: string): void
    isLoading: boolean
    isFormValid: boolean
    isSuccess: boolean | undefined
    handleSubmit(): Promise<void>
}
export declare function useForgotPasswordForm(input: ForgotPasswordFormIn): ForgotPasswordFormOut
export type ResetPasswordFormIn = {
    /** the reset token from the recovery link (e-mail) */
    token: string
    onSuccess?(): void
    onFail?(ex?: any): void
    onLogin?(): void
}
export type ResetPasswordFormOut = {
    password: string
    setPassword(value: string): void
    confirmPassword: string
    setConfirmPassword(value: string): void
    isLoading: boolean
    isSuccess: boolean | undefined
    passwordsMatch: boolean
    isFormValid: boolean
    handleSubmit(): Promise<void>
}
export declare function useResetPasswordForm(input: ResetPasswordFormIn): ResetPasswordFormOut
```

`useLoginForm`'s `isLockedOut` and `isNotAllowed` read the `401` body of the last attempt; `failedStatus` is that
attempt's HTTP status, and `undefined` when the request got no answer. The hook has no text for any status: a rate
limit (`429`) reads as `failed` with `failedStatus === 429`, and its message is the app's own wording.

## Autocomplete

```ts
/** where the result panel goes: an inline style, `position: fixed` against the viewport */
export type ResultStyle = {
    position: "fixed"
    visibility: "visible" | "hidden"
    top: string
    bottom: string
    left: string
    right: string
    minWidth: string
    width: "max-content"
    maxWidth: string
    maxHeight: string | undefined
}
type IDefaultKey = number | string
export type AutocompleteIn<T = any, TKey = IDefaultKey | T> = {
    /** the selection, as the owner holds it: what `onChange` handed it arrives here on the owner's next render */
    value?: T
    /** the items a search without `search` filters on "starts with"; also the results shown before the first search. `[]` when left out */
    data?: Array<T>
    /** 10 when left out */
    maxResults?: number
    /** in ms; 250 when left out. Read on the first render */
    debounceTime?: number
    /** a click outside with no exact match selects the first result */
    autoSelect?: boolean
    /**
     * the arrow keys only highlight a result, and Enter or a click selects it — for a selection that acts at once (adds a
     * row, runs a search): without it each arrow key selects and fires `onSelect`. Once the results are in, a result's exact text, typed, is selected by Enter or by a click outside the
     * control. Enter with nothing to select leaves the panel open.
     */
    confirmSelection?: boolean
    /** the results for a term; `data` is searched without it. Read on the first render */
    search?(term?: string): Promise<Array<T>>
    /** an item's key, for `onIdChange`; the item itself when left out. Read on the first render */
    idSelector?(item?: T): TKey | undefined
    /** an item's text, for the input and the default rendering of a result; `toString()` when left out. Read on the first render */
    displayItemFormatter?(item?: T): string
}
export type AutocompleteCallbacks<T = any, TKey = IDefaultKey | T> = {
    /** the new selection: the owner's next `value` (Vue's `update:modelValue`) */
    onChange?(item: T | undefined): void
    /** the new selection's key (Vue's `update:idValue`) */
    onIdChange?(id: TKey | undefined): void
    /** after `onChange` and `onIdChange`, for a selection that acts rather than binds (Vue's `select`) */
    onSelect?(item: T | undefined): void
    /** the input's text, after each render that changed it (Vue's `qInput`) */
    onQInput?(q: string): void
}
export type AutocompleteOut<T = any, TKey = IDefaultKey | T> = {
    /** the input's text */
    q: string
    /** this render's results; `undefined` while a search is in flight */
    items: Array<T> | undefined
    /** the highlighted result, `-1` for none */
    selectedIndex: number
    isOpen: boolean
    isFocus: boolean
    isLoading: boolean
    /** the footer action that has the focus, `-1` while the input has it */
    footerIndex: number
    /** this render's `value` */
    selectedItem: T | undefined
    selectedId: TKey | undefined
    /** the result panel's inline style: `position: fixed` against the viewport, kept beside its control and inside the viewport */
    resultStyle: ResultStyle
    /** id for the results `listbox` — the input's `aria-controls` */
    listboxId: string
    /** id for the result at `index` — the input's `aria-activedescendant` while that result is highlighted */
    optionId(index: number): string
    /** the input's ref: the panel is placed against it, or against the `.rg-anchor` or `.input-group` it sits in */
    inputRef(el: HTMLElement | null): void
    /** the result panel's ref: it is measured, so that it opens on the side with room for it */
    resultRef(el: HTMLElement | null): void
    /** the controlled input's text */
    setQ(q: string): void
    setFocus(focused: boolean): void
    displayItemFormatter(item?: T): string
    /** the input's `onChange`: takes the typed text, clears the selection and searches */
    handleInput(q?: string): void
    handleChange(): void
    /** a click on a result, or Enter (`handleSelect(selectedItem, selectedIndex)`) */
    handleSelect(item: T | undefined, index: number): void
    /** opens the panel and searches; only the newest search fills `items` and clears `isLoading` */
    handleSearch(term?: string): Promise<void>
    /** the input's Escape: closes an open panel and clears text that selected nothing */
    handleEscape(e: { stopPropagation(): void; preventDefault(): void }): void
    openResults(): void
    /** closes the panel; a search still in flight fills nothing */
    closeResults(): void
    /** a click outside: closes after 250 ms, selecting an exact match first */
    closeGently(): void
    /** the arrow keys: `1` down, `-1` up; ↓ past the last result moves into the footer's actions */
    moveSelection(step: number): void
    /**
     * the `onKeyDown` of a `.rg-autocomplete__footer` inside the result panel: the arrow keys, Home and End move between
     * its actions and ↑ goes back to the input; Escape closes the panel, Tab closes it with the focus back on the input
     */
    handleFooterKeydown(e: { key: string; preventDefault(): void; stopPropagation(): void }): void
    checkMatch(): void
    clearSelection(): void
    reset(): void
    controller: Autocomplete<T, TKey>
}
/**
 * A headless autocomplete (an ARIA combobox): the text, the results of a debounced search, the highlighted result, the
 * keyboard, and a controlled selection the owner holds as `value` and gets back through `onChange`. It renders nothing:
 * the app renders the input and the result panel, binds `inputRef` and `resultRef`, and styles the panel with
 * `resultStyle`, which places it `position: fixed` beside the control — portal it to `document.body` so that no
 * scrolling ancestor clips it. While the panel is open, it follows its control once per frame.
 */
export declare function useAutocomplete<T = any, TKey = IDefaultKey | T>(
    props: AutocompleteIn<T, TKey>,
    callbacks?: AutocompleteCallbacks<T, TKey>
): AutocompleteOut<T, TKey>
```

`ResultStyle` is exported for typing a panel's style. `controller` is the core's autocomplete, exported as the type
`AutocompleteController`: the same actions over
boxes (`q`, `items`, `selectedIndex`, `isOpen`, `isFocus`, `isLoading`), plus `selectedItem()`, `setSelectedItem(value)`,
`setSelection(item?, index?)`, `syncQ()`, `syncModelValue()` and `dispose()`, which the hook calls itself.
