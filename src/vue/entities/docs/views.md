# Views

Each view is a thin Vue component that delegates to a composable.

## Route structure

`setup.ts` builds two routes per entity:

- **Overview** — `/{routePrefix}`, name `${key}Overview`.
- **Details** — `/{routePrefix}/:id`, name `${key}Details`, with nested children **Fiche**
  (`DetailsSummary`, read-only) and **Form** (`${key}Form`, edit); it redirects to the Form by default.
  Creating uses `:id = "new"`.

## Overview — `useSearchView` + `useRouteOverview`

`useSearchView({ service, searchObject, defaultPageSize })` returns the list state and handlers:
`searchObject`, `pagingInfo`, `items`, `itemsCount`, `isLoading`, `feedback`, `searchHandler`,
`applySave`, `applyRemove`, `handleSave`, `handleRemove`. `useRouteOverview({ searchObject, pagingInfo,
handler, defaultPageSize })` keeps those in sync with the URL query and re-searches on navigation,
returning `updateOverviewRoute`. (`useOverviewCore` is the shared base.)

The URL owns the filters: each search replaces the search object with the parsed query, a plain object typed
after the values the search object holds — a key holding an array comes back as an array (one value included), a
number or boolean as one, the items of an array holding a number as numbers; any other key as the query's string(s).
Only the first search on a URL without search parameters keeps the search object the view passed
in — that is where default filter values go. `Date` filters are written to the URL as ISO-8601 with the local
offset.

`applySave` and `applyRemove` raise failures through `feedback` rather than throwing, and report them in
their return value — `SaveResult<T> | undefined` and `boolean`. Guard the list mutation on it:

```ts
if (await applyRemove(item)) handleRemove(item)
```

Calling `handleRemove(item)` unconditionally removes the row even when the server refused the delete
(a validator's 400, or a 409 while the row is still referenced), so the list and the failure message
contradict each other until the next fetch.

**A list that grows instead of turning pages** — `useSearchView({ …, append: true })` also returns `loadMore()`
and `hasMore`. `loadMore()` adds the server's next page below the rows on screen; it fetches the last page again
first, so rows that moved up because a row left the server's result (up to a page of them) are not skipped, and it
drops the rows already shown. A `searchHandler()` refresh fetches every page on screen again, one request per
page, so the list keeps its length; `searchHandler(true)` starts it over (`debouncedSearchHandler(true)` behind a
keyword box). With `useRouteOverview`, pass `handler: () => searchHandler(true)`, or a filter change fetches every
page on screen again. Put `<LoadMore :has-more="hasMore" :load="loadMore" />` from `@regira/modules/vue/ui` under the
rows instead of `Paging`: it loads the next page as the reader scrolls near it and is a "Show more" button too. Keep `pageSize` within the API's `MaxPageSize`
(100 by default).

**`items` is a new array after each change** — `handleSave`, `handleRemove` and `loadMore()` assign a new array,
so a shallow `watch(items)` fires on each. Read `items.value` each time; a variable that holds the array goes stale.

**`useSearchView` vs `useListView`** — a fetch-shape choice (every controller exposes `/search`): use
`useSearchView` when you want counted paging + filters (`service.search()` → `{ items, count }`), and
`useListView` when a plain list is enough (`service.list()` → `Array<T>`, already unwrapped — never
destructure `{ items }` from it). Both send the current search object merged with the paging info, and
`useListView` derives `itemsCount` from the rows it got back rather than from a server total. `handleSave` (for a new
row) and `handleRemove` move `itemsCount` with the row, so the result count and the paging stay right without a fetch.

> **Neither fetches on mount.** `useRouteOverview`, a separate composable, runs the first search, in a hand-written
> view too; take either of these without it and the initial fetch is the view's to make —
> `onAuthenticated(() => searchHandler(true))` in an authenticated app, which is also the right token timing. Never both.

> **Guard the lazy refs.** `items` / `itemsCount` are `undefined` until the first fetch, so bind
> `v-for="x in items ?? []"` and `:count="itemsCount ?? 0"`.

> **Overlapping calls settle predictably.** A fetch (`searchHandler`, `listHandler`) writes `items` and
> `itemsCount` unless a newer fetch has started, so a slower earlier fetch is dropped when it lands, while a
> save or delete in the meantime does not stop it. `feedback` and `isLoading` go to the newest of all four
> calls, `applySave` and `applyRemove` included, so a fetch that fails while a newer save runs reports to the
> console only, and the rows already on screen stay. They really do overlap: a filter change or
> fast paging starts a second fetch, the slice's `onAuthenticated` reload hook re-fetches as soon as a
> restored token arrives while `useRouteOverview`'s mount fetch is still in flight, and a row saved or
> deleted from the list settles against whichever of those is on the wire. Only the shared state is gated —
> `applySave` and `applyRemove` still return what the server said, so `handleSave` / `handleRemove` apply to
> the list either way.

## Details — `useDetails`

`useDetails(service)` loads the item for the route `:id` and returns `item`, `isLoading`, `isLoaded`, `overviewUrl`,
`load`, and `feedback`. The Details component renders a nested `<RouterView>` for the Fiche/Form child,
passing `item`. `item` is `undefined` until the `onMounted` load resolves, while another id loads, and after a
403/404 — gate the child with `<RouterView v-if="item" …>`. `isLoading` means a request is in flight; `isLoaded` that
the latest load has finished, so not fetched yet is `!isLoaded` and not found is `isLoaded && !item`. On `:id` = `new`
the item comes from the service's `newEntity({})`, so defaults every new item needs go in an override of `newEntity`
in the slice's service, which the modal path calls too. A load that answers after the component unmounted changes
nothing and reports nothing, also to a `feedback` passed in, and a failure names the id it loaded, wherever the route
has gone since.

## Form — `useForm` (and `useModal`)

`useForm({ entityService, props, emit })` returns `item` plus `handleSubmit`, `handleCancel`,
`handleRemove`, `handleRestore`, `feedback` and `failure`. Note the form's `handleRemove()` takes **no arguments**
(it removes the bound `item.value`) — unlike the overview's `handleRemove(item)`. Define props with `withDefaults(defineProps<FormProps &
…>(), { ...formDefaults })` and emits via `FormEmits<T>`. Its `changeState` event reports a write as
`FormStates.pending`, then one final state: `saved` or `removed` when the write succeeded, `error` when the server
refused it or it failed — a refused delete never reports `removed`. `useModal` is the in-modal variant for editing
without leaving the page.

After an insert, `handleSubmit` replaces the current route with one carrying the new id (skipped when
`isPopup` is set). To go elsewhere, pass `afterInsertRoute`, which gets the saved item and returns the route that
replaces `/new`: a navigation in a `@save` handler is cancelled by the form's own replace. A form that unmounts while
a write is in flight stops when the answer comes: it still reports the outcome to its `feedback`, but emits nothing and
does not navigate, so a user who left the form stays where they went. The form takes the server's answer as its item, so
a relation the API leaves out of a save's answer is gone from the form: copy it from the sent item in the slice
service's `insert` and `update`, while the saved foreign key still names it. So is a value that only the API's details
endpoint adds: copy it in `update`, and read the row again with `details(id)` in `insert`, which has nothing to copy
yet. A collection the form edits is never copied from the sent item, whose new rows have no stored id: name it in the
includes the API answers with, or read the row again in both. Leave `load()` out of a `@save` handler on an insert: the route is still `new` there, so it starts an empty item.
A failed save lands in `feedback`: a 400's field errors on `feedback.error` (the ProblemDetails `errors`, read with `toFeedbackError` from
`vue/ui`, which shows a validation error in the user's language when its message is a key in the app's translation
messages), otherwise the server's text on `feedback.message`. The form's `Feedback` lists those field errors under
the message, each headed by the field's label; a form that shows them at its inputs sets `:hide-field-errors="true"`
on it. `failure` keeps the last refused write's HTTP status and ProblemDetails `title`, so a 409 titled
`"Concurrency conflict"` (a stale concurrency token) can offer a reload where one titled `"Conflict"` (a database
constraint) cannot; the next write and a new `modelValue` clear it.

The views' own feedback texts — `Saved`, `Saving failed`, `Saving {title} failed`, … — are translation keys too: the
English text is the key and the fallback, a `{title}` or `{id}` in it is filled from the row, and they go through the
same translator as the validation messages (the app's `useLang` messages, or its `setErrorTranslator`). Without a
translation they show in English.

| Where                    | Keys (`{title}`: the row's `$title`; `{id}`: its id)                                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| form (`useForm`)         | `Readonly`, `Saving...`, `Saved`, `Saving failed`, `Item not found`, `Server error`, `Deleting...`, `Deleted`, `Deleting failed`, `Restoring...`, `Restored`, `Restoring failed` |
| overview                 | `fetching data failed`, `Saved {title}`, `Saving {title} failed`, `Removing {title} failed`                                                                                      |
| details page, `useModal` | `Fetching item #{id} failed`, `Fetching {title} failed`, `Not allowed`, `Not found`                                                                                              |

`readonly` is the form's write gate, read each time a handler runs: on a `readonly` form, `handleSubmit`,
`handleRemove` and `handleRestore` return without calling the service, and `FormButtonsRow` renders no buttons.
When the API gates writes by role or row ownership, derive `readonly` from the signed-in user and pass it down
the slice — the overview's `List` / `ListItem` and the details form all take it — so the UI offers only what
that user may do. A scaffolded slice does that from its config: while `config.canWrite()` answers `false`, its
overview has no "New" button and read-only rows, and its details form is read-only. This hides buttons; the API
remains the only place writes are authorized.

For child/owned collections inside a form, render the rows with **`InputSelectorInline`** — chips that
mark _persisted_ removals `_deleted` (undoable until save, then left out of the payload by the service), remove
rows added this session outright (nothing to undo; override the detection via the
`isNew` prop), and hand the picker slot an `exclude` list. Its delete button's title reads "Remove" or "Restore";
pass translated ones through the `labels` prop. In a read-only form its `readonly` prop shows the chips without the
toggle or the picker. The heavier per-row editors are `useOwnedCollection`,
`useOwnedModal`, `useListInput`, and `useListItemInput`. The multi-`Selector`
hard-removes on delete, so it does not fit collections that need the marked-delete UX.

## Filter — `useFilter`

`useFilter({ searchObject, emit, Constructor })` takes the search object as a `Ref` (the filter component
supplies it via `defineModel<SearchObject>`) and
returns `handleUpdate`, `handleFilter`, `handleReset`, `handleToggle`, and `filterIsActive`. Pass the
slice's search-object class as `Constructor` — the scaffold's filter components call
`useFilter({ searchObject, emit, Constructor: SearchObject })` — because `filterIsActive` compares the
model's keys that hold a value (neither null nor an empty array) against a `new Constructor()`'s own keys; without it the fallback
`DefaultSearchObject` has no own runtime keys, so `filterIsActive` is always `false`. Emit
`filter` to trigger a search; the overview calls `updateOverviewRoute(true)` in response. `handleUpdate` and
`handleReset` emit `filter` with the object they just emitted as `update:modelValue` (a shallow copy, or every key
`undefined`), which the owner's `v-model` holds from its next render on; `handleFilter` emits the model as it is.

## Selector

`Selector.vue` (generated per slice under `selecting/`) is a reusable entity picker for choosing
related entities in forms.

`InputSelector.vue`, generated next to it, picks one row and binds both the entity (`v-model`) and its id
(`v-model:idValue`). With the `multiple` attribute it picks several: `v-model` holds an array, `v-model:idsValue`
replaces `v-model:idValue`, and the selected rows show as chips inside the field, before the input that adds the next
one. There the arrow keys only
highlight a result, and Enter or a click adds it. Once the results are in, a row's exact title, typed, is added by
Enter or by a click outside the control, not by Tab, and Enter with nothing to add leaves the panel open. Removing a
chip takes the row out of the array at once, so a collection that needs the marked-delete UX uses
`InputSelectorInline`.

```vue
<BrandSelector multiple v-model="brands" v-model:idsValue="searchObject.brandId" @select="handleUpdate" />
```

`confirmSelection` gives a single control the same keyboard behaviour, for a filter that should not search on every
arrow key.

The single control is one field: the selected row's edit button (a new-row button while it is empty), the search,
then clear and browse inside the same border. Under its suggestions it offers "Create '…'", which opens the form on a
new row holding the typed text in its `title` and selects it once it is saved, and "Browse all", which opens the
selector modal searching for the typed text. An entity whose label lives in another field changes the one line in
`handleCreate`. A `prepend` or `append` slot that replaces the edit or browse button turns that offer off, and Create
is offered only while nothing is selected. A keyboard reaches both with ↓ past the last suggestion, moves between
them with ←/→ and goes back to the search with ↑; the new-row and browse buttons, which Tab reaches, do the same. The
selector modal's footer shows the row Select will hand back as a chip that clears it, beside Cancel and Select.

The button before the control opens the selected row in its form, or creates a row while the control is empty; each
chip of a `multiple` control has one too. Two props narrow it. `readonly` makes the control read-only: nothing to
pick, no "new", and a selected row or chip opens read-only. `:can-edit="false"` keeps the picking but takes away
writing the related entity: no "new" button, on the control or in its browse modal, and a selected row or chip opens
read-only — so its details stay one click away. Derive it from the signed-in user where writes to that entity are
gated: `:can-edit="canWrite('Employee')"`.

`SelectorDropdown.vue` is a plain `<select>` over every row, for a small lookup set. It binds the same `v-model` and
`v-model:idValue`, and emits `select` when the user picks an option: the chosen row, or `undefined` for the empty
option. Filling `v-model` from the loaded rows emits nothing.

A form opened in a modal carries `rg-form--popup`: with `@regira/modules/theme.css` loaded, its buttons move below
the fields as a footer that sticks to the bottom of the dialog, which is full-screen on a phone.

## Overview

1. [Abstractions](abstractions.md)
2. [Services](services.md)
3. [Config](config.md)
4. [Views](views.md)
5. [Built-in features](built-in-features.md)
6. [Attachments](attachments.md)
7. [Checklist](checklist.md)
