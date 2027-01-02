# Regira Entities — Feature Patterns

Recipes for individual features. Each is one focused snippet + notes. Verify signatures in
[entities.signatures.md](entities.signatures.md); see a full slice in [entities.examples.md](entities.examples.md).

## Soft delete / archived rows

`DELETE /{id}` on an archivable entity flags the row instead of erasing it — same 200, real affected
count, idempotent. Visibility afterwards is driven by one search-object field, `archived`:

| `searchObject.archived`   | Sent as              | Result                                                                                        |
| ------------------------- | -------------------- | --------------------------------------------------------------------------------------------- |
| unset                     | _omitted_            | the server's default — archived rows invisible, in lists, counts **and included collections** |
| `ArchivedFilter.excluded` | `?archived=excluded` | same, forced per request                                                                      |
| `ArchivedFilter.only`     | `?archived=only`     | archived rows only — the recycle-bin view                                                     |
| `ArchivedFilter.included` | `?archived=included` | live and archived rows together                                                               |

```ts
import { SearchObjectBase, ArchivedFilter } from "@regira/modules/vue/entities"

class EntitySearchObject extends SearchObjectBase {
    archived?: ArchivedFilter
}
// ... searchObject.archived = ArchivedFilter.only   // recycle bin
```

`GET /{id}` **404s on an archived row**, so `useDetails` and `useModal` load archived-inclusive — that is
what puts an archived row in front of `FormButtonsRow`'s Restore button. A hand-rolled loader needs the
same second argument: `service.details(id, { archived: ArchivedFilter.included })`.

`useForm.handleRestore` then clears the entity's own `isArchived` and saves; the write path resolves
archived rows server-side, so the save needs no query parameter.

> ⚠️ **`isArchived` stays on the entity and the input DTO.** It reads like a server-owned flag, but
> dropping it strands the row: lists hide it, `GET /{id}` 404s, and no payload can clear it. A form
> **hides** the field, it never removes it. The entity property `isArchived` and the search-object field
> `archived` are different things — `handleRestore` writes the former, filters set the latter.

## State toggle (activate / deactivate)

A visible status flag like `isActive` differs from archiving: the row stays in lists, just marked. Give it
its own search-object field for filtering, and change it with **`patch`**: a JSON merge patch of that one field,
which the API merges onto the stored row, validates as it validates a save, and answers with the saved row. The
other fields, owned collections included, stay as they are. Nothing on the service needs writing — the field only
has to be on the API's input DTO:

```ts
const { service } = useEntityStore() // the pooled service: the saved row is written into the pool, so every row rendered through `fromPool` updates; a bare `useSearchView` row is a copy
await service.patch(item.id, { isActive: !item.isActive })
```

An API that narrows a save's answer (`SetReadBehavior`) narrows this one too, and the pooled row loses what it leaves
out: see [signatures](entities.signatures.md#a-save-whose-answer-leaves-relations-out).

The keys are the input DTO's JSON names, and `null` clears a field. A value the DTO cannot hold — a string for a
number, an enum name the API does not know — answers the same 400 as a save, so `toFeedbackError` maps it onto the
field. Wrap the call in feedback (`pending` → `success`/`fail`) like any call outside `useForm` — see
[Feedback for custom saves](#feedback-for-custom-saves-outside-useform).

A **dedicated endpoint** is for a change the server decides — a state transition with rules of its own, such as an
approval only some roles may make (`Regira.Entities` → `entities.patterns` → _Domain actions on an entity resource_).
Reach it through a method on the service, with the injected `axios` + `config.api`, like any
[custom endpoint](#custom-endpoints-on-a-service), and call it through the **raw** IoC service, then reload the row:

```ts
export class EntityService extends EntityServiceBase<Entity> {
    override toEntity(item: object): Entity {
        /* … */
    }

    async approve(id: number): Promise<void> {
        await this.axios.post(`${this.config.api}/${id}/approve`)
    }
}

const svc = get<EntityService>(Entity.name)!
await svc.approve(item.id)
```

`isArchived` / `handleRestore` ([Soft delete](#soft-delete--archived-rows)) stay reserved for true removal.

### Refresh the form after a custom endpoint

<!-- how_to: key=refresh-form-after-custom-endpoint aliases=refresh,reload,stale,re-read -->

A custom endpoint changes the row behind the form's back, so the form goes on showing it as it was. Re-read it
through the **pooled** service, which also writes the fresh row into the pool, and pass it up with
`update:modelValue`: the details page and `useForm` both take it, as in the Reload recipe of
_Form validation & error handling_ in this guide.

```ts
// details/Form.vue — it already has entityService (useEntityStore()'s pooled service), item, feedback and emit
import { get } from "@regira/modules/vue/ioc"
import { toFeedbackError } from "@regira/modules/vue/ui"
import EntityService from "../data/EntityService"

const svc = get<EntityService>(Entity.name)! // raw: the custom endpoint

async function approve() {
    feedback.pending("Approving…")
    try {
        await svc.approve(item.value.id)
        emit("update:modelValue", await entityService.details(item.value.id))
        feedback.success("Approved")
    } catch (ex) {
        feedback.fail("Approving failed", toFeedbackError(ex))
    }
}
```

## Date hydration

`EntityServiceBase.processItem` converts the server strings **`created`** and **`lastModified`** to
`Date` automatically. Type them as `Date` on the model; do not parse them yourself. Any other date
field arrives as a string — type it as `Date` on the model too, and convert it in `toEntity` with `liftDates`.
Edit the `toEntity` override the scaffolded `data/EntityService.ts` already has: a second member of the same name
is TS2393 (_Duplicate function implementation_). The same goes for every `toEntity` snippet below, and for every
`prepareItem` snippet once the service overrides `prepareItem`: merge them into one override.

```ts
// data/EntityService.ts — the scaffolded toEntity
// import { EntityServiceBase, liftDates, type IConfig } from "@regira/modules/vue/entities"
override toEntity(item: object): Entity {
    if (item instanceof Entity) return item
    return liftDates(Object.assign(this.createInstance(Entity as new () => Entity), item || {}), "publishedOn", "dueOn")
}
```

`liftDates(item, ...fields)` converts the named fields in place and returns the item. It takes only fields the model
types as `Date` (another name is a type error), converts only a string — an empty or unparseable one becomes
`undefined` — and leaves a `Date`, `null` or `undefined` as it is. An owned row's `static create` lifts its own
dates the same way: `return liftDates(Object.assign(new OrderLine(), values || {}), "deliveredOn")`.

**A `DateOnly`/`TimeOnly` field stays a string** (`"2026-09-21"`, `"09:30:00"`) — never hydrate it:
`new Date("2026-09-21")` is UTC midnight, which renders as the previous day west of UTC, and the API reads a
`DateOnly` only as `yyyy-MM-dd`, so a `Date` sent back answers 400. Bind a native
`<input type="date" v-model="item.day" class="form-control">` (`type="time"` emits `"09:30"`, which the API also
reads) — `DateInput` emits a `Date`, so it is for `DateTime` fields.

To **show** one, build a local date from its parts: `formatDate("2026-09-21")` parses the string as UTC midnight
too, a day early west of UTC.

```ts
import { formatDate } from "@regira/modules/vue/formatters"

// "2026-09-21" → that day at local midnight, so it formats as that day everywhere
function fromDateOnly(value?: string): Date | undefined {
    if (!value) return undefined
    const [year, month, day] = value.split("-").map(Number)
    return new Date(year, month - 1, day)
}
const shown = formatDate(fromDateOnly(item.value.day))
```

**A cleared input binds `""`.** Emptying an `<input type="date">`, or an `<input type="number" v-model.number>`, sets
the field to `""`, which the API cannot read as a `DateOnly?` or a `decimal?`: the save answers 400. Send those fields
as absent from the service's `prepareItem` (it works on a copy, so the form keeps what the user typed):

```ts
// data/EntityService.ts — a prepareItem override, for the model's optional date and number fields
protected override prepareItem(item: Entity): Entity {
    for (const key of ["day", "budget"] as const) {
        if ((item[key] as unknown) === "") item[key] = undefined
    }
    return super.prepareItem(item)
}
```

⚠️ Converting only a string is mandatory, not style — `liftDates` does it, and a conversion written by hand needs
the same `typeof … === "string"` guard. `toEntity` runs inside computeds (`fromPool`, the library
`FormModalButton.modalTitle`), so an unconditional `new Date(x)` mutates the computed's own dependency and throws
`Maximum recursive updates exceeded` **against the library component** — the error names the wrong code. Keep
`toEntity` idempotent.

The same rule governs **every** conversion in the override, including the owned-collection lift
([Owned rows with scalar fields](#owned-rows-with-scalar-fields--the-inline-table)) — a fresh array counts
as a mutation just as a fresh `Date` does, so guard the reassignment rather than mapping unconditionally:

```ts
if (e.orderLines?.some((row) => !(row instanceof OrderLine))) e.orderLines = e.orderLines.map((row) => OrderLine.create(row))
```

## Transient client-only fields

`prepareItem` strips **top-level** properties whose key starts with **`_`** before sending — use them for
UI-only state, most importantly **`_deleted`** to flag a child row for removal:

```ts
class OrderLine extends EntityBase {
    id = 0
    _deleted = false /* … */
}
```

**The service leaves marked rows out.** Before `prepareItem` runs, `insert` / `update` drop every row whose
`_deleted` is `true` from each array property of the item, at every depth reached through arrays (a kept row's own
arrays too, such as `relations[].contactData[]`). A marked row is therefore **absent** from the payload, and
`e.Related(...)` deletes it on save by **omission**. No `prepareItem` override is needed for it, and an override
sees only the rows that stay. What loses a row is copied, so a refused save leaves the form with its marks; a
collection that is `undefined` (never loaded) stays `undefined`.

The root-only strip still applies to every other `_` field: a nested one that is not a `_deleted` mark (such as
`row.attachment._file`) reaches the payload. Code that assigns a collection itself still decides what the API
does with it: `[]` deletes every row, and an unset collection leaves the rows alone.

For an owned/join collection like this, removal is a **mark**, not a splice — but only `useListItemInput` toggles `_deleted` for you (on a
per-row `handleRemove`). `useOwnedCollection` / `useListInput` just expose the writable collection, so you set
`row._deleted = true` yourself in the template. The service turns that mark into a delete.

**Show the pending state.** A `_deleted` row stays in the list until save, so render it visibly tinted /
struck-through — otherwise the delete looks like a no-op and invites splicing the row out (which skips the
server-side delete). Toggle the flag so it doubles as undo:

```vue
<tr :class="{ 'table-danger text-decoration-line-through': row._deleted }">
    <!-- … --><IconButton icon="delete" @click="row._deleted = !row._deleted" />
</tr>
```

## Paging

Paging is automatic: `pageSize` defaults to `config.defaultPageSize` (`DEFAULT_PAGESIZE` = 10) and
`page` is omitted from the URL when ≤ 1. `pageSize: 0` returns **all rows, capped by the server's
`MaxPageSize`** (100 under `UseDefaults()`); for a pager-less "show all" set `defaultPageSize` to a large
number up to that cap, and for datasets larger than `MaxPageSize` use the `Autocomplete` selector
(server-side search) instead of a truncated page. The overview composables expose `pagingInfo` (a
`Ref<IPagingInfo>`) and `itemsCount`; bind a `Paging` control to them and call the route handler on change:

```ts
const { pagingInfo, itemsCount, searchHandler } = useSearchView({ service, searchObject, defaultPageSize: config.defaultPageSize })
const { updateOverviewRoute } = useRouteOverview({ searchObject, pagingInfo, handler: searchHandler, defaultPageSize: config.defaultPageSize })
// Paging @change → updateOverviewRoute()
```

A list that grows as the reader scrolls instead of turning pages ("Show more", infinite scroll) is
`useSearchView({ …, append: true })` with `loadMore()` and `hasMore`, and `LoadMore` from `@regira/modules/vue/ui` under
the rows in place of `Paging`: `<LoadMore :has-more="hasMore" :load="loadMore" />` loads the next page as the reader
scrolls near it and is a "Show more" button too. With `useRouteOverview`, pass `handler: () => searchHandler(true)`
(`entities.instructions` → _Overview: `useListView` vs `useSearchView`_).

## Overview list layout (avoiding horizontal scroll)

`overview/List.vue` (headers) and `overview/ListItem.vue` (rows) render one Bootstrap `.row` per line. A
fixed-width `col-auto` column does **not** shrink, so stacking several of them (plus a few flexible `col`s)
pushes the row past narrow viewports. Design the row to fit:

- **Flex + clip text columns** — `class="col text-truncate"`, not a fixed width.
- **Reveal secondary columns progressively** — the 2nd field at `d-none d-md-block`, the 3rd at
  `d-none d-lg-block`, the 4th at `d-none d-xl-block`. Stacking them all at `d-md-block` reproduces the
  overflow at every size above `md`.
- **Action cells are bare `col-auto`** — an icon/edit button, a `ConfirmButton`. Let them size to content.
- **Headers and cells must use the same breakpoint classes**, or columns stop lining up.

⚠️ **A fixed `width` on a `.row` child is the classic overflow bug.** Bootstrap sets `.row > *` to
`flex-shrink: 0` with `.75rem` horizontal padding under `box-sizing: border-box`, so the declared width is
the **border** box: `<div class="col-auto" style="width: 3rem">` offers a 24px content box, while the
library's `ConfirmButton` / `IconButton` renders a 42px `.btn`. Neither shrinks, so the row overflows the
page. Budget **≥ 4.5rem** for any cell holding one `.btn` — or drop the `width` and let `col-auto` do it.

The library's own `.entity-list` rule (in `@regira/modules/style.css`) backs this up — it zeroes the `.row`
gutter margins and sets `min-width: 0` on the cells so `text-truncate` can actually clip. Do not redeclare
it in `theme.scss`. It deliberately sets **no** `overflow-x`: with `overflow-y` left at `visible` an
`overflow-x: auto` computes to `auto` on both axes, turning the list into a scroll container that clips
absolutely-positioned descendants (a dropdown menu in a row) and disables
`position: sticky` inside it. A row that still doesn't fit has too many columns — cut one, or opt that one
list in with the shipped `.entity-list--scroll-x` class.

```vue
<!-- List.vue header cell + ListItem.vue body cell — identical column classes, mirrored 1:1. A foreign
     relation's label goes through the sibling store's fromPool (const { fromPool: getBrand } =
     useBrandStore()) so it stays reactive to edits — see "Resolving relations with fromPool" below. -->
<div class="col text-truncate">{{ item.$title }}</div>
<div class="col d-none d-md-block text-truncate">{{ getBrand(item.brand)?.$title }}</div>
<div class="col d-none d-lg-block text-truncate">{{ item.model }}</div>
<div class="col d-none d-xl-block text-truncate">{{ item.status }}</div>
<div class="col-auto">
    <ConfirmButton icon="delete" :modal-type="ModalType.danger" @confirm="$emit('request-remove', item)" />
</div>
```

The `Vehicle` slice in [entities.advanced.example.md](entities.advanced.example.md) §9–10 is the worked
example (a multi-column list that stays inside the viewport).

## Two presentations of one entity (public face + back office)

A slice has exactly one `Overview`, so a storefront card grid and an admin table over the same `Product`
cannot both be `List.vue`. Customising the slice into the public face costs the back office its list, which
the functionality contract still requires — every entity stays manageable.

**Keep the slice as the back office and add app-owned views for the public face.** The public view is a
plain view under your own folder (`src/shop/views/CatalogView.vue`), routed by your own routes, and it
reuses the slice's machinery rather than re-implementing it:

```ts
import { useEntityStore as useProductStore } from "@/entities/products"

const { service } = useProductStore() // the slice's pooled service
const { items, pagingInfo, itemsCount, isLoading, searchHandler } = useSearchView<Product, SearchObject>({
    service,
    searchObject, // your own shape — facets, a slug from the path, whatever the page needs
    defaultPageSize: 24,
})
```

- **Share the store's pooled service, not the components.** `useProductStore().service` reads through the slice's
  pooled cache, so a save in the back office is visible to the storefront without a refetch. The raw
  `get<EntityService>(Product.name)` bypasses the pool; keep it for bespoke endpoints (_Custom endpoints on a
  service_).
- **`useSearchView` carries over; `useRouteOverview` does not** (it assumes the slice's route names). Sync
  your own URL and keep the fetch/paging/loading/feedback plumbing — see §Overview: `useListView` vs
  `useSearchView` in the instructions.
- **Reuse the kit directly** — `Paging`, `ResultSummary`, `LoadingContainer`, `Feedback` and `ConfirmButton`
  are `@regira/modules/vue/ui` exports and work anywhere; only `#modals` has to exist in `index.html`. The
  slice's own generated components (`selecting/InputSelector.vue`, `details/FormModalButton.vue`) are app
  source and carry no slice assumptions either — import them from their folder and they work in your view.
- Leave the slice registered in `src/entities/index.ts` either way: that is what keeps the entity in the
  config-driven navigation and gives the admin face its forms for free.

## Union search (OR across filters)

`searchUnion` POSTs an **array** of search objects and returns the union as one `{ items, count }`:

```ts
const { items, count } = await service.searchUnion(
    [{ q: "blue" }, { q: "red" }],
    { sortBy: "title" } // optional IPagingInfo | ISortByInfo
)
```

## Custom endpoints on a service

Add methods that reuse the injected axios and `config.api`. `this.axios` is the IoC `"axios"` instance — the one
`initAxios` built, with the app's `baseURL` and auth header — so a relative URL and a `FormData` body work as they do
through `useAxios()`. It is typed as a plain `AxiosInstance`, though: for a download or an upload, import `getFile` /
`upload` from `@regira/modules/core`; they use the same shared instance. `getFile` returns the Blob and saves nothing:
`saveAs(blob)` from `@regira/modules/utilities/file-utility` downloads it under its server-given name. A custom JSON
endpoint reuses `this.axios`:

```ts
export class EntityService extends EntityServiceBase<Entity> {
    override toEntity(item: object): Entity {
        /* … */
    }

    async getFamily(ids: Array<number>): Promise<Array<Entity>> {
        const { data } = await this.axios.get(`${this.config.api}/family`, { params: { ids } })
        return data.items.map((x: Entity) => this.processItem(x)!) // toEntity + created/lastModified → Date
    }
}
```

**Calling a custom method from a view.** The store's `service` is a **pooled** `PoolService` exposing
only the `IEntityService` surface — your custom method is _not_ on it. Resolve the raw service from IoC
(it is registered under `Entity.name`):

```ts
import { get } from "@regira/modules/vue/ioc"

const svc = get<EntityService>(Entity.name)!
const family = await svc.getFamily([1, 2, 3])
```

Use the pooled store `service` for ordinary CRUD (so views share the reactive cache); reach for the raw
`get<EntityService>(Entity.name)` only to call bespoke endpoints like this.

## Feedback for custom saves (outside useForm)

`useForm` / `useSearchView` / `useDetails` each drive a `FeedbackOut` (pending → success/fail), but a view
shows it only where it **renders** `<Feedback :feedback="feedback" />` — the scaffolded `Form.vue` / `Details.vue`
do (a form that renders none saves silently). `FormButtonsRow` takes the same `feedback` only to disable its
Save/Delete/Restore buttons while an operation is in flight. The global `$feedback` (`feedbackPlugin`, shown once in `App.vue`) is a **separate**
instance for app-level notices — route cross-cutting messages there via `useAppFeedback()` (`@regira/modules/vue/ui`, called during setup), not the form's.

Anything you save **yourself** — an inline row toggle, a quantity edit, a custom action button, a storefront
checkout that calls `service.save()` / `remove()` directly — gets none of the composable's feedback. Give it its
own so the user sees the result; a bare `await service.save()` reads as a no-op (and swallows the error path):

```ts
import { useFeedback, toFeedbackError } from "@regira/modules/vue/ui" // Feedback, FeedbackStatus live here too
const feedback = useFeedback()

async function toggleActive(row: Row) {
    feedback.pending("Saving…")
    try {
        row.isActive = !row.isActive
        await service.save(row)
        feedback.success("Saved")
    } catch (ex: any) {
        feedback.fail("Save failed", toFeedbackError(ex) ?? ex.message)
    }
}
```

Render it with `<Feedback :feedback="feedback" />` (styling + the 400 field-map in
[Form validation & error handling](#form-validation--error-handling)), or reuse the surrounding form's
`feedback` (`useForm` returns it) instead of minting a second one.

> **`fail()` does not auto-hide — only `success()` does.** A failure banner stays up until something calls
> `reset()` (or the next `pending()`/`success()`), so drive the whole lifecycle rather than just the
> `catch`: a first attempt that failed otherwise leaves its banner sitting over the data a later attempt
> loaded. The composables do this for you — `useSearchView` resets on every search and discards the
> feedback of any call a newer one superseded, which is what keeps an overlapping fetch's 401 from
> banner-ing over the rows a later search brought back (see
> [Auth reload hooks](#auth-reload-hooks-onauthenticated)). `searchHandler`, `listHandler`, `applySave`
> and `applyRemove` share that one gate, so a save or a refused delete settling mid-fetch cannot paint over
> a newer result either.

> **A custom insert on a `/new` route** gets none of `useForm`'s hand-over either. Emit the saved row,
> `emit("update:modelValue", saved)` (through `service.toEntity(…)` when a custom endpoint answered it), then
> `router.replace` the route with its id, as `useForm` does (entities.signatures → §6, _What `handleSubmit` does
> besides saving_). `useDetails` re-loads when `:id` changes on the same route, except when it leaves `new`. Without
> the emit the page goes on editing the row as it was before the save, without what the server set (a concurrency
> token; the id too, when a custom endpoint did the insert), and its next save carries no token or inserts again.

## Entity selector (relation picker) — `selecting/`

**Which one:** single FK on a form → `InputSelector`; a filter or field holding several ids → `InputSelector multiple`; free-text filter field → `Autocomplete`; join/owned rows edited in a form → **`InputSelectorInline`** (marked-delete — the default for m2m, [below](#owned-child-collections)); multi-value over a **fixed option set (enum, no service)** → a checkbox group rather than a native `<select multiple>` ([below](#multi-value-over-a-fixed-option-set-enum)); a plain entity array where instant removal is genuinely wanted → `Selector`.

> **A single-FK `InputSelector` needs BOTH bindings to show a value:** `v-model` (the related **object**, which
> the control displays via its `$title`) **and** `v-model:idValue` (the **FK** that is saved). Bind only
> `idValue` and a populated form renders the control blank — the most common "why is the picker empty" bug.
> In dev the control `console.warn`s when it sees `idValue` without `v-model`.
>
> ```vue
> <BrandSelector v-model="item.brand" v-model:idValue="item.brandId" />
> ```
>
> Bind `item.brand` **straight off the entity**. The generated control runs `modelValue` through its own
> slice's `fromPool`, which rehydrates the plain nested DTO and returns the shared instance, and it back-fills
> from `idValue` whenever the FK names another row (the relation was not included, or the FK was assigned later). A local `ref` fed by a `watch`, or a writable
> computed wrapping `fromPool`, is redundant here — pool by hand only for relations you render yourself.

> **`multiple` turns the control into a list.** `v-model` holds an **array** of entities and `v-model:idsValue`
> takes the place of `v-model:idValue`; bind both, for the same reason as above. Each row shows as a chip inside the
> field, the input after the chips picks the next row, and rows already selected leave the picker through `exclude`. In that
> control the arrow keys only highlight a result, and Enter or a click adds it. Once the results are in, a row's exact
> title, typed, is added by Enter or by a click outside the control, not by Tab, and Enter with nothing to add leaves
> the panel open. Rows are resolved from the ids whenever those change, so a
> filter restored from the query string shows its chips, and an id without a row (still loading, or not readable by
> this caller) stays in `idsValue` through later picks and removals. A chip's remove, like a pick, fires `@select`,
> which makes the filter's `handleUpdate` run on either:
>
> ```vue
> <BrandSelector multiple v-model="brands" v-model:idsValue="searchObject.brandId" @select="handleUpdate" />
> ```
>
> The browse modal stays single-pick: it adds one row each time it is confirmed.

> **The suggestions create and browse.** Under the results, the generated control offers "Create '…'" — the form on a
> new row holding the typed text, selected once it is saved — and "Browse all", the selector modal searching for the
> typed text. The typed text goes into the new row's `title`; an entity whose label lives in another field changes
> that one line in `handleCreate` (`selecting/InputSelector.vue`). The new row also starts from `itemDefaults`. A
> `prepend` or `append` slot that replaces the edit or browse button turns that offer off, and a read-only control
> offers neither. Create is offered only while nothing is selected. ↓ past the last suggestion moves the focus onto
> them, ←/→ between them and ↑ back to the search; the new-row button before the search and the browse button after
> it do the same. The selector modal's footer shows the row **Select** will hand back, as a chip that clears it.

> **⚠️ Delete semantics differ.** The multi-`Selector` and `InputSelector multiple` **hard-remove** on their delete
> icon — the row leaves the array immediately, so they cannot deliver the marked-deleted UX (visible, undoable until
> save). For any join/owned collection edited in a form, marked-delete is the **default**: use `InputSelectorInline`
> (`@regira/modules/vue/entities`), not `Selector` or `InputSelector multiple`.

> **Adding to a collection? Exclude what's already in it.** Pass the current ids as a filter default so
> picked rows disappear from the picker — omitting this is the classic "duplicate add" UX bug:
>
> ```vue
> <InputSelector v-model="newItem" :filter-defaults="{ exclude: item.articleCategories?.map((x) => x.categoryId) }" @select="handleSelect" />
> ```

> **Entity-backed = has a service/store — even a short, fully-loaded set** (a dozen intervention types, an
> article's categories). Prefer the `Selector` here: it searches server-side and shares the pooled cache, so it
> scales past one page where a checkbox/radio group loaded from `service.list()` / `service.search()` won't. A
> checkbox group is the natural fit for a **serviceless** union/enum (no id, no service) — see
> [Multi-value over a fixed option set (enum)](#multi-value-over-a-fixed-option-set-enum).

Each entity ships a thin **`selecting/Selector.vue`** so other entities' forms can pick it (e.g. choosing
an Article's categories, or a list's shopper). It `v-model`s the related entity and resolves it through
the **pooled** store, so the picked value shares the reactive cache:

```vue
<!-- src/entities/categories/selecting/Selector.vue -->
<script setup lang="ts">
import { computed } from "vue"
import type Category from "../data/Entity"
import useEntityStore from "../data/store"

const model = defineModel<Category | undefined>()
const { service, fromPool } = useEntityStore() // pooled service + shared cache
const selected = computed<Category | undefined>({
    get: () => fromPool(model.value) as Category | undefined,
    set: (v) => (model.value = v),
})
// back the picker UI with `service.search({ q })`; render the barrel's <Selector> (entity picker)
// or your own autocomplete that emits the chosen Category into `selected`.
</script>

<template>
    <!-- e.g. an autocomplete bound to `selected`, options from service.search({ q }) -->
    …
</template>
```

Re-export it from the slice `index.ts` (`export { default as Selector } from "./selecting/Selector.vue"`)
so forms do `import { Selector as CategorySelector } from "@/entities/categories"`. For a multi-select
(an Article's many categories) bind an **array** of related entities and add/remove picks; the shipped
`Selector` rebuilds that array, and the server's `e.Related(...)` re-syncs the join from its contents.

> **The picker only emits — you add.** `@select` (and the `v-model` set) fire with the chosen row; the bound
> array does not change until _you_ push into it. A selector that "adds nothing on pick" is a missing handler,
> not a broken component:
>
> ```ts
> function handleSelect(picked: Category) {
>     if (!items.value.some((c) => c.$id === picked.$id)) items.value.push(picked)
> }
> const handleRemove = (row: Category) => (items.value = items.value.filter((c) => c.$id !== row.$id))
> ```
>
> Rebuilding the array is right for a **plain entity/id set**. When you instead **render join/owned rows** (a join
> entity carrying extra fields, or an inline child editor) and want a visible pending-delete with undo, keep the
> row and toggle `_deleted` — [Transient client-only fields](#transient-client-only-fields) /
> [Owned collections](#owned-child-collections) — the service leaves the marked rows out of the payload.

Type optional relations `Category | undefined`, not `| null` — selector/autocomplete `v-model`s are
`T | undefined` (JSON `null` still deserializes fine). A Regira API leaves null properties out
(`ConfigureDefaultJsonOptions()` → `WhenWritingNull`), so a nullable FK arrives `undefined`: bind a native
`<select>`'s empty option `:value="undefined"`, not `null`, or normalise in `toEntity`.

### Editing a many-to-many join — use `InputSelectorInline`

The entity carries **join rows** (`{ categoryId, category? }`). Edit them inline with **`InputSelectorInline`**
([the owned-m2m recipe](#the-owned-m2m-recipe--inputselectorinline)): it binds the join array directly, its
delete toggle marks `_deleted` (visible, undoable), and `#selector`'s `add()` appends a new row. This is the
default for **every** join/owned collection edited in a form — including a plain id-set link like this one.

> **Do not bridge it to a multi-`Selector`.** The obvious-looking alternative — flatten the join rows to a
> `Category[]`, bind a multi-`Selector`, rebuild on change — **hard-removes** (its delete icon splices the
> array), so it can never show a pending/undoable delete and its `_deleted` handling is dead on removal. Reach
> for it only when instant, no-undo removal is genuinely wanted.

> **Key the new row on the plain `id`/FK, never `$id`.** A nested `category` from an included relation is
> un-hydrated JSON — its `$id`/`$title` getters are `undefined`. Reading `$id` writes `categoryId: undefined`,
> which the server rejects on the **second** save (`Related()` re-syncs the join rows). The `.id` field is
> always present.

### Multi-value over a fixed option set (enum)

A `Status`-style field has no entity/service behind it, so the entity `Selector` doesn't apply — and a native
`<select multiple>` is the wrong reach. Model the values as an erasableSyntaxOnly-safe union and bind a
checkbox group to an array (Regira APIs accept enum members **by name**):

```vue
<script setup lang="ts">
type Status = "Planned" | "Scheduled" | "InProgress" | "Completed"
const STATUSES: Status[] = ["Planned", "Scheduled", "InProgress", "Completed"]
const model = defineModel<Status[]>({ default: () => [] })
const toggle = (s: Status) => (model.value = model.value.includes(s) ? model.value.filter((x) => x !== s) : [...model.value, s])
</script>

<template>
    <div v-for="s in STATUSES" :key="s" class="form-check">
        <input class="form-check-input" type="checkbox" :id="s" :checked="model.includes(s)" @change="toggle(s)" />
        <label class="form-check-label" :for="s">{{ s }}</label>
    </div>
</template>
```

For a chip UI instead of checkboxes, feed the same static array to an `Autocomplete` (options from the array,
not `service.search`) and bind the picked list — same model, richer control.

## A new row pre-filled from the route

A link such as `/interventions/new?vehicleId=3` (a "new intervention" button on a vehicle) starts the new row on
that vehicle. `Form.vue` knows the route, so set the FK there, for a new item only — and on every item it is given,
since the Details page loads the item again (after a sign-in behind the login modal, say) and `useForm` takes the new
one. Defaults every new row shares belong in the service's `newEntity` override instead (`entities.signatures` → §6
_Defaults for a new item_).

```ts
// details/Form.vue, after useForm(...)
import { watch } from "vue"
import { useRoute } from "vue-router"
import { isNewEntity } from "@regira/modules/vue/entities"

const route = useRoute()
const vehicleId = Number(route.query.vehicleId)
watch(
    () => item.value,
    (it) => {
        if (it && isNewEntity(it.$id) && vehicleId > 0 && !it.vehicleId) it.vehicleId = vehicleId
    },
    { immediate: true }
)
```

## Owned (child) collections

**This is the blessed end-to-end pattern for every collection edited inside a parent's form** (order
lines, join rows, shares/members). One decision on the back-end drives the whole chain — decide it
_before_ scaffolding (`Regira.Entities` → `entities.instructions` → Step 0):

| Layer    | Piece                                                                                                                       |
| -------- | --------------------------------------------------------------------------------------------------------------------------- |
| back-end | `e.Related(x => x.Rows)` on the **parent** — the child gets no `.For<>()` and no controller                                 |
| contract | the rows ride on the parent's DTO/InputDto; one `save(parent)` persists adds, edits, and deletes together                   |
| form     | **`InputSelectorInline`** chips (below); heavier per-row editing → `useOwnedCollection` / `useOwnedModal`                   |
| removal  | persisted row → mark `_deleted` (visible, undoable); row added this session → remove outright; never per-row `DELETE` calls |
| service  | nothing to add: `insert` / `update` leave `_deleted` rows out at every depth, so `Related()` deletes by omission            |

For rows only ever edited inside the parent's form, modelling them first-class instead (own
service/routes, separate `DELETE` flushes) is the classic expensive rework — the parent's `Related()`
sync overwrites them on every save. The genuine owned-vs-first-class trade-off is below.

### The owned-m2m recipe — `InputSelectorInline`

Four numbered steps, one per layer:

`scaffold.mjs <Parent> --owns <Join> --picker <Target>` generates all of this. Leave out `--fk`: the CLI rejects it
with `--picker`, since a picker join carries no parent FK on the client; `Related()` sets it on the server. The steps
below are what it emits — read them when hand-writing the recipe or adapting the generated files.

1. **Model** — the join rows live on the parent: `articleCategories?: Array<ArticleCategory>`. Declare the
   row as a plain **interface**, not an `EntityBase` subclass:

    ```ts
    // src/entities/articles/article-categories/Entity.ts
    import type { Entity as Category } from "@/entities/categories"

    export interface ArticleCategory {
        id?: number
        categoryId: number
        category?: Category
        _deleted?: boolean
    }
    ```

    `InputSelectorInline` constrains rows to `{ _deleted?: boolean; id?: number | string | null }` and asks
    for nothing else, and `Related()` inserts rows that arrive without an id — so a row minted by `add(...)`
    needs no `id`, no `$id` and no `$title`. Reaching for the model class instead is what makes the `add({…})`
    in step 2 fail with _"missing the following properties: id, $id, $title"_. A join row that also carries a
    scalar the user edits is not a pure join — edit it as a table (previous section) instead, and there the row
    **is** an `EntityBase` subclass: `useOwnedCollection` constrains `T` to `IEntity & { id: number }` (TS2344
    on an interface). A read-only field the API stamps stays on the interface, as optional.

2. **Render** — `InputSelectorInline` (`@regira/modules/vue/entities`) renders each row as a chip with a
   delete button (persisted rows toggle the `_deleted` mark — tinted, click again to restore; rows added
   this session via `add` are removed outright — tracked by identity, so the join-row shape needs no `id`)
   and hands the `#selector` slot an `add` function plus the `exclude` id list. The button's title reads
   "Remove" / "Restore"; pass translated ones as `:labels="{ remove: …, restore: … }"`. In a read-only form
   pass `:readonly="readonly"`: the chips lose their toggle, the `#selector` slot is left out, and the `#chip`
   slot receives `readonly` for the button it renders:

    ```vue
    <script setup lang="ts">
    import { InputSelectorInline } from "@regira/modules/vue/entities"
    import {
        InputSelector as CategorySelector,
        FormModalButton as CategoryButton,
        type Entity as Category,
        useEntityStore as useCategoryStore,
    } from "@/entities/categories"
    import type Article from "../data/Entity"

    const item = defineModel<Article>({ required: true })

    // nested rows from ?includes= are plain DTOs; rehydrate through the sibling pool so a chip edit
    // relabels live. fromPool is a pass-through, so widen the narrow join-DTO to the entity type here.
    const { fromPool } = useCategoryStore()
    const hydrate = (c?: Partial<Category>): Category | undefined => fromPool(c as Category)
    </script>

    <template>
        <InputSelectorInline v-model="item.articleCategories" :row-key="(r) => r.categoryId" :exclude-key="(r) => r.categoryId">
            <template #chip="{ row }">
                <CategoryButton :modelValue="hydrate(row.category)" class="rg-chip__open">
                    <span class="rg-chip__title">{{ hydrate(row.category)?.$title }}</span>
                </CategoryButton>
            </template>
            <template #selector="{ add, exclude }">
                <CategorySelector :filter-defaults="{ exclude }" @select="(c?: Category) => c && add({ categoryId: c.id!, category: c })" />
            </template>
        </InputSelectorInline>
    </template>
    ```

    The chip embeds the related entity's `FormModalButton` (an edit affordance) — don't simplify it to a
    bare label. `hydrate` widens the join-DTO and pools it in one step, so an edit through the chip's own
    modal relabels it live; `Object.assign(new Category(), row.category)` hydrates too but yields a detached
    copy whose label goes stale until a reload. Label off the hydrated instance, not the raw row: a nested
    DTO carries the API's fields but none of the model's getters, so `row.category.$title` reads `undefined`
    with no error to point at.

3. **Purge on save** — the service does it: `insert` / `update` leave every `_deleted` row out of the payload, at
   every nesting level (the `articleCategories` here, and a nested level such as a relation row's own `contactData`), and
   `Related()` then deletes them by omission. The service needs no code for it
   ([Transient client-only fields](#transient-client-only-fields)).

4. **Verify** — save the **same record twice** and reopen the form: the second save is where a mis-modelled
   join re-syncs and 500s, and reopening proves the Details eager-load returns the rows.

### Shapes `--owns` does not scaffold

`--owns` emits one level, and `--picker` picks from another scaffolded slice. Three shapes are written by hand on the
same pieces — `InputSelectorInline` and the `_deleted` mark, which the service purges on save:

- **Picking rows that have no slice** — another aggregate's _owned_ rows, such as a registration picking sessions its
  event owns. `InputSelectorInline` needs no slice: fill the `#selector` slot from rows you load yourself (here the
  event's, read with it), and key the join row on the FK. The chip labels off the same rows:

    ```vue
    <script setup lang="ts">
    // sessions: the event's owned rows — (await eventService.details(item.value.eventId))?.sessions ?? []
    const sessions = ref<Array<{ id: number; title: string }>>([])
    const title = (id: number) => sessions.value.find((s) => s.id === id)?.title
    // adds the chosen session, then resets the select so it offers the next one
    function pick(event: Event, add: (row: { sessionId: number }) => void) {
        const select = event.target as HTMLSelectElement
        add({ sessionId: Number(select.value) })
        select.value = ""
    }
    </script>

    <template>
        <InputSelectorInline v-model="item.registrationSessions" :row-key="(r) => r.sessionId" :exclude-key="(r) => r.sessionId" :readonly="readonly">
            <template #chip="{ row }">{{ title(row.sessionId) }}</template>
            <template #selector="{ add, exclude }">
                <select class="form-select" @change="pick($event, add)">
                    <option value="">{{ $t("select") }}</option>
                    <option v-for="s in sessions.filter((s) => !exclude.includes(s.id))" :key="s.id" :value="s.id">{{ s.title }}</option>
                </select>
            </template>
        </InputSelectorInline>
    </template>
    ```

- **A self-referencing many-to-many** — a person's friends, through a `PersonFriend` join keyed `personId` +
  `friendId`. `--picker Person` on the `Person` slice is refused: the picked FK would be `personId`, the parent FK's
  own name, and the chips would import the slice's own barrel, which cycles (`data/store.ts` reads `Entity.name`
  while it evaluates). Write the join row (`{ id?: number; friendId: number; friend?: Person; _deleted?: boolean }`)
  and its editor in `people/person-friends/` by hand, importing the slice's own modules by relative path, picking
  on `friendId`, and keeping the person out of their own picker:

    ```vue
    <script setup lang="ts">
    import { InputSelectorInline } from "@regira/modules/vue/entities"
    import PersonSelector from "../selecting/InputSelector.vue"
    import PersonButton from "../details/FormModalButton.vue"
    import useEntityStore from "../data/store"
    import type Person from "../data/Entity"
    import type { PersonFriend } from "./Entity"

    const model = defineModel<Array<PersonFriend>>()
    defineProps<{ personId?: number; readonly?: boolean }>() // the owner, excluded from the picker
    const { fromPool } = useEntityStore()
    const hydrate = (x?: Partial<Person>) => fromPool(x as Person)
    </script>

    <template>
        <InputSelectorInline v-model="model" :row-key="(r) => r.friendId" :exclude-key="(r) => r.friendId" :readonly="readonly">
            <template #chip="{ row }">
                <PersonButton :modelValue="hydrate(row.friend)" :readonly="readonly" class="rg-chip__open">
                    <span class="rg-chip__title">{{ hydrate(row.friend)?.$title }}</span>
                </PersonButton>
            </template>
            <template #selector="{ add, exclude }">
                <PersonSelector
                    :filter-defaults="{ exclude: personId ? [...exclude, personId] : exclude }"
                    @select="(x?: Person) => x && add({ friendId: x.id!, friend: x })"
                />
            </template>
        </InputSelectorInline>
    </template>
    ```

    Bind it in `Form.vue` as `<PersonFriendOverview v-model="item.personFriends" :person-id="item.id" :readonly="readonly" />`;
    the service leaves its marked rows out on save, as for any owned rows.

- **Nested owned rows** — a session owns its speakers. Scaffold the outer table with `--owns Session`, then render an
  `InputSelectorInline` bound to `row.sessionSpeakers` inside each row of the generated `Overview.vue`. The service
  leaves marked rows out at both levels on save, on copies, so the form keeps its own
  ([the owned-m2m recipe](#the-owned-m2m-recipe--inputselectorinline), step 3). On the API the inner collection is a nested `Related()` on the same
  registration (`Regira.Entities` → `entities.patterns` → the `nested-related` recipe). A new inner row under a new
  outer row has no outer id yet: send its FK as `0` and the save assigns it through the navigation.

### Owned rows with scalar fields — the inline table

When the rows carry **their own scalar fields** and pick no other entity (order/invoice lines, request
items, contact rows), there is nothing for `InputSelectorInline` to select — render an **editable table**
instead. (A row that also picks another entity, an order line's product, follows
[Owned rows with a relation and scalars](#owned-rows-with-a-relation-and-scalars), which wires Enter and clears the
picker.) The table is still owned via `e.Related(...)`, still removed by a `_deleted` **mark** (never a splice),
and the service still leaves a marked row out of the payload on save. `useOwnedCollection` supplies the array +
add-row over the parent's collection — bind the child editor to the **array**, not the parent. Scaffold the whole
editor with `scaffold.mjs <Entity> --owns <Child>` (it emits this component + the child model and prints the
wiring), then replace the placeholder scalar fields:

```vue
<script setup lang="ts">
import { useOwnedCollection } from "@regira/modules/vue/entities"
import OrderLine from "./Entity" // the child row model — a plain EntityBase with scalar fields + `_deleted?: boolean`

const props = defineProps<{ modelValue?: Array<OrderLine> }>()
const emit = defineEmits<{ "update:modelValue": [Array<OrderLine>] }>()
// items: writable computed over the collection (never undefined — [] until the parent has one)
// newItem: the add-row · handleSave: appends it with a negative temp id and mints the next one
// createRow: mints the add-row from the model, so its field defaults and getters are present — the add-row
//            never passes through toEntity, so without this it is a bare { id: 0 } and defaults are missing
const { items, newItem, handleSave } = useOwnedCollection<OrderLine>({ props, emit, createRow: () => new OrderLine() })
</script>

<template>
    <div v-for="row in items" :key="row.id" class="row mb-1" :class="{ 'is-deleted': row._deleted }">
        <div class="col"><input v-model="row.description" class="form-control" /></div>
        <div class="col-3"><input type="number" v-model.number="row.quantity" class="form-control" /></div>
        <button type="button" class="btn btn-outline-danger" @click="row._deleted = !row._deleted">×</button>
    </div>
    <div v-if="newItem" class="row">
        <!-- add-row -->
        <div class="col">
            <input v-model="newItem.description" class="form-control" @keydown.enter.prevent="handleSave({ saved: newItem, isNew: true })" />
        </div>
        <button type="button" class="btn btn-success" @click="handleSave({ saved: newItem, isNew: true })">+</button>
    </div>
</template>
```

Parent form binds it to the array: `<OrderLineOverview v-model="item.orderLines" />`. The add row sits inside the
parent's `<form>`, which the browser submits on the Enter keydown, so its Enter handler is `@keydown.enter.prevent`:
a `@keyup.enter` adds the row only after the parent has started saving without it.

Rows the server freezes once the parent exists (an order's lines): bind `:readonly="readonly || item.id > 0"`. The
scaffolded editor's `readonly` makes the inputs read-only and hides the add-row and the remove buttons.

> ⚠️ **The rows are raw objects, not model instances.** `items` comes straight off `props.modelValue` and only
> the **root** item passes through `toEntity`, so a stored child arrives as the plain JSON the API sent. Class
> getters read `undefined` and field defaults are absent on those rows — the scaffolded editor only works because
> it binds plain scalars. (The add-row is different: see below.)
>
> **Lift the collection in the parent service's `toEntity`** — the one hook every read path already goes
> through (`details`/`list`/`search` all call it, and so does `fromPool`), so one override covers the whole
> slice:
>
> ```ts
> // data/EntityService.ts — the owning entity's service
> import { Entity as OrderLine } from "../order-lines" // a value import: toEntity calls OrderLine.create
>
> override toEntity(item: object): Entity {
>     const entity = item instanceof Entity ? item : Object.assign(this.createInstance(Entity), item || {})
>     // OrderLine.create is the child's named constructor (scaffolded with the owned slice). Only reassign
>     // when a row still needs lifting, and map to a NEW array — the incoming one belongs to the caller
>     if (entity.orderLines?.some((row) => !(row instanceof OrderLine)))
>         entity.orderLines = entity.orderLines.map((row) => OrderLine.create(row))
>     return entity
> }
> ```
>
> Three details. Guard for absence (`?.`) because `toEntity` also runs for `newEntity({})`, where the
> collection is missing. Call the factory from an arrow rather than passing it to `map` bare, so `map`'s index
> argument can never land on a second parameter. And ⚠️ **guard the reassignment with `.some(row => !(row
instanceof OrderLine))`** — this is the collection form of the
> [`toEntity` idempotency rule](#date-hydration), and it is load-bearing, not style: an unconditional `map`
> builds a fresh array on every call, and `toEntity` runs inside computeds (`fromPool`, the library
> `FormModalButton.modalTitle`), so the new array mutates the computed's own dependency and Vue aborts with
> `Maximum recursive updates exceeded` **against the library component**. The slice builds green and every
> page renders; the error names the wrong file.
>
> **That covers the stored rows; the add-row comes from `createRow`.** `newItem` never passes through
> `toEntity` — the composable mints it, on mount and again after every append (`handleSave` calls
> `resetNewItem()`), from `createRow` with `id` set to `0`. Pass the child's factory and every add-row has its
> defaults and prototype: `useOwnedCollection({ props, emit, createRow: () => OrderLine.create() })`. Without
> `createRow` it is a bare `{ id: 0 }`.
>
> Or skip `newItem` altogether, as the demo apps do: add through the child's `FormModalButton` with
> `defaultValues`, and `handleSave` appends the result.
>
> Either way, keep per-row computations in **plain functions** (`lineTotal(row)`) rather than model getters:
> that stays correct whichever shape a row happens to have.
>
> Lifting in `toEntity` is not the `Object.assign` snapshot the pooling rule warns about: an owned row has no
> pool to go stale against — no `.For<>()`, no service, no store, so nothing is keyed by its type — and it is
> saved with its parent. Pooling still governs any **other entity a row displays** (a line's product, a
> policy's department): resolve those through that slice's `fromPool` so an edit anywhere relabels them here.
> Since `fromPool` runs the parent's `toEntity`, a pooled parent already carries lifted children. A child that
> needs its own pool is not owned — see _Owned vs first-class child_ below.

> ⚠️ **The field name must equal the back-end navigation's JSON key** — camelCase (`orderLines` for
> `Order.OrderLines`), never derived from the child class name or the lowercase folder. A mismatch fails
> **silently**: no type error, no runtime error — the collection just never round-trips and nothing
> persists. Verify the key against an actual API response before binding (`scaffold.mjs --owns … --as
<fieldName>` sets it explicitly).
>
> **The child's FK to the parent follows the same rule** — it is the C# property's JSON key, which defaults
> to camelCase parent class + `Id` but is often shorter on the server (`QCreditRequest` items carrying
> `RequestId`). `--owns … --fk <fkName>` sets it at scaffold time; verify against the API response like the
> collection key.

New rows mint
**negative temp ids** and insert with the parent's single `save()`; `_deleted` rows drop from the payload in the
service. Use `useOwnedModal` when each row is edited in a modal instead of inline; `useListInput` /
`useListItemInput` are the lower-level primitives (`useListItemInput`'s `handleRemove` toggles `_deleted`
for you). **Table when there's nothing to pick; `InputSelectorInline` chips when rows link to another entity;**
**the table with an `InputSelector` column when a row carries both** ([below](#owned-rows-with-a-relation-and-scalars)).

**Owned vs first-class child — and the "add before the parent is saved" consequence.** An **owned** collection
(`useOwnedCollection`, embedded in the parent DTO, persisted via `e.Related(...)` on save) can be edited on a
brand-new parent: its rows mint negative temp ids and insert together with the parent, so a form adds children
before the first save. A child promoted to a **first-class entity** (its own service/store/routes — e.g. to
toggle one row with a single `PATCH`) instead needs the parent's real id for its FK, so its editor only works
after the parent exists. Pick owned for "edit the whole graph in one form" (no save-first gate); pick
first-class for "operate on one row independently" (accept the save-first step, or persist the parent silently
on open).

**Patching a first-class child from its parent's page** (attach a task to this project, move it to another): patch
the **child** through its own pooled store, `useTaskStore().service.patch(taskId, { projectId })` (the key is the
child input DTO's JSON name), then re-read the parent through its pooled `useEntityStore().service.details(id)` and
emit it with `update:modelValue` — [Refresh the form after a custom endpoint](#refresh-the-form-after-a-custom-endpoint).
The raw IoC services would leave the pool stale.

**Both at once — reordered through the parent, one field patched on its own.** The common business shape
(list items that drag to reorder but toggle active individually; invoice lines that reorder but flip a
status) is a hybrid: the rows stay **owned**, and only the independently-managed field gets its own narrow
endpoint. That is the default split below; two alternatives follow for when it does not fit.

- **Reorder rides the parent's save.** Drag over the owned array and mirror the index into `sortOrder`
  after every move, then save the parent once — the server takes order from array position.
- **The toggle does not** — it calls its own endpoint and updates the row in place. It must then survive
  the parent's next save, and this is where the shape is usually got wrong: the `Related()` re-diff
  rewrites matched rows **from the payload**, so dropping the field from the child input DTO resets it to
  default rather than protecting it. Either restore it in a prepper from `original`
  (`EntityPrepperBase<T>.Prepare(modified, original)`), or keep the whole collection out of the parent's
  input DTO so the sync short-circuits. Sending a stale client value fails the same way, just as quietly.
- **Only persisted rows can be patched.** A row added this session carries a negative temp id and does not
  exist server-side yet, so its toggle has to stay local until the parent's save gives it a real id.

The default split on top of the inline table above — the drag mechanism is yours (native handlers or a drag
library); only the two functions shown are load-bearing:

```vue
<script setup lang="ts">
import { useOwnedCollection } from "@regira/modules/vue/entities"
import { useAxios } from "@regira/modules/vue/http"
import OrderLine from "./Entity"

const props = defineProps<{ modelValue?: Array<OrderLine> }>()
const emit = defineEmits<{ "update:modelValue": [Array<OrderLine>] }>()
const { items } = useOwnedCollection<OrderLine>({ props, emit })
const axios = useAxios()

// call after every move — order travels as array position; mirroring it into sortOrder also survives a
// host prepareItem that hands back a freshly rebuilt array
function applyOrder() {
    items.value.forEach((row, index) => (row.sortOrder = index))
}

// not part of the parent's save — its own endpoint, then reflect what the server returned
async function toggleActive(row: OrderLine) {
    if (row.id < 0) {
        row.isActive = !row.isActive // unsaved row: local until the parent's save mints a real id
        return
    }
    const { data } = await axios.patch(`/order-lines/${row.id}`, { isActive: !row.isActive })
    row.isActive = data.isActive
}
</script>
```

**Alternative — two narrow endpoints (order _and_ state).** Give reordering its own call too, typically one
that takes `[{ id, sortOrder }]`, and leave the parent's save for add/remove. Choose it when order must
persist immediately without a form save, when the list is long enough that resaving the whole graph per drag
is wasteful, or when the parent form is expensive to submit. The rows stay owned — still `Related()`, still
no controller, still no `.For<>()` — and the survive-the-parent-save rule above now applies to
both fields.

**Alternative — a separate endpoint for the child.** Promote it to its own registration when the rows are
managed on their own screen, need their own permissions, or are numerous enough to page. It needs a `.For<>()` and
a controller of its own, gives up editing rows before the parent is first saved, and creates a second write path
— safe only while the parent's input DTO omits the collection, which is exactly what the startup
write-authority warning checks.

Pick by **who owns the write**, not by which is least code: the default keeps one writer and one round trip,
the alternatives buy immediacy or independence and pay for it in endpoints and in fields you must protect.

**Verify the interaction, not the pieces** — whichever split you pick: change the independent field, then
reorder and save, then reopen. Each action passes on its own while the combination silently drops one of
them, so a test that exercises only one proves nothing about the split.

The server-side half of this contract (which writer owns which field, and the startup warning when two
of them claim the same rows) is in `Regira.Entities` → `entities.patterns` → _Owned children that are
both sortable and individually togglable_.

### Owned rows with a relation and scalars

A row that picks another entity **and** carries scalars of its own (a line's product with its quantity and price,
a member's role, a valid-from) keeps the inline table above: the chips have room for one value at most (the `#chip`
slot receives the row); a scalar to edit per row needs the table. Scaffold
it with `--owns <Child>` (no `--picker`) and give the relation column the related slice's `InputSelector`, both
v-models bound. On the add-row, `@select` also fills the defaults the picked row brings; `handleSave` then mints a
fresh `newItem`. That clears the picker's model, but not its text while the picker has focus, and Enter in the picker
is the usual way to add: key the add-row picker and bump the key when a row is added, so it remounts empty. The
picker's own Enter selects, and keeps the form from submitting; a `@keydown.enter` on its column then adds the row
once one is picked, as the `@keydown.enter.prevent` on the add-row's scalars does:

```vue
<script setup lang="ts">
import { computed, ref } from "vue"
import { useOwnedCollection } from "@regira/modules/vue/entities"
import { InputSelector as ProductSelector, type Entity as Product } from "@/entities/products"
import OrderLine from "./Entity" // productId?: number, product?: Product, quantity, unitPrice

const props = defineProps<{ modelValue?: Array<OrderLine> }>()
const emit = defineEmits<{ "update:modelValue": [Array<OrderLine>] }>()
const { items, newItem, handleSave } = useOwnedCollection<OrderLine>({ props, emit, createRow: () => OrderLine.create() })
// a product on the list already is not offered again
const exclude = computed(() => items.value.filter((x) => !x._deleted).map((x) => x.productId))
// the picked product brings the line's default price
function handleSelect(product?: Product) {
    if (newItem.value && product) newItem.value.unitPrice = product.price
}
// a new key remounts the add-row picker empty: a focused picker keeps its text when its model clears
const addRowKey = ref(0)
function add() {
    handleSave({ saved: newItem.value!, isNew: true })
    addRowKey.value++
}
</script>

<template>
    <div v-for="row in items" :key="row.id" class="row mb-1" :class="{ 'is-deleted': row._deleted }">
        <div class="col"><ProductSelector v-model="row.product" v-model:id-value="row.productId" /></div>
        <div class="col-2"><input type="number" v-model.number="row.quantity" class="form-control" /></div>
        <div class="col-2"><input type="number" v-model.number="row.unitPrice" class="form-control" /></div>
        <button type="button" class="btn btn-outline-danger" @click="row._deleted = !row._deleted">×</button>
    </div>
    <div v-if="newItem" class="row">
        <div class="col" @keydown.enter="newItem.productId && add()">
            <ProductSelector
                :key="addRowKey"
                v-model="newItem.product"
                v-model:id-value="newItem.productId"
                :filter-defaults="{ exclude }"
                @select="handleSelect"
            />
        </div>
        <div class="col-2">
            <input type="number" v-model.number="newItem.quantity" class="form-control" @keydown.enter.prevent="newItem.productId && add()" />
        </div>
        <div class="col-2">
            <input type="number" v-model.number="newItem.unitPrice" class="form-control" @keydown.enter.prevent="newItem.productId && add()" />
        </div>
        <button type="button" class="btn btn-success" :disabled="!newItem.productId" @click="add">+</button>
    </div>
</template>
```

## Attachments (files) — offline add / rename / remove, confirm on save

File/picture management on an entity, staged **offline**: the user adds (browse or drop), renames, replaces and
removes files inside the form, and **nothing hits the server until the parent is saved** — the `_deleted`
marked-delete discipline of an owned collection, extended to the upload/rename round-trip. It ships as a
shared **`entity-attachments` slice** — scaffold it once, then bind it in a tab on every file-owning entity:

```bash
node node_modules/@regira/modules/_template/scaffold.mjs <Entity> --attachments   # the slice + its wiring
node node_modules/@regira/modules/_template/scaffold.mjs --attachments            # → src/entities/entity-attachments/
```

The generated slice (full source: [entities.attachments.template.md](entities.attachments.template.md))
builds on four **shipped** primitives — never hand-roll them (verify in
[namespaces](entities.namespaces.md) / [signatures](entities.signatures.md)):

| Primitive                                  | From                                     | Role                                                                                         |
| ------------------------------------------ | ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| `FileDropZone`                             | `@regira/modules/vue/ui`                 | drag-drop zone — emits `drop-files: Array<Blob>`, scoped slot `{ isDropping }`               |
| `useAxios().upload(url, [blob], { data })` | `@regira/modules/vue/http`               | multipart upload on the **shared, baseURL-aware** axios; field name defaults to **`"file"`** |
| `useAxios().getFile(url)`                  | `@regira/modules/vue/http`               | authenticated download → `Blob`                                                              |
| `formatFileSize`, `fileToBlob`             | `@regira/modules/utilities/file-utility` | size label; re-wrap a blob under a new name                                                  |

> **Use `useAxios().upload`, not `FileHelper.send`.** `FileHelper.send` uses a **bare axios** — no
> `baseURL`, no auth interceptor — and its field name defaults to **`"files"`**. The attachment endpoint
> binds a parameter named **`file`**; upload against a relative URL with credentials. This mismatch (bare
> axios / absolute URL / `"files"`) is the classic attachment-upload trap.

**How it stages:** a picked/dropped file becomes a row with a **negative temp id** (like any new owned
row), its raw `Blob` held in memory, and an object `uri` for instant preview. Rename edits `newFileName`
(existing file) or `fileName` (new); remove toggles `_deleted` (undoable). Replace stages a new blob on the
row itself, which keeps its id and position, and takes the new file's name. On the parent's save, the flush
helpers re-wrap each blob under its edited name and `POST` it to `{api}/{id}/files` — or, for a stored row
that was replaced, `PUT` it to `{api}/{id}/files/{linkId}`, which swaps the file's bytes; existing rows marked
`_deleted` drop from the payload and are deleted by omission — when the owner's input DTO on the API declares
`ICollection<EntityAttachmentInputDto>? Attachments` (back-end `entities.instructions` → Attachments, step 3). Without
it a removal answers 200 and changes nothing.

**Wire it into each file-owning entity** — the join field, the flush overrides + the `toEntity` lift, and a
tab. The service needs no change beyond the overrides: the helpers upload through `useAxios()`, and the base
leaves the marked rows out of the payload. The slice
exports no single-file save helper; a service method that adds one file calls
``useAxios().upload(`${api}/${id}/files`, [file])`` itself and maps `data.item` (see §4 of
[entities.advanced.example.md](entities.advanced.example.md)).

```ts
// data/Entity.ts
import type { Entity as EntityAttachment } from "../../entity-attachments"
attachments?: Array<EntityAttachment>
```

```ts
// data/EntityService.ts — flush on save; lift the rows (marked rows leave the payload by themselves)
import EntityAttachment from "../../entity-attachments/data/Entity"
import { insertWithAttachments, updateWithAttachments } from "../../entity-attachments/data/functions"
override async insert(item: Owner): Promise<Owner | undefined> {
    // the follow-up update sends the attachments in display order — the server assigns SortOrder from array position
    return await insertWithAttachments(this.config.api, item, () => super.insert(item), (saved) => super.update(saved))
}
override async update(item: Owner): Promise<Owner | undefined> {
    return await updateWithAttachments(this.config.api, item, () => super.update(item))
}
override toEntity(item: object): Owner {
    // a row's fileName is a getter: rows from the API need the lift (guarded, as every toEntity conversion)
    const e = item instanceof Owner ? item : Object.assign(this.createInstance(Owner as new () => Owner), item || {})
    if (e.attachments?.some((r) => !(r instanceof EntityAttachment))) e.attachments = e.attachments.map((r) => EntityAttachment.create(r))
    return e
}
```

```vue
<!-- details/Form.vue — attachments get their own tab -->
<template #files><EntityAttachments v-model="item.attachments" :readonly="readonly" /></template>
<!-- import { Overview as EntityAttachments } from "../../entity-attachments" -->
```

**Files in folders — the slice's `FileManager`.** The API stores a file's client name as a path
(`contracts/2026/nda.pdf`), and writing another name re-files it, so folders need no API change: the slice's
`FileManager` derives the folder tree from the rows' paths and turns browse, create, rename and move into edits of
`newFileName` / `fileName`. It binds the same `v-model`, stages the same way and is saved by the same overrides, so a
host switches by changing the tag:

```vue
<template #files><FileManager v-model="item.attachments" :readonly="readonly" /></template>
<!-- import { FileManager } from "../../entity-attachments" -->
```

Keep the list for a few ordered pictures (it owns drag-to-reorder; the file manager never reorders). An empty
folder lives in the form only, until a file lands in it. Its rules (unique paths, case-insensitive names, the
256-character limit) and source: [entities.filemanager.template.md](entities.filemanager.template.md).

### Files in the creating request

The flush helpers save the owner first and upload each file after it, so a new owner with files is several
requests. The API also takes the files inside the owner's own `POST` or `PUT`: a new link row carrying
`newFileName` + `newBytes` (base64) gets its file stored by the same save, in the same transaction, and on a `PUT` a
stored row carrying them has its file replaced (back-end `entities.instructions` → _Attachments_), so a replaced file
travels the same way. Use these overrides **instead of** `insertWithAttachments` / `updateWithAttachments`:

```ts
// data/EntityService.ts
import { blobToBase64 } from "@regira/modules/utilities/file-utility"
import type { Entity as EntityAttachment } from "../../entity-attachments"

async function inlineStagedFiles(rows?: Array<EntityAttachment>) {
    for (const row of rows ?? []) {
        const file = row.attachment?._file
        if (file && !row._deleted) {
            // a data URL ("data:<type>;base64,<data>"): the JSON byte[] takes only the part after the comma
            row.newBytes = (await blobToBase64(file)).split(",")[1]
            // a stored row edits newFileName (a replaced file's name, or the user's rename of it); a new row edits fileName
            row.newFileName = row.id > 0 ? row.newFileName || row.fileName : row.fileName
        }
    }
}
function releaseStagedFiles(rows?: Array<EntityAttachment>) {
    rows?.forEach((row) => {
        delete row.newBytes
        delete row.attachment?._file
    })
}

export class EntityService extends EntityServiceBase<Owner> {
    override async insert(item: Owner): Promise<Owner | undefined> {
        await inlineStagedFiles(item.attachments)
        const saved = await super.insert(item)
        if (saved) releaseStagedFiles(item.attachments) // a refused save keeps the staged files for the next attempt
        return saved
    }
    override async update(item: Owner): Promise<Owner | undefined> {
        await inlineStagedFiles(item.attachments)
        const saved = await super.update(item)
        if (saved) releaseStagedFiles(item.attachments)
        return saved
    }
}
```

The whole file travels as base64 in the JSON body, a third larger than the file, so keep this for files of a
few megabytes and the per-file upload for larger ones (the API's request size limit applies to the whole save). A
file sent with an owner that is still being created is stored under the owner's id as it was then, `0`; downloads,
replacing and deleting work the same.

### Show a stored file behind the guard (`<img>`, `<iframe>`, PDF preview)

**`<img src>` on a guarded download 401s** — the tag sends no `Authorization` header. Preview a file not yet
uploaded from its in-memory `uri` (object URL). Show a stored file that must stay private (a draft's image) from
an object URL of a download through the shared axios, which sends the bearer to the API's own origin (for a `uri` on
another one, see `tokenOrigins` in the [auth guide](../../auth/ai/auth.instructions.md#interceptors)); expose the download **anonymously**
on the back-end only for public files (`Regira.Entities` → _Public (anonymous) attachment downloads_):

```ts
import { onBeforeUnmount, ref, watch } from "vue"
import { useAxios } from "@regira/modules/vue/http"

const props = defineProps<{ uri?: string }>() // the link DTO's uri
const src = ref<string>()
const release = () => {
    if (src.value) URL.revokeObjectURL(src.value) // an object URL holds its blob until revoked
}
let latest = 0
watch(
    () => props.uri,
    async (uri) => {
        const load = ++latest
        release()
        src.value = undefined
        if (!uri) return
        const url = URL.createObjectURL(await useAxios().getFile(uri))
        if (load !== latest) return URL.revokeObjectURL(url) // a newer uri, or the unmount, took over
        src.value = url
    },
    { immediate: true }
)
onBeforeUnmount(() => {
    latest++
    release()
})
// <img v-if="src" :src="src" alt="" />
```

The list DTO nests file metadata under `attachment.*` (`item.attachment?.fileName`), not on the row root — read it there.

## Form validation & error handling

`useForm` returns the `feedback: FeedbackOut` it drives — a `reactive()` object, so read its fields
directly, without `.value` (`status`/`message`/`error`/`isPending` +
`pending(msg)`/`success(msg)`/`fail(msg, err?)`/`reset()`). `handleSubmit` already calls `pending("Saving…")` → `success("Saved")`,
or on failure `fail(...)`. A failed save does not re-throw, so `@submit.prevent="handleSubmit"` binds
directly — branch on `feedback` when you need the outcome. (On a **readonly** form it reports
`fail("Readonly")` and returns without attempting a save — same for `handleRemove`.) The failure mapping is
fixed, for a save and for a delete alike; a restore reports any status as `"Restoring failed"`, with what
`toFeedbackError(ex)` reads (the field map, else the server's text):

| HTTP status        | `feedback.message`                                                                                                              | `feedback.error`                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `400`              | `"Saving failed"` / `"Deleting failed"` (`: …` with the server's `detail` when no field is named)                               | the field map `toFeedbackError(ex)` reads — `{ field: ["message", …] }` |
| `404`              | `"Item not found: …"` (the row is gone, not archived: show your own "no longer exists" text on `failure.value?.status === 404`) | —                                                                       |
| other `4xx`        | `"Saving failed: …"` / `"Deleting failed: …"` (409: the ProblemDetails `detail`)                                                | —                                                                       |
| `5xx` or no answer | `"Server error: …"` / `"Deleting failed: …"`                                                                                    | —                                                                       |

### Translating the views' own feedback texts

The texts the entity views put in `feedback.message` — the ones above, and the overview's, details page's and
`useModal`'s — pass through the same translator as the validation messages: the app's `useLang` messages, or the
translator it set with `setErrorTranslator`. The English text is the key and the fallback, and a `{title}` or `{id}`
in it is passed as an arg, so without a translation nothing changes. Add the keys to the app's messages:
`"Saving {title} failed": { en: "Saving {title} failed", nl: "{title} opslaan mislukt" }`.

| Where                    | Keys (`{title}`: the row's `$title`; `{id}`: its id)                                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| form (`useForm`)         | `Readonly`, `Saving...`, `Saved`, `Saving failed`, `Item not found`, `Server error`, `Deleting...`, `Deleted`, `Deleting failed`, `Restoring...`, `Restored`, `Restoring failed` |
| overview                 | `fetching data failed`, `Saved {title}`, `Saving {title} failed`, `Removing {title} failed`                                                                                      |
| details page, `useModal` | `Fetching item #{id} failed`, `Fetching {title} failed`, `Not allowed`, `Not found`                                                                                              |

A delete answers `400` when a validator refuses it; a rule on the whole entity arrives under the `""` key. So only a
`400` puts a per-field map on the form's `feedback.error`. The overview's `applyRemove` maps no status: it reports any
failure under `Removing <title> failed`, with the field map `toFeedbackError(ex)` reads, else the server's text or the
error's message, and returns `false`. Combine **client-side** guards (validate before saving) with the form's
**server-side** map; render the summary with `<Feedback>` and the field map per input. `:hide-field-errors="true"`
keeps the summary to the message, so each field's errors show once, at its input — and a field the form has no input
for would show nowhere, so leave it off when the server can name one:

```vue
<!-- details/Form.vue -->
<script setup lang="ts">
import { ref } from "vue"
import { useForm, formDefaults, type FormEmits } from "@regira/modules/vue/entities"
import { Feedback, fieldMessages } from "@regira/modules/vue/ui"
import type Article from "../data/Entity"
import useEntityStore from "../data/store"

interface Emits extends /* @vue-ignore */ FormEmits<Article> {}
const emit = defineEmits<Emits>()
const props = withDefaults(defineProps<{ modelValue: Article; readonly?: boolean }>(), { ...formDefaults })

const { service: entityService } = useEntityStore()
const { item, feedback, handleSubmit } = useForm<Article>({ entityService, props, emit })

// client-side: validate before hitting the server
const errors = ref<Record<string, string>>({})
function validate(): boolean {
    errors.value = {}
    if (!item.value.title?.trim()) errors.value.title = "Title is required"
    if (item.value.price < 0) errors.value.price = "Price cannot be negative"
    return Object.keys(errors.value).length === 0
}
async function submit() {
    if (!validate()) {
        feedback.fail("Please fix the highlighted fields", errors.value)
        return
    }
    await handleSubmit()
}

// client errors first, then the server's 400 field map on feedback.error — a field may hold several messages
function fieldError(name: string): string | undefined {
    const client = fieldMessages(errors.value, name)
    const messages = client.length > 0 ? client : fieldMessages(feedback.error, name)
    return messages.length > 0 ? messages.join(" ") : undefined
}
</script>

<template>
    <form @submit.prevent="submit" novalidate>
        <Feedback :feedback="feedback" :hide-field-errors="true" />
        <div class="mb-2">
            <label class="form-label">Title</label>
            <input v-model="item.title" class="form-control" :class="{ 'is-invalid': fieldError('title') }" />
            <div class="invalid-feedback">{{ fieldError("title") }}</div>
        </div>
        <div class="mb-2">
            <label class="form-label">Price</label>
            <input v-model.number="item.price" type="number" step="0.01" class="form-control" :class="{ 'is-invalid': fieldError('price') }" />
            <div class="invalid-feedback">{{ fieldError("price") }}</div>
        </div>
        <button type="submit" class="btn btn-primary" :disabled="feedback.isPending">Save</button>
    </form>
</template>
```

> A Regira API answers a `400` with a ProblemDetails (`{ title, status, errors: { "Price": ["…"] } }`); a
> rule refusal (an `EntityInputException`, a validator's among them) adds `errorDetails`, each error with the `args` a
> translation fills in.
> `toFeedbackError(ex)` (`@regira/modules/vue/ui`) reads it — a bare field map too — and starts each
> segment of a key's path lower-case, so it matches the model's field name (`CategoryId` → `categoryId`,
> `Lines[0].Quantity` → `lines[0].quantity`). A message that is a key in the app's `useLang` messages —
> a validator that returns `ValueTooLarge` rather than a full sentence — shows that translation
> ([ui](../../ui/ai/ui.instructions.md) → feedback); a body without field errors yields its
> `detail` (or `message`) text instead. The form
> handlers use it, and a custom save should pass it to `feedback.fail` too. On `404`/`409`/`500` the server's text
> is appended to `feedback.message` and `feedback.error` stays empty, so lean on the `<Feedback>` summary instead.
> `feedback.isPending` — `status` is `FeedbackStatus.pending`, from `@regira/modules/vue/ui` — is the busy flag:
> `:disabled="feedback.isPending"`, as in the example, prevents double-submits.

**A 409 comes in two kinds**, told apart by the ProblemDetails `title`: `"Concurrency conflict"`, a stale concurrency
token (the row changed or was removed since it was read), and `"Conflict"`, a database constraint. Both land in
`feedback.message` as `"Saving failed: "` plus the server's `detail`; `useForm`'s `failure` tells them apart. To offer
a Reload for the first kind, re-read the row and pass it up through `update:modelValue`: the details page and the form
both take it, with its current token, and the user re-applies the edit.

```ts
import { computed } from "vue"
import { toFeedbackError } from "@regira/modules/vue/ui"
import { ArchivedFilter } from "@regira/modules/vue/entities"

const { service: entityService } = useEntityStore()
const { item, feedback, failure, handleCancel, handleSubmit, handleRemove, handleRestore } = useForm<Entity>({ entityService, props, emit })
const isStale = computed(() => failure.value?.status === 409 && failure.value.title === "Concurrency conflict")

async function reload() {
    feedback.pending("Reloading…")
    try {
        // the details page's v-model takes the fresh row, and useForm resets item and original to it
        emit("update:modelValue", await entityService.details(item.value.$id, { archived: ArchivedFilter.included }))
        feedback.reset()
    } catch (ex) {
        feedback.fail("Reloading failed", toFeedbackError(ex))
    }
}
```

```vue
<button v-if="isStale" type="button" class="btn btn-warning" :disabled="feedback.isPending" @click="reload">Reload</button>
```

Reload from the form, not through `useDetails().load()`: `load` belongs to the `useDetails` in `Details.vue`, and a
second `useDetails()` in the form fetches on its own mount and fills an `item` the form does not show. A delete's 409
shows as `"Deleting failed: …"`, a restore's as `"Restoring failed: …"`.

## Tabbed forms

<!-- how_to: key=split-form-into-tabs aliases=tab,tabs,tabbed,form,hash,route,related,children,split,big,heavy -->

**Default to tabs as soon as an entity form grows beyond a handful of fields or gains related data**
(owned children, links, trees, attachments): a main `#form` tab keeps the entity's own fields simple,
and each related collection gets its own tab — useful context without one endless page.

Split the form with `TabContainer` (from `vue/ui`); the scaffolded `Form.vue` already exposes
`initialTab` / `isPopup` for it. Pass `Tab.create(key, { icon, title, isDefault?, isDisabled? })` entries
and one `<template #key>` per tab. Always pass `:use-route-nav="!isPopup"` — the prop defaults to `false`, so
without it a refresh silently drops back to the first tab; with it the active tab mirrors to the URL hash
(deep-linkable, back-button aware). Drop a tab responsively by leaving **`undefined`** in the list — the
prop is `Array<ITab | string | undefined>` and `TabContainer` skips nullish entries itself, so no filtering
step is needed. ⚠️ `null` does **not** satisfy that type, and neither `.filter((t) => t)` nor
`.filter(Boolean)` narrows it away — both keep the element type as-is, so a `null` entry is a `TS2322` on
the `:tabs` binding:

```vue
<TabContainer :tabs="tabs" :active="initialTab" :use-route-nav="!isPopup">
    <template #form><FormSection>…</FormSection></template>
    <template #lines><LineOverview v-model="item.lines" :readonly="readonly" /></template>
    <template #files><AttachmentOverview v-model="item.attachments" :readonly="readonly" /></template>
</TabContainer>
```

```ts
import { computed } from "vue"
import { useLang } from "@regira/modules/vue/lang"
import { Tab, useScreen } from "@regira/modules/vue/ui"

const { translate } = useLang()
const { screen } = useScreen()
const tabs = computed(() => [
    Tab.create("form", { icon: "form", title: translate("form"), isDefault: true }),
    Tab.create("lines", { icon: "list", title: translate("lines"), isDisabled: !item.value.id }), // gate until saved
    !screen.isLarge ? Tab.create("files", { icon: "attachment", title: translate("files") }) : undefined,
])
```

Worked example: the `Vehicle` slice in [entities.advanced.example.md](entities.advanced.example.md) §5.

> **Dual-render for responsive forms:** render a section inline for large screens (`class="d-none d-lg-block"`)
> **and** expose the same component as a small-screen-only tab (`!screen.isLarge ? Tab.create(…) : undefined`) —
> one component, two placements, no duplication.

## Restyling & overriding the built-ins

The library's default styling is **deliberately plain — improving it is encouraged and expected.** Restyle
and restructure markup freely; what you preserve is the _contract_ (props/emits/slots, composable wiring,
`_deleted` marking, modal teleport, `rg-*`/`is-*` hooks, responsive behavior), never the look. The
canonical guide is the ui module's [ui.customize.md](../../ui/ai/ui.customize.md) — five layers,
cheapest first:

<!-- how_to: key=re-theme-the-app aliases=theme,theming,restyle,css,colors,accent,brand,branding,tokens,scss,bootstrap -->

- **L0 — theme tokens** — the app's `src/assets/theme.scss` (imported in `main.ts` **after** bootstrap,
  `@regira/modules/style.css` and the opt-in `@regira/modules/theme.css`) overrides the `--rg-*` tokens
  (`--rg-accent`, `--rg-radius`, `--rg-deleted-bg`, backdrop, z-indexes) and Bootstrap's **component-level** vars.
  With `theme.css` loaded, `--rg-accent` alone re-accents buttons, pagination, focus and selection. Precompiled Bootstrap 5.3 bakes its
  colors into per-component vars, so re-theme like `.btn-primary { --bs-btn-bg: var(--rg-accent); }` —
  overriding `:root { --bs-primary }` alone recolors almost nothing.
- **L1 — CSS only** — stable class hooks, no component changes: `rg-modal__header`, `rg-paging__page`,
  `.is-deleted` (pending-delete tint, incl. inside `InputSelectorInline`), `.is-selected`, a sticky
  `.form-toolbar` (`position: sticky; top: 0`), `.form-section` framing, and the scaffold's own hooks —
  `entity-list__header` / `__row` / `__title` / `__detail`, `rg-field` / `rg-chip` on the selectors, `rg-surface`
  around the overview list, `rg-form--popup` on a form in a modal (theme.css turns its toolbar into the modal's
  sticky footer). Style the app-owned
  `.form-toolbar` wrapper, not `.form-buttons` — the latter is `FormButtonsRow`'s own root and the
  scaffold nests one inside the other, so a rule on it applies twice.
- **L2 — slots / wrap** — fill the typed slots, or wrap: e.g. a local `FormButtonsRow.vue` that renders
  the library one with translated labels (`$t`), then import the wrapper everywhere. Same props/events,
  richer skin.

<!-- how_to: key=reskin-a-built-in-component aliases=reskin,replace,skin,markup,eject,scaffold,component,custom,modal,branded -->

- **L3 — replace the skin** — a new SFC declaring the exported contract
  (`defineProps<XxxProps>`/`defineEmits<XxxEmits>`/`defineSlots<XxxSlots>`) with behavior from the
  exported `useXxx` composable; `vue-tsc` checks the fit. The modal swaps **app-wide** —
  `app.use(modalPlugin, { Modal: MyBrandedModal })` reaches every modal, including the ones inside
  library components (`ConfirmButton`, `ErrorSummary`, `LoginModal`, `useModal`/`FormModalButton` flows);
  `loadingPlugin { Loading }` does the same for the loading indicator. Under `registerComponentsGlobally`,
  pass the skin to the owning plugin (`pagingPlugin { Paging? }`, `iconPlugin { Icon?, IconButton? }`,
  `debugPlugin { Debug? }`, …) so the global name resolves to it.
- **L4 — eject the reference** — `node node_modules/@regira/modules/_template/scaffold.mjs --ui <Component>`
  (`--ui list` shows what's available — every imported built-in) copies the shipped skin into `src/components/ui/` with imports
  rewritten to public `@regira/modules/...` API; restyle the copy freely and keep the checklist in
  [ui.customize.md](../../ui/ai/ui.customize.md) (contract, `rg-*` hooks, **responsive unless the user
  asks otherwise**).

## Hierarchical (tree) entities

`useTree` builds a client-side `TreeList` from a **flat** array. `init(values, data, findParents)`:
`data` = all rows, `values` = the subset to highlight, and `findParents` (`IFindParents<T>` from
`@regira/modules/treelist`) returns each row's parent reference(s):

```ts
const { tree, nodes, ancestors, offspring, family, init } = useTree<Category>()
init(allCategories, allCategories, findParents) // findParents: IFindParents<Category> — see treelist guide
// render `nodes`: each TreeNode<T> exposes .value, .parent, .getOffspring(), .getAncestors()
```

Pair with `useDragDrop` for move/reparent and `buildNavigationTree` for nav menus; see the
[treelist module](../../../treelist/ai/treelist.instructions.md) for `TreeList` / `IFindParents`.

> **If the API already returns the hierarchy** (parent/children via `includes`, or a `parentId` on each
> row), you usually don't need `useTree` — render the nested `children` (or group by `parentId`) directly
> from the fetched data. Reach for `useTree` only when you have a flat list and must derive the tree client-side.

## Static / lookup data — `JSONService`

For small reference lists, extend `JSONService<T>` instead of `EntityServiceBase<T>`. It fetches the
list **once** and serves all reads/filters/paging from a shared in-memory cache (keyed by the third
ctor arg):

```ts
export class CountryService extends JSONService<Country> {
    constructor(axios: AxiosInstance, config: IConfig) {
        super(axios, config, Country.name)
    }
    override toEntity(item: object): Country {
        return Object.assign(this.createInstance(Country), item)
    }
}
```

> The cache is process-wide and keyed by the third arg — give each JSON service a unique key, and note
> it does not auto-refresh (mutations update the cache in memory). Use it for stable lookups, not
> frequently changing data.

## Pooling & the shared cache

`createStore(service, Entity.name)` wraps a service in a `PoolService` so all views share one reactive
cache of entities (`Ref<T>`), deduplicated by id. Views should always use the **store's** `service`,
not the raw IoC service. No cache registration is required — `usePooling` (and thus `createStore`)
defaults to the module-level `defaultPoolCache` singleton; the app shell registers that same singleton
in IoC by convention (`sp.add(PoolCache.name, () => defaultPoolCache)`) so other code can resolve it.
Mark types that should never expire via `cache.persistentTypes`.

The payoff is **live shared state**, not just fewer fetches: every consumer holds the _same_ `Ref<T>`, and a
save through the pooled `service` writes the result back into that ref in place (`cache.set`). So editing an
entity anywhere — a `FormModalButton` bound to the store's `service`, a details form, a bulk action —
re-renders every overview row, detail pane, and relation label that pooled it, with no manual refetch or
event wiring.

### Resolving relations with `fromPool`

`fromPool(input)` is the store accessor views use to turn an entity — or a **nested included relation** —
into its pooled counterpart. Pass a single object or an array; each input runs through `toEntity` and comes
back as the **canonical cached instance** for that `$id` (cached on first sight). It therefore does two jobs
at once:

1. **Rehydrates** a plain relation DTO into a real model instance, so the `EntityBase` getters (`$id`,
   `$title`, …) work — a nested relation arrives as plain JSON and lacks them otherwise.
2. **Deduplicates** to the one shared `Ref<T>`, so an edit to that entity anywhere reflects here.

Unsaved inputs pass straight through, unpooled (the `isNewEntity($id)` guard — `null`/`undefined`/`"new"`/
`""`/≤ 0). It needs an **object carrying `id`**, not a bare foreign-key number: `fromPool(item.unitType)`,
never `fromPool(item.unitTypeId)`. The canonical shape for a view's own rows is
`computed(() => fromPool(props.modelValue))`.

To render a **foreign relation's** label, alias a sibling entity's store `fromPool` and read the getter off
the result:

```ts
const { fromPool: getUnitType } = useUnitTypeStore()
// template: {{ getUnitType(item.unitType)?.$title }}
```

This is the supported way to show a related entity's `$title`, and it supersedes binding the raw DTO field
(`item.unitType?.title`): the returned instance is the shared, reactive one. The label resolves in full only
when that entity is already pooled — loaded by its own overview, or warmed by a preloader (`usePreloader`) —
**or** the nested DTO carries the display fields; otherwise the getter is `undefined`.

`fromCache(id?)` is the read-only counterpart: with an id it returns the cached `Ref<T>` (or `undefined`); with no
argument, every cached `Ref<T>` of the type (`Array<Ref<T>>`). It never fetches — it reports only what
pooling has already seen.

> ⚠️ **`fromPool` is read-through — `set` is the write.** For an id already cached it returns the cached
> instance and **discards its input**, so it cannot land a fresher payload: `cart.value = fromPool(data)`
> after a custom endpoint keeps the stale row behind a 200 and an unchanged UI, and
> `Object.assign(item, fromPool(updated))` is a no-op (`item` already _is_ that instance).
>
> ```ts
> const { set } = useCartStore() // setMany(rows) for a batch
> const { data } = await useAxios().post(`carts/${id}/discount`, { code })
> cart.value = set(data).value // set runs toEntity itself — DTO in, the shared Ref<T> out
> ```
>
> **`fromPool` to render, `set`/`setMany` to land a payload.** `save()`/`details()`/`search()` already write
> through; only a hand-written endpoint has to do it itself.

A relation's `FormModalButton` is safe on a reduced nested DTO: its `useModalForm` reloads the row with
`details(id)` before the form opens.

## Permission-gated UI

<!-- how_to: key=permission-gated-ui aliases=permission,permissions,authorization,authorisation,canwrite,can-write,gating,gate,hide,hide-actions,forbidden,403,role-gated,write-tier,gated,role,roles,buttons -->

The API's write tiers are invisible to the client: a role-gated write filter or a row-scoping filter answers
**403** for a caller the scaffold offered a "New" button to. Mirror the server's allow-list once,
then give each slice's config a `canWrite` — the scaffolded views read it, so nothing else in the slice changes.

```ts
// src/access.ts — the SPA's single mirror of the API's write tiers; keep it next to the filter it mirrors.
import { useAuthStore } from "@regira/modules/vue/auth"

// keyed by config.key — the entity class name, as the scaffold sets it — since that is what the slices pass
const WRITERS: Record<string, Array<string>> = {
    Department: ["Administrator"],
    Employee: ["Administrator", "Manager"],
    // [] → any signed-in user writes, as the API filter's empty array; absent → nobody writes it (the API writes it itself)
}

export function useAccess() {
    const store = useAuthStore()
    // hasRole probes "role" / "roles" / the ClaimTypes.Role URI — see auth.instructions
    return {
        canWrite: (key: string) => {
            const roles = WRITERS[key]
            return roles != null && (roles.length === 0 ? store.isAuthenticated : roles.some((r) => store.hasRole(r)))
        },
    }
}
```

| File                                 | Edit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `config/config.ts`                   | `canWrite: () => useAccess().canWrite("Department")` (`import { useAccess } from "@/access"`). While it answers false, the scaffolded `overview/Overview.vue` hides the wrapper around the **"New"** affordance (both branches — a `RouterLink` for a page entity, a `FormModalButton` for a modal one) and passes `readonly` to its `List`, and `details/Details.vue` passes `readonly` to the form. Both read it through a `computed`, so a sign-in or another account shows at once                                                                                                                                                                                                                                                                                                                                                                                                          |
| `overview/List.vue` + `ListItem.vue` | already threaded: `List` passes `readonly` to each row and drops the header's delete spacer with it, and the row drops its own delete and opens its `FormModalButton` read-only. Optional: swap the row's `edit` icon for `details` (an eye)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| a related entity's button            | a `--rel` relation column in `ListItem.vue` and a `--picker` chip open the _related_ entity's `FormModalButton`, so they gate on that entity: `:readonly="!canWrite('Employee')"` on each `EmployeeButton` (in a chip, `readonly \|\| !canWrite('Employee')`, so a read-only form stays read-only). On an `InputSelector`, `:can-edit="canWrite('Employee')"` is that gate: while it answers false, a selected row (and each chip of a `multiple` control) opens read-only and neither the empty control nor its browse modal offers "new", while picking stays — `readonly` is what takes the picking away, and it too keeps a selected row's button, read-only. A `--picker`'s `#selector` slot (the join slice's `Overview.vue`) renders the related slice's `InputSelector`, whose empty control offers a "new" button that creates that entity: give it `:can-edit="canWrite('Employee')"` |

A selector for an entity the caller may not **read** at all goes behind `v-if` (a `canRead` beside `canWrite`): a
read-only `InputSelector` still reads the selected row to show it. The scaffolded one shows nothing on that `403`, but
the request still goes out.

A whole page only some roles may open (an approvals inbox) is gated on its route with `meta.policy: (store: IAuthStore) =>
store.hasRole("Administrator")` (`import type { IAuthStore } from "@regira/modules/vue/auth"`), never a `beforeEnter` check: that runs before a stored token is restored and sends an
administrator who reloads to `forbidden` ([auth](../../auth/ai/auth.instructions.md) → Route guard). A slice's routes
are built in its `setup.ts` (`createRoutes()`), so that is where the policy goes — `meta: { policy }` on the Overview
route and on the Details route, whose children inherit it. The scaffolded navigation follows it: `hasAccess` in
`components/entity-navigation/functions.ts` asks `routeAllows` (`@regira/modules/vue/auth`) about each entry's
Overview route, so the slice leaves the navbar and the dashboard for a user the guard would send to `forbidden`. A
shell scaffolded before 6.5.1 has `hasAccess` return `true`; copy the current one in.

`meta.policy` is read by the auth plugin's route guard, so in a `--no-auth` app it gates nothing. One that still has
roles — an identity source of its own, a demo role switch — resolves that identity in `main.ts` before `app.mount()`
and gates the route with `beforeEnter` (or one `router.beforeEach`) reading it. The race that rules `beforeEnter` out
above is the auth plugin's token restore, which such an app does not have.

⚠️ **Gating is not authorization.** It removes a button, not a capability; the server filter stays the only
enforcement point. Do it because a 403 the user could not have predicted is a bug report, not because it
secures anything.

**A `readonly` form renders no buttons.** `FormButtonsRow` drops Save, Cancel, Delete and Restore on
`readonly`; the way back is the page's overview link or the modal's close button. When the lock needs
explaining, render the reason beside the toolbar ("Read-only: approved requests cannot be edited").

**Row-level locks** (an owner may edit their own draft; nobody may edit it once approved) are the same shape
with the item in hand — compute the flag from `item` + the store in the view that owns the item, and thread
the same `readonly`. Mirror it on the server in a prepper: a read scope wide enough to _show_ a row grants
`PATCH` on it as well (`Regira.Entities` → `entities.instructions` → _Security & Authorization_).

⚠️ **Upload rights without edit rights** (a user who may attach files to an owner but not edit the owner). The
attachments flush always ends with the owner's `PUT`, so the uploads land and the save then answers 403. Keep
that user's owner form `readonly` (its drop zone hides with it) and give them an upload control of their own:
post each file with ``useAxios().upload(`${config.api}/${id}/files`, [file])``, then re-read
`{id}/attachments`. The upload is its own route on the server, so the write filter gates it separately from
the owner — and it needs the owner-scope check the global filters never apply to it
(`Regira.Entities` → `entities.instructions` → _Security & Authorization_). A user who may create the owner but not
update it sends the files inside the create instead: _Files in the creating request_ (above), one `POST` and no
follow-up `PUT`.

## Auth reload hooks (`onAuthenticated`)

In an auth-enabled app, data requested before a token arrives fails or comes back empty, so the scaffolded
`overview/Overview.vue` and `details/Details.vue` re-run their load through `onAuthenticated`.

⚠️ **The rule generalises: anything that fetches on mount must use it too.** A dashboard, report or
home-page widget you write yourself mounts _before_ a stored token is validated, short-circuits on
`!isAuthenticated`, and nothing re-triggers it — a blank panel, no console error, no failed request.
A page a signed-out visitor uses is the exception, and what a cold load or a deep link logs before the guard
redirects is expected: [auth](../../auth/ai/auth.instructions.md) → _What a first load shows_.

```ts
import { onAuthenticated } from "@regira/modules/vue/auth"

onAuthenticated(() => load())
```

> **Register it below everything it uses.** With a token already present the handler runs right there, at the
> `onAuthenticated(…)` line during `<script setup>` — so a `const load = async () => …` declared further down
> is not initialized yet and the call throws `ReferenceError`. Put the call after every ref and function its
> handler touches.

> It fires on sign-in, on a refresh (tenant switch included), on a token restored from storage, and
> immediately when one is already present — and not when the same token is merely re-validated. Rolling
> your own `$onAction` still works but means keeping the action list complete
> (`["login", "refresh", "validateToken"]`); restoring a stored token dispatches `validateToken`, not
> `login`, which is the one that gets forgotten.
>
> ⚠️ **Pass `{ immediate: false }` when the view already fetches on mount.** `useRouteOverview` and
> `useDetails` register their own `onMounted` fetch, so the default immediate run would fire a second,
> unsequenced request during `setup` — before the search object and paging are read from the route. That is
> why the scaffolded views pass it. In a view you wrote yourself, where this _is_ the only fetch, keep the
> default.
>
> `{ immediate: false }` does not make the two fetches sequential — on a hard reload the mount fetch is
> still in flight when the restored token fires the hook. `useSearchView` settles that itself: a search that
> a newer one superseded writes neither rows nor feedback
> ([Feedback](#feedback-for-custom-saves-outside-useform) covers why the banner matters), and `useDetails`'s
> `item.value == null` guard is the Details equivalent.
>
> ⚠️ **Clear another account's data before the reload.** A failed search or load keeps what is on screen,
> which is right for a dropped connection. It is wrong when someone else signed in behind the LoginModal:
> their refused reload (403/404) would leave the previous account's rows under the error banner. So the
> scaffolded views remember the account whose data they show (`shownFor`) and clear `items`/`itemsCount` or
> `item` when a token for another account arrives. A refresh of the same account's token keeps them, form
> edits included. So does the stored token a hard reload validates: the mount fetch sent it before the account
> was known, so the views keep that token (`shownToken`) and take its account as the one on screen.

Slices scaffolded with `--no-auth` have these hooks stripped — and because `load` is destructured from
`useDetails` **only** to feed the Details hook, `--no-auth` also drops `load` from that destructure
(Overview's `searchHandler` stays: `useRouteOverview` uses it regardless). Re-add both the hook and its
binding when the app enables the auth plugin later:

```ts
// overview/Overview.vue — `items`, `itemsCount` and `searchHandler` are already in the useSearchView destructure.
import { onAuthenticated, useAuth, useGlobalAuth } from "@regira/modules/vue/auth"

// re-searches on every token, clearing the previous account's rows first when another account signed in
let shownFor = useGlobalAuth()?.authData?.userId // the account whose rows are on screen
const shownToken = useAuth()?.tokenManager?.token // the stored token the mount fetch sends before it is validated
onAuthenticated(
    () => {
        const userId = useGlobalAuth()?.authData?.userId
        // the stored token, validated: the rows on screen are its account's
        if (useGlobalAuth()?.authData?.token === shownToken) shownFor = userId
        if (userId !== shownFor) {
            shownFor = userId
            items.value = undefined
            itemsCount.value = undefined
        }
        searchHandler(false)
    },
    { immediate: false }
)
```

```ts
// details/Details.vue — add `load` back to the existing useDetails destructure:
// const { item, …, load, feedback } = useDetails(service)
import { onAuthenticated, useAuth, useGlobalAuth } from "@regira/modules/vue/auth"

// reloads for another account's sign-in, clearing the previous account's row first so a refused reload (403/404)
// never leaves it on screen, and keeps the form when the same account's token is refreshed
let shownFor = useGlobalAuth()?.authData?.userId // the account whose row is on screen
const shownToken = useAuth()?.tokenManager?.token // the stored token the mount fetch sends before it is validated
onAuthenticated(
    () => {
        const userId = useGlobalAuth()?.authData?.userId
        // the stored token, validated: the row on screen is its account's
        if (useGlobalAuth()?.authData?.token === shownToken) shownFor = userId
        if (userId !== shownFor) item.value = undefined
        if (item.value == null) {
            shownFor = userId
            load()
        }
    },
    { immediate: false }
)
```

The same primitive drives any other login-sensitive work — see
[auth.examples.md → Re-run work when a token arrives](../../auth/ai/auth.examples.md). A common one:
**preload the lookup/reference entities on login** so relation labels resolve app-wide —
`onAuthenticationChange: (auth) => auth.isAuthenticated && preload([Country, UnitType])` (the
`usePreloader` primitive) instead of every view fetching them lazily. The parameter is the `IAuthData`,
not a boolean — the plugin also calls it on the logged-out transition, so an unguarded `preload` there
fires a burst of 401s.

## Navigation from the config map

Each `setup.ts` stores its `IConfig` in `app.config.globalProperties.$configs[Entity.name]`. Build menus
from that map:

```ts
const configs = Object.values(app.config.globalProperties.$configs) as Array<IConfig>

// importDashboard: groups + entities grouped under a group id ([groupId, entityKeys])
const dashboard = importDashboard({
    groups: [{ id: "Catalog", title: "catalog", icon: "catalog" }],
    entities: [["Catalog", ["Article", "Category"]]], // Array<[groupId, Array<entityKey>]>
    configs,
    hasAccess: () => true, // (config: IConfig) => boolean
})
// importNavbar: each entry is an entityKey, or [groupId, entityKeys] for a submenu
const navbar = importNavbar({
    groups: [{ id: "Catalog", title: "catalog", icon: "catalog" }],
    entities: ["Article", ["Catalog", ["Category"]]], // Array<string | [groupId, Array<entityKey>]>
    configs,
    hasAccess: () => true,
})
const tree = buildNavigationTree([...dashboard, ...navbar]) // → TreeList<INavCore> to render the menu
```

> **Keys are `config.key`, not `Entity.name`.** Each `entities` entry (`"Article"`, `["Catalog", ["Category"]]`)
> matches a config by its **`key`** — the literal string set in `config.ts`; use that, not `Entity.name`
> (minified in a production build). An entry matching no config `key`, or a group id absent from `groups`, is
> skipped with a `console.warn` instead of crashing the shell.

> Prefer the lower-level primitives when the importer inputs feel heavy: `createNavGroup({ id, title, icon })`
> and `createNavItem(config, parentId?)` build `INavCore` items directly, then `buildNavigationTree(items)`.

## Custom query params (and the `$` rule)

Anything you put on the search object is sent as a query param (arrays → repeated keys). Keys starting
with **`$`** are stripped by `cleanQueryParams` — use the `$` prefix for client-only/meta values you do
_not_ want on the wire.

## Type the client from the API's OpenAPI

When the back-end already exposes OpenAPI (every Regira `*.Web` API does, at `/openapi/v1.json`),
generate the **DTO/payload types** from it and feed them into your models. You still hand-write the model
classes — the client needs real classes with `$id` / `$title` getters and `toEntity` — but their nested
/related fields and your form payloads then stay in lock-step with the server contract.

```bash
# run once, or wire it as a "predev" / "prebuild" npm script.
# openapi-typescript@7 peers typescript@^5 — run it isolated via npx (don't add it as a dep) so it can't clash with your TS 6 toolchain.
npx -p openapi-typescript@7 -p typescript@5 openapi-typescript http://localhost:5001/openapi/v1.json -o src/api/schema.d.ts
```

```ts
// src/api/types.ts — friendly aliases over the generated schema
import type { components } from "./schema"
export type ArticleDto = components["schemas"]["ArticleDto"]
export type CategoryDto = components["schemas"]["CategoryDto"]
```

```ts
// data/Article.ts — the class the entities layer needs, typed from the DTO
import { EntityBase } from "@regira/modules/vue/entities"
import type { CategoryDto } from "@/api/types"

export class Article extends EntityBase {
    id = 0
    title = ""
    categories?: CategoryDto[] // nested shapes come from OpenAPI, in sync with the server
    override get $id() {
        return this.id || "new"
    }
    override get $title() {
        return this.title
    }
}
```

> **Flag-enums serialize as numbers.** `includes` / `sortBy` come through `openapi-typescript` as
> `number`, but Regira APIs accept them **by name** in the query string — pass the enum member name(s),
> e.g. `includes: ["Categories"]`, not the numeric value. The valid names are the enum members in the
> OpenAPI schema (what the back-end `EntityIncludes` defines); verify them against your API rather than
> guessing (an unknown include name returns `400`) — `includes: ["All"]` is the catch-all, and a **last
> resort**: it eager-loads every gated collection onto every list row, so name the one flag you need.
> (`All` also has to be declared by that enum, or it 400s like any other unknown name.) Keep a small `const` map on the client for these
> instead of the generated numeric type. (Run the generator via `npx openapi-typescript` to avoid TS
> peer-dep conflicts; see the tsconfig note in [entities.setup.md](entities.setup.md#install).)

## Debug panel (dev-only)

`debugPlugin` (installed in `main.ts` with `{ isDebug }`) exposes `$isDebug` / `$setDebug`, and with
`configureGlobals({ registerComponentsGlobally: true })` a global `<Debug>` component. Drop it into any form or
details view to dump the live payload — it self-gates on `$isDebug` (no `v-if` needed) and stays out of production:

```vue
<Debug title="product" :modelValue="{ item, unitType: item.unitType?.title }" />
```

`$isDebug` turns on via `$setDebug(true)` or `?debug=1` and is reactive, so panels appear/disappear live. Curate
the `modelValue` to what you're debugging (resolved relations, paging state), not the raw model. The app shell's
`AppDebug` bar (screen / route / culture, `$setDebug(false)` to close) is the same mechanism.

## See also

- [entities.examples.md](entities.examples.md) · [entities.signatures.md](entities.signatures.md) ·
  [entities.instructions.md](entities.instructions.md)
