# Regira Entities — API Signatures Reference

Verbatim TypeScript signatures for the front-end CRUD client (`@regira/modules/vue/entities`).

> **AI rule:** Do not guess a signature, generic parameter, or option name — look it up here first.
> Every block shows the `import` specifier above it. The barrel `@regira/modules/vue/entities`
> re-exports everything below except what a block marks internal or not re-exported; the deeper specifiers (`/abstractions`, `/details`, `/form`) are
> also published for granular imports. Full specifier list:
> [entities.namespaces.md](entities.namespaces.md).

## Table of contents

1. [Entity contracts](#1-entity-contracts)
2. [Service contracts](#2-service-contracts)
3. [Search, paging, sort](#3-search-paging-sort)
4. [Config & descriptor](#4-config--descriptor)
5. [Overview composables](#5-overview-composables)
6. [Details, form, filter composables](#6-details-form-filter-composables)
7. [Pooling (entity cache)](#7-pooling-entity-cache)
8. [Navigation](#8-navigation)
9. [Tree, preloading, utilities](#9-tree-preloading-utilities)
10. [Wiring (IoC + HTTP)](#10-wiring-ioc--http)
11. [Lean views (`EntityOverview` / `EntityForm`)](#11-lean-views-entityoverview--entityform)

---

## 1. Entity contracts

```ts
import { type IEntity, isNewEntity } from "@regira/modules/vue/entities"
export interface IEntity {
    get $id(): number | string // uniform identifier
    get $title(): string | undefined // uniform label used for display
}
// true for an unsaved-entity sentinel: null | undefined | "new" | "" | a non-positive number (0 or a negative temp id). save() inserts these.
export function isNewEntity(id: number | string | null | undefined): boolean
```

```ts
import { EntityBase } from "@regira/modules/vue/entities"
export abstract class EntityBase implements IEntity {
    constructor()
    abstract get $id(): string | number
    abstract get $title(): string | undefined
}
// EntityBase also defines a non-contract `entityType` getter on its prototype = this.constructor.name
```

---

## 2. Service contracts

```ts
import type { IEntityService } from "@regira/modules/vue/entities"
export interface IEntityService<T extends IEntity = IEntity> {
    details(id: number | string, so?: ISearchObject): Promise<T | undefined> // `{ archived: ArchivedFilter.included }` resolves an archived row
    list(so?: object): Promise<Array<T>> // a positive pageSize is clamped to the server's MaxPageSize (100 under UseDefaults()), without an error: use search() and compare count to detect a short list
    search(so?: object): Promise<SearchResult<T>>
    searchUnion(searchObjects: Array<object>, extra?: IPagingInfo | ISortByInfo): Promise<SearchResult<T>>
    save(item: T): Promise<SaveResult<T>>
    patch?(id: number | string, changes: Record<string, unknown>): Promise<T | undefined> // optional: a service of your own keeps compiling
    remove(item: T): Promise<void>
    toEntity(item: object): T
    newEntity(values?: Record<string, any>): Promise<T>
}
```

Result envelope types (`import type { ... } from "@regira/modules/vue/entities"`):

```ts
export type DetailsResult<T> = { item: T; duration?: number }
export type ListResult<T> = { items: Array<T>; duration?: number }
export type SearchResult<T> = { items: Array<T>; count: number; duration?: number }
export type SavedResult<T> = { item: T; isNew: boolean; duration?: number } // raw server insert/update shape
export type SaveResult<T> = { saved: T; isNew: boolean; affected?: number; duration?: number } // returned by save()
export type DeleteResult<T> = { item: T; affected?: number; duration?: number }
```

> **Note:** `SavedResult` (`{ item }`) ≠ `SaveResult` (`{ saved }`). The server returns `SavedResult`;
> `save()` repackages it into `SaveResult` (`insert()`/`update()` return the item alone). Bind overview/form results
> to `saved`.

```ts
import { EntityServiceBase } from "@regira/modules/vue/entities"
export abstract class EntityServiceBase<T extends IEntity> implements IEntityService<T>, HasDefaultPageSize {
    protected axios: AxiosInstance
    protected config: IConfig
    defaultPageSize: number
    constructor(axios: HttpClient, config: IConfig) // an AxiosInstance is an HttpClient (http.signatures.md)
    details(id: string | number, so?: ISearchObject): Promise<T | undefined> // `so` becomes the query string on `GET /{id}`
    list(so?: ISearchObject & IPagingInfo & Partial<ISortByInfo>): Promise<Array<T>>
    search(so?: ISearchObject & IPagingInfo & Partial<ISortByInfo>): Promise<SearchResult<T>>
    searchUnion(searchObjects: Array<ISearchObject>, extra?: IPagingInfo | ISortByInfo): Promise<SearchResult<T>>
    save(item: T): Promise<SaveResult<T>>
    patch(id: string | number, changes: Record<string, unknown>): Promise<T | undefined> // PATCH /{id} as application/merge-patch+json → the saved row
    remove(item: T): Promise<void>
    update(item: T): Promise<T | undefined>
    insert(item: T): Promise<T | undefined>
    protected fetchItems<TResult extends { items: Array<T> }>(api: string, so?: ISearchObject & IPagingInfo & Partial<ISortByInfo>): Promise<TResult>
    protected processItem(item: T | undefined): T | undefined // hydrates `created`/`lastModified` strings to Date
    protected prepareItem(item: T): T // strips top-level properties whose key starts with "_" (does not recurse); gets copyForSave's copy, its rows marked `_deleted` already left out at every depth
    protected copyForSave(item: T): T // the shallow, prototype-keeping copy insert/update hand prepareItem, so a refused save leaves the form alone
    protected createInstance<T>(type: { new (): T }): T
    newEntity(values?: Record<string, any>): Promise<T>
    abstract toEntity(item: Object): T // the ONLY required override
}
```

⚠️ **`toEntity` must be idempotent.** `fromPool` and the library's `FormModalButton.modalTitle` call it from
inside a `computed`, so an unconditional conversion (`item.startsOn = new Date(item.startsOn)`) mutates the
computed's own reactive dependency and Vue aborts with `Maximum recursive updates exceeded` — reported
against the **library** component, which sends you looking in the wrong file. Return an existing instance
untouched, and guard every extra date/field conversion (`liftDates`, §9, converts only a string):

```ts
override toEntity(item: object): Entity {
    if (item instanceof Entity) return item
    const entity = liftDates(Object.assign(this.createInstance(Entity as new () => Entity), item || {}), "startsOn")
    // an owned-collection lift needs the same guard — a fresh array is a mutation like a fresh Date
    if (entity.lines?.some((row) => !(row instanceof Line))) entity.lines = entity.lines.map((row) => Line.create(row))
    return entity
}
```

```ts
import { JSONService } from "@regira/modules/vue/entities"
// In-memory variant: fetches the full list once, then runs all CRUD client-side over a shared cache keyed by `key`.
export abstract class JSONService<T extends IEntity> extends EntityServiceBase<T> {
    protected key: string
    constructor(axios: HttpClient, config: IConfig, key: string)
    get cachedItems(): Array<T>
    set cachedItems(value: Array<T>)
    fetchJSONItems(): Promise<Array<T>>
    details(id: string | number): Promise<T | undefined> // client-side lookup — takes no search object (static JSON has no archived rows)
    list(so?: ISearchObject & IPagingInfo & Partial<ISortByInfo>): Promise<T[]>
    search(so?: ISearchObject & IPagingInfo & Partial<ISortByInfo>): Promise<SearchResult<T>>
    save(item: T): Promise<{ saved: T; isNew: boolean }>
    patch(id: string | number, changes: Record<string, unknown>): Promise<T | undefined> // applied to the cached row client-side
    remove(item: T): Promise<void>
    processSearchObject(so?: ISearchObject): ISearchObject
    abstract toEntity(item: Object): T
}
```

---

## 3. Search, paging, sort

```ts
import { SearchObjectBase, DefaultSearchObject, ArchivedFilter } from "@regira/modules/vue/entities"
export interface ISearchObject extends Record<string, any> {
    q?: string // free-text search
    archived?: ArchivedFilter // omitted when unset → the server hides archived rows
}
export enum ArchivedFilter {
    excluded = "excluded", // archived rows invisible
    only = "only", // archived rows only — the recycle bin
    included = "included", // live + archived
}
export abstract class SearchObjectBase implements ISearchObject {
    q?: string
}
export class DefaultSearchObject extends SearchObjectBase {}
```

> **`archived` (search object) ≠ `isArchived` (entity).** `archived` selects which rows a read returns;
> `isArchived` is the row's own flag that `DELETE` sets and `useForm.handleRestore` clears. Declare
> `archived?: ArchivedFilter` on your `SearchObject` only when the UI exposes archived rows.

> ⚠️ **Paging and sorting are not members of `SearchObjectBase` — they ride the call argument.**
> `SearchObjectBase` carries only `q` (+ your filter fields), so `so.pageSize = 25` / `so.sortBy = [...]` on a
> scaffolded instance does **not** type-check (`TS2339`), and paging never belongs on the class. `pageSize`/`page`
> come from `IPagingInfo`, `sortBy` from `ISortByInfo`, and the call parameter is their intersection:
> `search(so?: ISearchObject & IPagingInfo & Partial<ISortByInfo>)`. A view you write passes them inline:
>
> ```ts
> const { items, count } = await service.search({ ...searchObject.value, pageSize: 0, sortBy: ["StartDesc"] })
> ```
>
> `ISearchObject extends Record<string, any>`, so an API-specific key that is on neither interface reaches the
> query string just as well — no cast needed (`{ ...so, tenantId: 3 }`). Arrays serialize as repeated keys,
> which is why `sortBy` accepts an array.
>
> The overview composables (`useSearchView`, `useListView`) add the paging only: they send the search object
> spread flat with `pagingInfo`. An overview the user sorts declares `sortBy?: string | Array<string>` (one with its own
> includes, `includes?: Array<string>`) on its `SearchObject`, and the composables send it with the filters.
> `useRouteOverview` restores it from the URL, where one sort comes back as a plain string unless the search object
> holds an array for it (`sortBy = []`): read it with `[s].flat()[0]` (§5). A sort every request needs belongs in
> `baseQueryParams` (§4). `new PagingInfo(pageSize?, page?)` is for the overview composable's
> `pagingInfo` ref, **not** for `search()` — there is no nested `{ paging: … }` shape.

```ts
import { PagingInfo, DEFAULT_PAGESIZE } from "@regira/modules/vue/entities"
export const DEFAULT_PAGESIZE = 10
export interface IPagingInfo {
    pageSize?: number
    page?: number
}
export class PagingInfo implements IPagingInfo {
    page: number
    pageSize: number
    constructor(pageSize?: number, page?: number) // defaults: pageSize = DEFAULT_PAGESIZE, page = 1
}
```

```ts
import { SortByInfo } from "@regira/modules/vue/entities"
export interface ISortByInfo {
    sortBy: string | Array<string>
}
export class SortByInfo implements ISortByInfo {
    sortBy: string | Array<string>
}
```

---

## 4. Config & descriptor

```ts
import type { IConfig } from "@regira/modules/vue/entities"
import { NavTypes } from "@regira/modules/vue/entities"
export interface IConfig extends Record<string, any> {
    name?: string
    key: string // drives route names: `${key}Overview`, `${key}Details`, `${key}Fiche`, `${key}Form`
    requires?: Array<string>
    isComplex?: boolean // form on a Details PAGE (default true) vs a modal; also gates the FilterAdv toggle.
    //                     >~6 fields, any relation or any collection → page. Distinct from the back-end
    //                     simple/complex split, which is about For<> generic arity.
    canWrite?: () => boolean // may the signed-in user create/edit/delete it? Absent = yes. While false the scaffolded
    //                          Overview hides "New" and shows read-only rows, Details a read-only form (entities.patterns →
    //                          Permission-gated UI). Hides buttons only — the API still authorizes every write
    routePrefix: string // the slice's URL path, without the leading "/": one segment ("products") or several ("admin/products")
    baseQueryParams?: Record<string, unknown> // merged under every list/search request: the search object wins per key
    initialQuery?: Record<string, unknown> // seeds the generated nav link's route query — nothing else reads it
    overviewTitle?: string
    detailsTitle?: string
    description?: string
    icon?: string
    defaultPageSize: number // rows per page for the service and the overviews; required, DEFAULT_PAGESIZE (10) is the usual value; 0 → every row (capped by the API's MaxPageSize)
    api: string // base path; every *Url below except searchUrl defaults to `api` when omitted, resolved into an object of the service's own that inherits from this one (this object is left as written)
    detailsUrl?: string
    listUrl?: string
    searchUrl?: string // defaults to `api + "/search"`, the counted endpoint every Regira controller exposes; `searchUrl: api` for a server without it
    saveUrl?: string
    deleteUrl?: string
}
export enum NavTypes {
    dashboard = "Dashboard",
    navbar = "Navbar",
}
```

⚠️ **`initialQuery` has exactly one consumer:** `createNavItem` copies it into the generated dashboard/navbar
link's route query. It is therefore **lost on refresh and on a deep link** — anything that must hold for every
request (`sortBy`, `includes`, a default filter) belongs in `baseQueryParams`. The search object wins per key, so a
filter the client must not lift belongs on the API.

```ts
import { EntityDescriptor } from "@regira/modules/vue/entities"
type IEntityControls = { Overview?: any; Details?: any; Form?: any; Fiche?: any }
export interface IEntityDescriptor<T extends IEntity = IEntity> extends IEntityControls {
    Entity: { name: string; new (): T }
    serviceBuilder: (sp: IServiceProvider) => IEntityService<T>
    config: IConfig
    get key(): string
}
export class EntityDescriptor<T extends IEntity = IEntity> {
    constructor(
        Entity: { name: string; new (): T },
        serviceBuilder: (sp: IServiceProvider) => IEntityService<T>,
        config: IConfig,
        { Overview, Details, Form, Fiche }: IEntityControls
    )
    get key(): string // = Entity.name
}
```

> **Note:** `EntityDescriptor` is an alternative API; the demos wire entities with a plain `IConfig`
> object + IoC registration instead. See [entities.instructions.md](entities.instructions.md).

---

## 5. Overview composables

```ts
import { useSearchView, useListView, useOverviewCore, useRouteOverview } from "@regira/modules/vue/entities"
export const DEFAULT_DEBOUNCE = 250 // internal — NOT re-exported from the barrel

export type OverviewCoreIn<T extends IEntity, SO extends ISearchObject = ISearchObject> = {
    service: IEntityService<T>
    searchObject: SO // a plain INSTANCE (new SearchObject()); a ref is TS2559 only with explicit type args
    defaultPageSize?: number
}
export type OverviewCoreOut<T extends IEntity, SO extends ISearchObject = ISearchObject> = {
    searchObject: Ref<SO> // the same object as a ref: what the view binds and mutates
    pagingInfo: Ref<IPagingInfo>
    // undefined until the first fetch resolves. handleSave, handleRemove and loadMore assign a new array, so a shallow
    // watch(items) fires on each: read items.value each time, a variable that holds the array goes stale.
    items: Ref<Array<T> | undefined>
    itemsCount: Ref<number | undefined> // search: the server's total across pages; list: the rows' own length
    isLoading: Ref<boolean>
    feedback: FeedbackOut
    // applySave/applyRemove share the "newest wins" gate with searchHandler/listHandler: only the newest
    // call writes feedback/isLoading, so a save settling mid-fetch cannot clear the spinner the fetch owns.
    // The return value is never gated — the caller still learns what the server said.
    applySave(item: T): Promise<SaveResult<T> | undefined> // undefined = the save failed
    applyRemove(item: T): Promise<boolean> // false = the server refused the delete (a validator's 400, 409, 403, …)
    handleSave({ saved, isNew }: SaveResult<T>): void // replaces the row by $id, or appends a new one and raises itemsCount
    handleRemove(item: T): void // drops the row by $id and lowers itemsCount (never below 0); a row not listed changes nothing
    resetPage(): void
}
export interface IListViewIn<T, SO> extends OverviewCoreIn<T, SO> {
    debounceDelay?: number
}
export interface ISearchViewIn<T, SO> extends IListViewIn<T, SO> {
    // A list that grows instead of turning pages ("Show more", a screen that must not shift while more loads):
    // loadMore() adds the server's next page below the rows on screen, and searchHandler() without resetPaging fetches
    // every page on screen again, one request per page, so a refresh keeps the list's length and place.
    // searchHandler(true) starts the list over at one page. pagingInfo.page is not used, and no Paging goes with it.
    // pageSize must not exceed the API's MaxPageSize (100 with UseDefaults()), or a page comes back short.
    append?: boolean // default false
}
export interface ISearchViewOut<T, SO> extends OverviewCoreOut<T, SO> {
    // ⚠️ NOTHING HERE FETCHES ON MOUNT. useRouteOverview, a separate composable, runs the first search, in a
    // hand-written view too; a view without it runs its own: onAuthenticated(() => searchHandler(true)). Never both.
    // Concurrent calls are safe: only the newest writes items/count/feedback/isLoading, so a slower earlier
    // search cannot overwrite a newer result (useRouteOverview's mount fetch racing the `onAuthenticated`
    // re-search on a hard reload, a filter change, fast paging). The same gate covers applySave/applyRemove,
    // which write the same isLoading/feedback.
    searchHandler(resetPaging?: boolean): Promise<void>
    debouncedSearchHandler(resetPaging?: boolean): Promise<void>
    // append only: the server's next page below the rows on screen, in two requests: the last page fetched again, then
    // the next. Rows already on screen are dropped by $id, so no row shows twice, and rows that moved up because a row
    // left the server's result since (deleted, or edited out of the filter while the screen keeps it; up to a page of
    // them) are picked up from the last page, not skipped. A list that drifted further is realigned by searchHandler().
    // Does nothing while a search runs; a call while one loads joins it; a new search drops a page that settles after
    // it. Without append it does nothing.
    loadMore(): Promise<void>
    hasMore: ComputedRef<boolean> // append only: the server has rows past the pages fetched so far; false without append
}
export interface IListViewOut<T, SO> extends OverviewCoreOut<T, SO> {
    // Sends the current searchObject + pagingInfo to service.list(); same concurrency guarantee as
    // searchHandler, and the same ⚠️: nothing here fetches on mount; useRouteOverview or the view starts the first one
    listHandler(): Promise<void>
    debouncedListHandler(): Promise<void>
}

export function useSearchView<T extends IEntity, SO extends ISearchObject = ISearchObject>({
    service,
    searchObject,
    defaultPageSize,
    debounceDelay,
    append,
}: ISearchViewIn<T, SO>): ISearchViewOut<T, SO>
export function useListView<T extends IEntity, SO extends ISearchObject = ISearchObject>({
    service,
    searchObject,
    defaultPageSize,
    debounceDelay,
}: IListViewIn<T, SO>): IListViewOut<T, SO>
export function useOverviewCore<T extends IEntity, SO extends ISearchObject = ISearchObject>({
    service,
    searchObject,
    defaultPageSize,
}: OverviewCoreIn<T, SO>): OverviewCoreOut<T, SO> & OverviewCoreInternals
// OverviewCoreInternals = { claimWrite(): () => boolean } — the shared "newest wins" gate useSearchView and
// useListView build their handlers on. Internal: it is NOT part of ISearchViewOut/IListViewOut.
```

⚠️ **`applySave` and `applyRemove` both report failure through their return value, and both need guarding.**
They catch the error and raise it through `feedback`, so a rejected write does not throw at the call site —
the caller decides what happens to the list. Apply the result before mutating it:
`if (await applyRemove(item)) handleRemove(item)`. Calling `handleRemove(item)` unconditionally leaves the
failure message up and removes the row anyway, which is the shape a 409 on a still-referenced row takes.

```ts
export type RouteOverviewIn<SO extends ISearchObject = ISearchObject> = {
    pagingInfo: Ref<IPagingInfo>
    searchObject: Ref<SO>
    /** the page size of a URL that names none; left out, the page size `pagingInfo` started with */
    defaultPageSize?: number
    handler(): Promise<void>
}
export type RouteOverviewOut = {
    updateOverviewRoute(resetPaging?: boolean): void
    routeSearchHandler(): Promise<void>
    routeWatcher: WatchStopHandle
}
export function useRouteOverview({ pagingInfo, searchObject, defaultPageSize, handler }: RouteOverviewIn): RouteOverviewOut
```

⚠️ **`useRouteOverview` owns the search object.** Every search it runs first replaces `searchObject.value` with a
plain object parsed from the route query, typed after the values the search object holds — its current one, then
the one the view started with: a key holding an array comes back as an array, one value included (`?categoryId=12` →
`["12"]`); a number or boolean, and the items of an array holding a number or boolean, as that type. Any other key
comes back as the query's **string** (`"5"`, ISO dates — the API binds them), a repeated one as `string[]`. Declare a
default (`categoryId: number[] = []`, `open = true`) for a key to come back typed. The instance is no longer your
`SearchObject` class. The one exception is the first search on mount: a URL with no search parameters keeps
the search object the view passed to `useSearchView`, so its defaults apply. Once the user filters,
`updateOverviewRoute` writes the whole search object — defaults included — to the URL (a `Date` as ISO-8601
with its offset), which is also what a reload restores.

`updateOverviewRoute` pushes onto the **current** route — it spreads `router.currentRoute` and replaces only
`query`, never naming a slice route. So a slice's `Overview` can be embedded in any app-owned view (a saved-
queue rail, a split view, a dashboard with a live list) and its filters and paging sync to that view's URL
instead of navigating away to `/entities`. The paired constraint: `routeWatcher` re-runs the search only while
the route **name** is unchanged, so a filter handler that pushes to a different named route stops the watcher.

`OverviewProps<T>` / `OverviewEmits<T>` (for custom overview components; only `OverviewEmits` is re-exported — the
`*In` / `*Out` shapes above and `OverviewProps` are declared but not importable, so write the props type locally):

```ts
export interface OverviewProps<T> {
    modelValue: Array<T>
    config: IConfig
    title: string
    service: IEntityService<T>
}
export interface OverviewEmits<T extends IEntity, SO extends ISearchObject = ISearchObject> {
    "update:modelValue": [Array<T>]
    "update:searchObject": [SO]
    "update:pagingInfo": [IPagingInfo]
    save: [SaveResult<T>]
    remove: [T]
    "request-save": [T]
    "request-remove": [T]
}
```

---

## 6. Details, form, filter composables

```ts
import { useDetails } from "@regira/modules/vue/entities"
export function useDetails<T extends IEntity>(entityService: IEntityService<T>, feedback?: FeedbackOut): DetailsOut<T>
export type DetailsOut<T> = {
    item: Ref<T | undefined> // undefined until the onMounted load resolves, while another id loads, and after a 403/404 — guard with v-if="item"
    routeId: ComputedRef<string> // the route's :id, "new" on an insert; a change on the same route re-runs load(), except one that leaves "new"
    isNew: ComputedRef<boolean>
    overviewUrl?: RouteRecordRaw | string
    isForm: ComputedRef<boolean>
    isFiche: ComputedRef<boolean>
    hasFiche: ComputedRef<boolean>
    isLoading: Ref<boolean> // a request is in flight
    isLoaded: Ref<boolean> // the latest load has finished, succeeded or failed. Not fetched yet = !isLoaded; not found = isLoaded && !item
    feedback: FeedbackOut
    // Concurrent calls are safe: only the newest writes item/feedback/isLoading, so the anonymous mount load
    // that 401s cannot paint its banner over the retry that already succeeded (same rule as searchHandler).
    // A load that answers after unmount writes and reports nothing; a failure names the id it loaded
    load(): Promise<void>
}
```

> `useDetails` (and `useModal`) load with `archived: ArchivedFilter.included`, so a soft-deleted row opens
> in the form with its Restore button instead of 404-ing. Row security is unaffected.

> **Defaults for a new item.** On `…/new`, `useDetails` builds the item with `entityService.newEntity({})`, and the
> modal path passes its `itemDefaults` into the same call. Defaults every new item needs — the acting customer, an
> initial status — go in the slice's `EntityService`, which both paths reach through the pooled store:
> `override newEntity(values?: Record<string, any>) { return super.newEntity({ status: "Open", ...values }) }`.
> A caller's `itemDefaults` still win over them.

```ts
import { useForm, formDefaults, FormStates } from "@regira/modules/vue/entities"
export interface FormProps<T> {
    modelValue: T
    readonly?: boolean
    isPopup?: boolean
}
export interface FormEmits<T> {
    (e: "update:modelValue", item?: T): void
    (e: "save", result: SaveResult<T>): void
    (e: "remove", item: T): void
    (e: "restore", item: T): void
    (e: "cancel", arg: { canceled: T; original?: T }): void
    (e: "changeState", state: FormStates): void
}
// a write emits `pending`, then one final state: `saved` (save/restore succeeded), `removed` (delete succeeded)
// or `error` (the server refused the write, or it failed)
export enum FormStates {
    pending = "Pending",
    saved = "Saved",
    removed = "Removed",
    error = "Error",
}
export const formDefaults: { readonly: boolean; isPopup: boolean }
export interface FormIn<T extends IEntity> {
    entityService: IEntityService<T>
    props: { modelValue: T; readonly?: boolean; isPopup?: boolean } // pass the component's props object itself
    emit: FormEmits<T>
    feedback?: FeedbackOut // defaults to a fresh useFeedback()
    afterInsertRoute?: (saved: T) => RouteLocationRaw // where an insert goes in place of its own route with the new id; replaces `/new`, not used when props.isPopup
}
export function useForm<T extends IEntity>({ entityService, props, emit, feedback, afterInsertRoute }: FormIn<T>): FormOut<T>
export interface FormOut<T> {
    item: Ref<T>
    original?: Ref<T> // a copy of the row as loaded or saved; item starts as props.modelValue itself, edited in place
    feedback: FeedbackOut
    failure: Ref<{ status?: number; title?: string } | undefined> // the last refused write's HTTP status and ProblemDetails title (no status: a network failure); cleared when a write starts and by a new modelValue — a 409 "Concurrency conflict" is a stale token, "Conflict" a constraint
    handleCancel(): void
    handleSubmit(): Promise<void>
    handleRemove(): Promise<void> // ⚠ takes NO args — removes item.value
    handleRestore(): Promise<void> // unarchive: sets the entity's isArchived=false then saves (write path needs no query param); no-op when readonly, like handleSubmit/handleRemove
}
```

**What `handleSubmit` does besides saving**, in order: `feedback.pending` → `entityService.save` → `feedback.success`
→ emits `save` → replaces `item` and `original` with copies of the saved entity → emits `update:modelValue` →
on an **insert**, unless `props.isPopup`, `router.replace`s the current route with `params.id` set to the new id
(query and hash kept, `src` dropped), or with the route `afterInsertRoute(saved)` gives. That replace is not awaited,
so a component that navigates in the same tick — a route write of its own — cancels it and leaves the URL on `/new`.
A `@save` handler runs before the replace, so a navigation there is the one cancelled: to leave the form's route after
an insert, pass `afterInsertRoute: (saved) => ({ name: "TicketConversation", params: { id: saved.$id } })`.
A write that answers after the form unmounted reports to `feedback` (success, or the failure) and stops there: no
event, no navigation.
`props.readonly` and `props.isPopup` are read each time a handler runs, so a form whose access resolves after mount
(a permission-gated `:readonly`) follows it.

The item becomes what the server answered: a relation or value the API leaves out of it is gone from the form
([below](#a-save-whose-answer-leaves-relations-out)).

> **`handleRemove` arity differs by composable.** The **form**'s `handleRemove()` takes **no arguments**
> (it removes the bound `item.value`); the **overview**'s `handleRemove(item: T)` takes the row. Don't
> pass the item to the form's `handleRemove` — it's a common type error.

```ts
import { useModal, formModalDefaults } from "@regira/modules/vue/entities"
export interface FormModalProps<T> extends FormProps<T> {
    title?: string
    fullWidth?: boolean
    closeOnSave?: boolean
    closeOnDelete?: boolean
}
export interface FormModalEmits<T> extends FormEmits<T> {
    (e: "open", item: T, update: (newItem: T) => void): void
    (e: "close", item?: T): void
}
export const formModalDefaults: { closeOnSave: boolean; closeOnDelete: boolean }
export interface FormModalIn<T extends IEntity> {
    entityService: IEntityService<T>
    model: Ref<T | undefined>
    itemDefaults?: Ref<Record<string, unknown>> | Record<string, unknown> | Ref<object> | ((item: T) => Promise<T>)
    closeOnSave?: boolean
    closeOnCancel?: boolean
    closeOnDelete?: boolean
    emit: FormModalEmits<T>
    feedback?: FeedbackOut
}
export interface FormModalOut<T extends IEntity> {
    item: Ref<T>
    isOpen: Ref<boolean>
    feedback?: FeedbackOut
    close(): void
    open(): void
    handleSave({ saved, isNew }: SaveResult<T>): void
    handleRemove(): void
    handleCancel(e: { canceled: T; original?: T }): void
}
// declared as useModalForm; the barrels re-export ONLY the useModal alias — always import useModal
export const useModal: typeof useModalForm
declare function useModalForm<T extends IEntity>({
    entityService,
    model,
    itemDefaults,
    closeOnSave,
    closeOnCancel,
    closeOnDelete,
    emit,
    feedback,
}: FormModalIn<T>): FormModalOut<T>
```

```ts
// FormModalButton — the workhorse edit affordance: a button that opens the entity's Form in a modal. Each
// slice re-exports its own from details/FormModalButton.vue (import { FormModalButton } from "@/entities/<slice>").
// Props: { modelValue?: T; readonly?; itemDefaults?; initialTab?; label?; closeOnSave?; fullWidth? }
// Emits: FormModalEmits<T> + update:modelValue | save(SaveResult<T>) | remove(T) | restore(T) | cancel | open | close
// In an overview row, forward @save AND @remove — a delete from inside the modal leaves the row stale otherwise.
// open() re-reads the row with details() (archived-inclusive) before showing the form, so a slim nested DTO opens it
// and the pooled copy is refreshed.
```

```ts
import { useFilter, type FilterEmits } from "@regira/modules/vue/entities" // FilterIn / FilterOut are not re-exported
export interface FilterIn<SO> {
    searchObject: Ref<SO>
    emit: FilterEmits<SO>
    Constructor?: new () => SO
}
export interface FilterEmits<SO> {
    (e: "update:modelValue", args: SO): void
    (e: "filter", args: SO): void
    (e: "toggle-adv"): void
    (e: "close"): void
}
export interface FilterOut {
    filterIsActive: ComputedRef<boolean | undefined>
    handleToggle(): void
    handleFilter(): void
    handleUpdate(): void
    handleReset(): void
}
export function useFilter<SO extends ISearchObject = DefaultSearchObject>({ searchObject, emit, Constructor }: FilterIn<SO>): FilterOut
// handleUpdate = emit update:modelValue + filter (the one to bind on inputs); handleFilter = filter only.
// handleUpdate / handleReset emit filter with the object they just emitted as update:modelValue (a shallow copy /
// every key undefined); handleFilter emits the model as it is.
```

⚠️ **`useFilter` refreshes nothing on its own — bind `handleUpdate` on every filter input.** A native
`<input>` takes `@change="handleUpdate"`; a custom component (`InputSelector`, `SelectorDropdown`, `NullableCheckBox`,
`DateInput`) emits Vue custom events only, so it needs `@select="handleUpdate"` /
`@update:modelValue="handleUpdate"`. Miss it and the results **and** the result count keep showing the
previous search while the control displays the new value. Do **not** substitute a deep `watch` on the search
object — that refetches on every keystroke.

**Feedback** — the overview / details / form composables each return `feedback: FeedbackOut`
(from `@regira/modules/vue/ui`). Its surface (use these method names — they are not auto-completed elsewhere):

```ts
import type { FeedbackOut } from "@regira/modules/vue/ui"
import type { FeedbackError } from "@regira/modules/vue/ui" // string | Record<string, string | string[]>
// reactive(): read the fields directly, no .value — :disabled="feedback.isPending"
export interface FeedbackOut {
    status: FeedbackStatus // "" | "Pending" | "Success" | "Failed"
    message: string
    error: FeedbackError | undefined
    readonly isPending: boolean // busy flag — gate submit buttons on it
    pending(msg: string): void // every setter REQUIRES a message
    success(msg: string): void
    fail(msg: string, errors?: FeedbackError): void // a field map or text — toFeedbackError(ex) reads a failed request
    reset(): void
}
```

Owned child collections (`import { ... } from "@regira/modules/vue/entities"`):

⚠️ The `T extends IEntity & { id: number }` constraint means an **owned child model must still extend
`EntityBase`** (`$id` / `$title`) even though it has no service, no config and no store of its own.

```ts
export function useOwnedCollection<T extends IEntity & { id: number }>({
    props,
    emit,
    createRow, // () => T — mints the add-row from your model; without it the row is a bare { id: 0 }
}: Input<T>): {
    items: WritableComputedRef<T[]> // reads as [] while the parent's collection is unset — never undefined
    newItem: Ref<T | undefined>
    resetNewItem: () => Promise<void>
    handleSort: (e: any) => void
    handleSave: ({ saved, isNew }: SaveResult<T>) => void
}
export function useOwnedModal<T extends IEntity & { id: number }>(
    Entity: { new (): T },
    { props, emit }: Input<T>
): {
    item: Ref<T>
    isOpen: Ref<boolean>
    handleOpen: () => void
    handleCancel: () => void
    handleSubmit: () => void
}
export function useListInput<T extends IEntity & { id: number }>({
    props,
    emit,
}: ListInputIn<T>): {
    items: WritableComputedRef<T[]>
    newItem: Ref<T>
    handleSort: (e: any) => void
    handleSave: ({ saved, isNew }: SaveResult<T>) => void
}
export function useListItemInput<T extends IEntity & { id: number; _deleted: boolean }>({
    props,
    emit,
}: {
    props: Readonly<Record<string, unknown>>
    emit: any
}): {
    item: WritableComputedRef<T>
    handleSave: () => void
    handleRemove: (item: T) => void
}
```

`InputSelectorInline` is the default chip editor for an owned/join (m2m) collection — the marked-delete
UX the `useOwned*` composables and the multi-`Selector` can't deliver (recipe:
[entities.patterns.md → owned-m2m](entities.patterns.md#the-owned-m2m-recipe--inputselectorinline)):

```ts
import { InputSelectorInline } from "@regira/modules/vue/entities"

// InputSelectorInline — inline chip editor for an owned/join collection edited inside the parent form.
//   Generic over the row type: <T extends { _deleted?: boolean; id?: number | string | null }>.
//   Removing a PERSISTED row MARKS it (`_deleted`, tinted, undoable until save); the service leaves a
//   marked row out of the save, so `Related()` deletes it by omission. A row ADDED THIS
//   SESSION (via the #selector slot's `add` — tracked by raw identity through toRaw, so reactive
//   re-wrapping doesn't break it and the row shape needs no `id` field) is removed outright — nothing to
//   undo. A positive numeric id overrides the session tracking (the row got persisted); string ids don't
//   (they may be client-minted GUIDs). Pass `isNew` when rows are created elsewhere.
//   props: { modelValue?: Array<T> (v-model);
//            rowKey?: (row: T) => string | number | undefined;      // stable :key per row; falls back to an internal per-row identity (never the index)
//            excludeKey?: (row: T) => number | undefined;           // related id per row → feeds the #selector `exclude`
//            isNew?: (row: T) => boolean;                           // override the unsaved-row detection
//            labels?: { remove?: string; restore?: string };       // the delete button's title per state; English by default — pass translated ones
//            readonly?: boolean }                                   // a read-only form: no remove/restore toggle, no #selector slot
//   slots: chip({ row, readonly }), selector({ add, exclude })      // add: (row: T) => void; exclude: number[] (every current row, marked ones included)
//   emits: "add" (row: T) | "remove" (row: T) | "update:modelValue" (value: T[] | undefined)
//   "remove" fires for hard-removal, mark AND restore — discriminate AFTER the event: hard-removed row is
//   no longer in modelValue; marked row has `_deleted === true`; restored row has `_deleted === false`.
//   contract types (for a replacement skin): InputSelectorInlineProps<T> / InputSelectorInlineEmits<T> / InputSelectorInlineSlots<T>
//   — modelValue / update:modelValue are not in them: the collection binds via defineModel<Array<T>>()
```

`InputSelector` (scaffolded per-slice into `selecting/`, re-exported from the slice barrel) is the
relation picker — Autocomplete + inline create/edit + selector-modal in one `input-group`. It picks one row, or
several with `multiple`:

```ts
import { InputSelector } from "../../<slice>"

// InputSelector — relation picker.
//   props: { modelValue?: Entity | Array<Entity> (v-model — the displayed entity; an array with `multiple`);
//            idValue?: number | string | null (v-model:idValue — the FK actually saved, null for a nullable FK the API
//              sends empty; bind BOTH, idValue alone renders blank);
//            multiple?: boolean (chips for the selected rows, the control beside them picks the next one);
//            idsValue?: Array<number | string> | number | string (v-model:idsValue — the ids with `multiple`, in place
//              of idValue; bind BOTH; a scalar counts as a list of one, as a query string carries a single id);
//            readonly?: boolean (no picking, no "new"; a selected row or chip still opens, read-only);
//            canEdit?: boolean (default true; false: the picking stays, but no "new" button — on the control or in
//              its browse modal — and a selected row or chip opens read-only);
//            itemDefaults?: Ref<Record<string, any>> | Record<string, any>; filterDefaults?: Record<string, any>;
//            closeOnSave?: boolean; placeholder?: string;
//            confirmSelection?: boolean (the arrow keys only highlight a result, and Enter or a click selects it;
//              once the results are in, a result's exact text, typed, is selected by Enter or by a click outside
//              the control, not by Tab; Enter with nothing to select leaves the panel open;
//              always on for the picker of `multiple`) }
//   slots: default (the Autocomplete) | prepend (the FormModalButton: the selected row, or "new" while empty)
//          | append (clear + selector-modal button);
//          with `multiple` they go to the picker
//   emits: "update:modelValue" (args?: any — an Entity, an array with `multiple`) | "update:idValue" (args?: number | string)
//        | "update:idsValue" (args: Array<number | string>) | "select" (args?: Entity)
//   NOTE: the "select" payload is NULLABLE (Entity | undefined) — the clear button emits undefined — so a
//         @select handler must accept undefined: @select="(e?: Entity) => …", not (e: Entity).
//         With `multiple` it fires on every change: with the added row, or undefined when a chip is removed.
```

### A save whose answer leaves relations out

When the API narrows a save's answer (`SetReadBehavior`), the form takes that answer as its whole item, so the relations
it leaves out are gone from the form, and from the pool, until the next load. Keep them in the slice's `EntityService`,
so that after a save the item, the copy Cancel goes back to and the pool all have them:

```ts
// data/EntityService.ts
override async insert(item: Entity): Promise<Entity | undefined> {
    return this.keepRelations(await super.insert(item), item)
}
override async update(item: Entity): Promise<Entity | undefined> {
    return this.keepRelations(await super.update(item), item)
}
private keepRelations(saved: Entity | undefined, item: Entity): Entity | undefined {
    // only while the saved foreign key still names the customer the item holds: a changed or cleared key drops it
    if (saved && item.customer?.id === saved.customerId) saved.customer ??= item.customer
    return saved
}
```

A collection the form only shows is kept the same way (`saved.events ??= item.events`), if the model gives it no `[]`
default, which would hide that it is missing. One the form edits belongs in the includes the API names. When a save's
answer has to leave it out all the same, read the row again in both overrides, with `ArchivedFilter` from
`@regira/modules/vue/entities`:

```ts
// a failed read keeps the save's answer: the row is stored, so the save must not look refused
return saved && ((await this.details(saved.$id, { archived: ArchivedFilter.included }).catch(() => undefined)) ?? saved)
```

After such a failed read the form lacks the collection: reload the item before editing it. The model gives the
collection no `[]` default here either, since the next `PUT` would send it and delete every row, where a collection left
out is left alone. Never copy the sent rows back (`saved.lines ??= item.lines`): a new row among them has no stored id
yet, so the next save inserts it a second time.

A value that only a `DetailsQuery` handler of the API adds (a stock, a count) is missing from every save's answer, with
or without `SetReadBehavior`: absent, or `0` for a number the DTO always sends. An update copies it whatever the answer
holds; an insert has nothing to copy yet, so it reads the row again, as does an update that can change the value:

```ts
override async insert(item: Entity): Promise<Entity | undefined> {
    const saved = await super.insert(item)
    // a failed read keeps the save's answer: the row is stored, so the save must not look refused
    return saved && ((await this.details(saved.$id).catch(() => undefined)) ?? saved)
}
override async update(item: Entity): Promise<Entity | undefined> {
    const saved = await super.update(item)
    if (saved) saved.stock = item.stock
    return saved
}
```

Do it here, not with `load()` of `useDetails` in `@save`: after an insert the route is still `new` there, so `load()`
starts an empty item under the saved row's URL.

A `patch` is answered the same way and has no sent item to copy from, so a pooled `patch` leaves the row in the pool
without those relations and values. Where they are on screen, call the store's `details(id)` after it: the API's
Details answers with every registered include and what its handler adds, and that row replaces the one in the pool.

---

## 7. Pooling (entity cache)

```ts
import { createStore, usePooling, defaultPoolCache, PoolCache, PoolService } from "@regira/modules/vue/entities"
export function createStore<T extends IEntity>(service: IEntityService<T>, type: string): IPoolHandler<T>
export function usePooling<T extends IEntity>(service: IEntityService<T>, type: string, cache?: IPoolCache, persistent?: boolean): IPoolHandler<T>
export const defaultPoolCache: PoolCache

export interface IPoolService<T extends IEntity> extends IEntityService<T> {
    patch(id: number | string, changes: Record<string, unknown>): Promise<T | undefined> // the service's patch, saved row written into the pool
    get(input: T): Ref<T> | undefined
    getMany(input: Array<T>): Array<Ref<T>>
}
export interface IPoolHandler<T extends IEntity> extends IPoolService<T> {
    service: IPoolService<T>
    cache: IPoolCache
    set(item: T): Ref<T>
    setMany(items: Array<T>): Array<Ref<T>>
    // entity/relation (or array) → its shared pooled instance; runs toEntity, dedups by $id, caches on first
    // sight (unsaved inputs pass through). ⚠️ READ-through, not write-through: for an id already cached it
    // returns the cached ref and DISCARDS `input`. So Object.assign(item, fromPool(updated)) on a form bound
    // to that row is a no-op (item already is that instance), and it does not refresh the pool either.
    // set(item) / setMany(items) are the writes — use those after a custom endpoint returns an entity.
    fromPool<P = Array<T> | T>(input: P): P
    fromCache(id?: string | number): Ref<T> | undefined | Array<Ref<T>> // read-only: id → that cached Ref (or undefined); no arg → all cached refs of the type; never fetches
}
export interface IPoolCache {
    persistentTypes: Array<string>
    set<T extends IEntity>(item: T): Ref<T>
    get<T extends IEntity>(type: string, key: number | string): Ref<T> | undefined
    remove<T extends IEntity>(item: T): boolean
    clear?(): void // drops every cached row, persistent types included (PoolCache implements it)
    hasType(type: string): boolean
    getAll<T extends IEntity>(type: string): Array<Ref<T>>
    getEntityMap(type: string): Map<number | string, any>
}
type ICacheOptions = { interval?: number; expires?: number; maxItems?: number }
// CorePoolCache and CorePoolService are the framework-free classes these extend; no entry exports them
export class PoolCache extends CorePoolCache implements IPoolCache {
    constructor(options?: ICacheOptions) /* + IPoolCache members */
}
export class PoolService<T extends IEntity> extends CorePoolService<T> implements IPoolService<T> {
    constructor(service: IEntityService<T>, cache: IPoolCache, type: string) /* + IEntityService + get/getMany/set/setMany */
}
```

The pooled `details` / `list` / `search` write every row they receive into the cache (the cached `Ref` stays and
gets the new object: `set` replaces `ref.value`, so never `set` a partial row) but **return hydrated instances** — through `toEntity` (`$id`, `$title` work; `details` hands a fresh copy), yet not
the cached ones, so an edit elsewhere does not reach them. Run them through `fromPool` to get the shared instances. The cache is a
plain `Map`, so `fromCache()` read inside a `computed` does not see ids added after it first ran: a component
that lists a type loads the rows itself rather than reading the cache.

---

## 8. Navigation

```ts
import {
    NavItem,
    NavGroup,
    buildNavigationTree,
    createNavItem,
    createNavGroup,
    importDashboard,
    importNavbar,
    isNavItem,
} from "@regira/modules/vue/entities"
export interface INavCore {
    id: string
    parentId?: string
    title: string
    description?: string
    icon?: string
}
export interface IRoutingNavItem {
    routeName: string
    initialQuery?: Record<string, unknown>
}
export interface INavItem extends INavCore, IRoutingNavItem {}
export class NavGroup implements INavCore {
    id: string
    title: string
    parentId?: string
    icon?: string
}
export class NavItem implements INavItem {
    id: string
    name: string
    icon: string
    routeName: string
    title: string
    description?: string
    initialQuery?: Record<string, unknown>
    parentId?: string
}
export function createNavItem(input: IConfig, parentId?: string): INavItem
export function createNavGroup(input: { id: string; title: string; icon: string }): INavCore
export function buildNavigationTree(items: Array<INavCore>): TreeList<INavCore>
export function importDashboard(input: IImportDashboardInput): Array<INavCore>
export function importNavbar(input: IImportNavbarInput): Array<INavCore>
export function isNavItem(item: INavCore): item is NavItem
```

---

## 9. Tree, preloading, utilities

```ts
import { useTree, useDragDrop } from "@regira/modules/vue/entities"
export function useTree<T extends { $id: number | string }>(
    options?: TreeIn<T>
): {
    tree: Ref<TreeList<T> | undefined>
    nodes: ComputedRef<TreeNode<T>[]>
    ancestors: ComputedRef<TreeNode<T>[]>
    offspring: ComputedRef<TreeNode<T>[]>
    family: ComputedRef<TreeNode<T>[]>
    init: (values: Array<T>, data: Array<T>, findParents: IFindParents<T>) => void
}
export function useDragDrop<T = any>({ emit }: { emit: any }): DragDropEngine
```

```ts
import { usePreloader, preloaderPlugin } from "@regira/modules/vue/entities"
export function usePreloader(): { preload: typeof preload; ready: typeof ready }
export const plugin: { install(_: App): void; preload: typeof preload; ready: typeof ready } // exported as preloaderPlugin
// preload(types: Array<EntityBase & { name: string }>): Promise<unknown> — lists every row of each type into the pool;
// ready(): Promise<unknown>. Both settle with one PromiseSettledResult per type of the latest batch, a failed list
// included. A type with no service registered under its name fails its own entry, with a message that names it.
```

```ts
import { cleanQueryParams, parseQueryParams } from "@regira/modules/vue/entities"
export function cleanQueryParams(queryParams: Record<string, unknown>, _defaultPageSize?: number): Record<string, unknown>
export function parseQueryParams(queryParams: Record<string, unknown>): { searchObject: Record<string, unknown>; pagingInfo: IPagingInfo } // → { searchObject, pagingInfo }
```

```ts
import { liftDates, type DateKeys } from "@regira/modules/vue/entities"
export type DateKeys<T> = { [K in keyof T]-?: Date extends T[K] ? K : never }[keyof T] // the keys of T whose type admits a Date
// For toEntity: converts the named ISO-string fields of `item` to Date, in place, and returns `item`. Only a string is
// converted (an empty or unparseable one becomes undefined); a Date, null or undefined is left as it is, so a second
// call changes nothing — the idempotency toEntity needs. Never name a DateOnly/TimeOnly field: it stays a string.
export function liftDates<T extends object>(item: T, ...fields: Array<DateKeys<T>>): T
// override toEntity(item: object): Entity {
//     return item instanceof Entity ? item : liftDates(Object.assign(this.createInstance(Entity as new () => Entity), item || {}), "publishedOn")
// }
```

---

## 10. Wiring (IoC + HTTP)

The entities layer never creates its own HTTP client; it is injected. These are the registration/resolution
and HTTP entry points used at app startup (live in sibling modules).

```ts
import { ServiceProvider, get, type IServiceProvider } from "@regira/modules/vue/ioc"
export interface IServiceProvider {
    get<T = any>(key: any): T | undefined
    add<T = any>(key: any, factory: (sp: IServiceProvider) => T): IServiceProvider
}
export class ServiceProvider implements IServiceProvider {
    /* members above; factory re-runs on every get */
}
export function get<T>(key: any): T | undefined // resolves from the default ServiceProvider singleton
```

```ts
import { initAxios, useAxios, type AxiosWithFilesInstance } from "@regira/modules/vue/http"
import { createQueryString } from "@regira/modules/vue/http"
export interface AxiosWithFilesInstance extends AxiosInstance {
    getFile(url: string, method?: string, filename?: string, type?: string): Promise<Blob>
    upload(url: string, files: Array<Blob>, options?: UploadOptions): Promise<AxiosResponse>
}
export function initAxios(config: { api: string; includeCredentials?: boolean }): AxiosWithFilesInstance
export function useAxios(): AxiosWithFilesInstance
export function createQueryString(o: object): URLSearchParams
```

---

## 11. Lean views (`EntityOverview` / `EntityForm`)

Generic, service-driven components for the lean tier (see
[entities.setup.md → Lean tier](entities.setup.md#lean-tier-generic-views)). Both are generic over
`T extends IEntity` and take a constructed `IEntityService<T>`; they rely only on the service contract, so
they run without plugins, stores, or routes.

```ts
import { EntityOverview, EntityForm, useLeanOverview, useLeanForm, leanOverviewDefaults } from "@regira/modules/vue/entities"

// EntityOverview — list + built-in server paging + delete
//   props:   LeanOverviewProps<T> = { service: IEntityService<T>; query?: Record<string, unknown>; pageSize?: number }   // pageSize default 10
//   slots:   LeanOverviewSlots<T> = toolbar({ reload, setPage }), head(), row({ item, remove, reload }), paging({ page, pageCount, count, setPage })
//   exposes: { reload(): Promise<void>; setPage(p): Promise<void> }       // search({ ...query, page, pageSize })

// EntityForm — create ("new") / edit one item
//   props: LeanFormProps<T> = { service: IEntityService<T>; id: string | number }
//   slots: LeanFormSlots<T> = default({ item })                           // item from newEntity() or details(id)
//   emits: LeanFormEmits<T> = "saved" (item: T) | "cancel"                // save() result is the `saved` field

// behavior for replacement skins (reload-on-mount, page clamping, remove; load/save + double-submit guard):
export function useLeanOverview<T extends IEntity>(props: LeanOverviewProps<T>): LeanOverviewOut<T> // { items, count, page, pageCount, reload, setPage, remove }
export function useLeanForm<T extends IEntity>(props: LeanFormProps<T>, { emit }): LeanFormOut<T> // { item, saving, submit }
```

---

## See also

- [entities.namespaces.md](entities.namespaces.md) — which import specifier each type comes from
- [entities.instructions.md](entities.instructions.md) — the workflow that uses these signatures
- [entities.examples.md](entities.examples.md) — a full worked entity slice
