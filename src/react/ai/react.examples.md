# Regira React — Examples

Verify signatures in [react.signatures.md](react.signatures.md). The model, service and config are the core's
([core.examples.md](../../core/ai/core.examples.md)); `h` is React's `createElement`, and TSX works the same way.

## The app

```ts
import { createElement as h } from "react"
import { createRoot } from "react-dom/client"
import { createBrowserRouter } from "react-router"
import { createRegira, RegiraProvider, entityRoutes } from "@regira/modules/react"
import { initAxios, defaultServiceProvider, LocalStorageTokenManager } from "@regira/modules/core"

const axios = initAxios({ api: "/api/" })
// every service registered here, in a module the entry imports: the entity classes share the entry chunk, so their
// minified names stay unique (react.instructions → Pool)
defaultServiceProvider.add(Product.name, () => new ProductService(axios, productConfig))

const router = createBrowserRouter([
    { path: "/", Component: Home },
    ...entityRoutes(productConfig, { Overview: ProductOverview, Form: ProductPage }),
    { path: "/forbidden", Component: Forbidden, handle: { name: "forbidden", allowAnonymous: true } },
])
const regira = createRegira({
    router,
    lang: { defaultLang: "en", messages },
    // clientApp = the token audience, one of the API's configured audiences; optional: defaults to the API's audience
    // no token manager hides the token from an injected script (XSS): regira_modules.vue.auth → auth.instructions →
    // Token storage; the trade-offs hold for React too
    auth: { axios, tokenManager: new LocalStorageTokenManager("token"), clientApp: "MyApp" },
})
await regira.start()
createRoot(document.getElementById("app")!).render(h(RegiraProvider, { regira }))
```

## An overview with its search in the URL

```ts
import { useState } from "react"
import { useSearchView, useRouteOverview, useNavigateByName } from "@regira/modules/react"
import { SearchObjectBase } from "@regira/modules/core"

class ProductSearchObject extends SearchObjectBase {
    // the URL hands a key back typed after the value the view's search object holds: one ?categoryId=12 as ["12"]
    categoryId: number[] = []
}

export function ProductOverview() {
    const [service] = useState(() => get<ProductService>(Product.name)!)
    const view = useSearchView<Product, ProductSearchObject>({
        service,
        searchObject: new ProductSearchObject(),
        defaultPageSize: productConfig.defaultPageSize,
    })
    const { updateOverviewRoute } = useRouteOverview({ ...view.controller, handler: () => view.searchHandler() })
    const navigateByName = useNavigateByName()

    return h(
        "section",
        null,
        h("input", { value: view.searchObject.q ?? "", onChange: (e) => view.setSearchObject({ ...view.searchObject, q: e.target.value }) }),
        h("button", { onClick: () => updateOverviewRoute(true), disabled: view.isLoading }, "Search"),
        h("button", { onClick: () => navigateByName({ name: `${productConfig.key}Form`, params: { id: "new" } }) }, "New"),
        h(
            "ul",
            null,
            (view.items ?? []).map((p) =>
                h("li", { key: p.$id, onClick: () => navigateByName({ name: `${productConfig.key}Form`, params: { id: p.$id } }) }, p.$title)
            )
        ),
        view.feedback.message
    )
}
```

## A filter on that overview

```ts
import { useFilter, type SearchViewOut } from "@regira/modules/react"

export function ProductFilter({
    view,
    updateOverviewRoute,
}: {
    view: SearchViewOut<Product, ProductSearchObject>
    updateOverviewRoute(resetPaging?: boolean): void
}) {
    const filter = useFilter({
        searchObject: view.searchObject,
        Constructor: ProductSearchObject,
        onChange: view.setSearchObject,
        // the search reads the view, which onChange has already updated
        onFilter: () => updateOverviewRoute(true),
    })

    return h(
        "form",
        { onSubmit: (e) => (e.preventDefault(), filter.handleFilter()) },
        h("input", { value: view.searchObject.q ?? "", onChange: (e) => view.setSearchObject({ ...view.searchObject, q: e.target.value }) }),
        h("select", {
            value: view.searchObject.categoryId?.[0] ?? "",
            // an edit that searches at once hands the edited object to handleUpdate: the last render has not seen it
            onChange: (e) => filter.handleUpdate({ ...view.searchObject, categoryId: e.target.value ? [Number(e.target.value)] : undefined }),
        }),
        h("button", { type: "submit" }, "Search"),
        filter.filterIsActive && h("button", { type: "button", onClick: filter.handleReset }, "Clear")
    )
}
```

## Paging that overview

```ts
import { usePaging, type SearchViewOut } from "@regira/modules/react"

export function ProductPaging({ view, updateOverviewRoute }: { view: SearchViewOut<Product>; updateOverviewRoute(resetPaging?: boolean): void }) {
    const paging = usePaging({
        pagingInfo: view.pagingInfo,
        count: view.itemsCount ?? 0,
        // the new page goes to the view, then into the URL, which runs the search
        onChange: (pagingInfo) => (view.setPagingInfo(pagingInfo), updateOverviewRoute()),
    })
    const link = (p: number, text: string) =>
        h("a", { key: text, href: paging.pagedHref(p), onClick: (e) => (e.preventDefault(), paging.handleChangePage(p)) }, text)

    return h(
        "nav",
        { "aria-label": "Pagination" },
        link(1, "«"),
        paging.pages.map((p) => (p === paging.page ? h("strong", { key: p }, p) : link(p, String(p)))),
        link(paging.totalPages, "»")
    )
}
```

## Details and its form

```ts
import { useState } from "react"
import { useDetails, useForm, useAuth } from "@regira/modules/react"

export function ProductPage() {
    const [service] = useState(() => get<ProductService>(Product.name)!)
    const details = useDetails(service)
    if (!details.item) return h("p", null, details.isLoading ? "Loading…" : details.feedback.message)
    // a new item (a save, a reload) reaches the form as its `value`
    return h(ProductForm, { service, product: details.item, onSaved: details.setItem })
}

function ProductForm({ service, product, onSaved }: { service: ProductService; product: Product; onSaved(p?: Product): void }) {
    const { hasPermission } = useAuth()
    const form = useForm({ service, value: product, readonly: !hasPermission("products.write"), onChange: onSaved })
    return h(
        "form",
        { onSubmit: (e) => (e.preventDefault(), void form.handleSubmit()) },
        h("input", { value: form.item.title, onChange: (e) => form.update((item) => (item.title = e.target.value)) }),
        h("button", { disabled: form.feedback.isPending }, "Save"),
        h("button", { type: "button", onClick: form.handleCancel }, "Cancel"),
        form.failure?.status === 409 ? "Changed by someone else — reload" : form.feedback.message
    )
}
```

After an insert the form replaces `/products/new/edit` with the saved item's URL; `afterInsertRoute: (saved) => …`
sends it elsewhere.

The page around the form and the fiche links back to the list the user came from, filters and page kept:

```ts
import { Link, Outlet } from "react-router"
import { useDetailsRoute, useOnline } from "@regira/modules/react"

export function ProductDetails() {
    const { isForm, hasFiche, overviewPath } = useDetailsRoute()
    const { isOnline } = useOnline()
    return h(
        "section",
        null,
        h("nav", null, overviewPath && h(Link, { to: overviewPath }, "Back to the list"), isForm && hasFiche && h(Link, { to: "details" }, "View")),
        !isOnline && h("p", null, "Offline: changes cannot be saved"),
        h(Outlet)
    )
}
// entityRoutes(config, { Overview: ProductOverview, Details: ProductDetails, Fiche: ProductFiche, Form: ProductPage })
```

## A form in a modal

A slice edited only in this modal has no details pages: its routes are the overview alone,
`...entityRoutes(productConfig, { Overview: ProductOverview })`, and the overview renders `ProductList`.

```ts
import { useForm, useModalForm, type SaveResult } from "@regira/modules/react"

type EditorProps = {
    product: Product
    onSave(result: SaveResult<Product>): void
    onRemove(item: Product): void
    onCancel(arg: { canceled: Product; original?: Product }): void
}
// `isPopup`: an insert stays where it is — the modal closes, the route does not move to the new item
function ProductEditor({ product, onSave, onRemove, onCancel }: EditorProps) {
    const form = useForm({ service, value: product, isPopup: true, onSave, onRemove, onCancel })
    return h(
        "form",
        { onSubmit: (e) => (e.preventDefault(), void form.handleSubmit()) },
        h("input", { value: form.item.title, onChange: (e) => form.update((item) => (item.title = e.target.value)) }),
        h("button", { disabled: form.feedback.isPending }, "Save"),
        h("button", { type: "button", onClick: () => void form.handleRemove() }, "Delete"),
        h("button", { type: "button", onClick: form.handleCancel }, "Cancel"),
        form.feedback.message
    )
}

function ProductList({ rows, reload }: { rows: Array<Product>; reload(): void }) {
    const modal = useModalForm({
        service,
        itemDefaults: { isActive: true }, // what `open()` without an item starts a new Product with
        closeOnSave: true,
        closeOnCancel: true,
        closeOnDelete: true,
        onSave: reload,
        onRemove: reload,
    })
    return h(
        "div",
        null,
        // the row goes to `open` itself, which fetches it again: a `value` set in this same handler would only arrive on
        // the next render
        rows.map((row) => h("button", { key: row.id, onClick: () => void modal.open(row) }, row.$title)),
        h("button", { onClick: () => void modal.open() }, "New"),
        // theme.css styles a dialog by the modal contract: rg-modal > modal d-block > modal-dialog > modal-content,
        // with Bootstrap's modal-backdrop before .modal to dim the page
        modal.isOpen &&
            h(
                "div",
                { className: "rg-modal" },
                h("div", { className: "modal-backdrop show" }),
                h(
                    "div",
                    { className: "modal d-block", role: "dialog", "aria-modal": true },
                    h(
                        "div",
                        { className: "modal-dialog" },
                        h(
                            "div",
                            { className: "modal-content" },
                            h(
                                "div",
                                { className: "modal-body rg-modal__body" },
                                // the form answers into the modal, which passes it on and closes as the flags say
                                h(ProductEditor, {
                                    product: modal.item,
                                    onSave: modal.handleSave,
                                    onRemove: modal.handleRemove,
                                    onCancel: modal.handleCancel,
                                })
                            )
                        )
                    )
                )
            )
    )
}
```

A failed fetch on `open` shows on the app's feedback (`useAppFeedback()`), or on `feedback` when one is passed. A
modal over one fixed item passes it as `value` and calls `modal.open()`.

## A headless combobox

`useAutocomplete` renders nothing: the app renders the input and the panel, with the ARIA combobox attributes, and
portals the panel to `document.body`, where `resultStyle` places it `position: fixed` beside the control.

```ts
import { createElement as h, useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { useAutocomplete } from "@regira/modules/react"

function BrandPicker({ brand, onBrand }: { brand?: Brand; onBrand(brand?: Brand): void }) {
    const ac = useAutocomplete<Brand, number>(
        { value: brand, search: (q) => brandService.list({ q }), idSelector: (b) => b?.id, displayItemFormatter: (b) => b?.title ?? "" },
        { onChange: onBrand }
    )
    // a click outside the control and its panel closes it, after the delay that lets a click on a result land
    const control = useRef<HTMLDivElement>(null)
    const panel = useRef<HTMLDivElement | null>(null)
    useEffect(() => {
        const outside = (e: PointerEvent) =>
            !control.current?.contains(e.target as Node) && !panel.current?.contains(e.target as Node) && ac.closeGently()
        document.addEventListener("pointerdown", outside)
        return () => document.removeEventListener("pointerdown", outside)
    }, [ac.closeGently])

    return h(
        "div",
        { className: "input-group", ref: control },
        h("input", {
            ref: ac.inputRef,
            role: "combobox",
            "aria-autocomplete": "list",
            "aria-expanded": ac.isOpen,
            "aria-controls": ac.listboxId,
            "aria-activedescendant": ac.isOpen && ac.selectedIndex >= 0 ? ac.optionId(ac.selectedIndex) : undefined,
            value: ac.q,
            onChange: (e) => ac.handleInput(e.target.value),
            onFocus: () => (ac.setFocus(true), !ac.isOpen && ac.selectedItem == null && void ac.handleSearch()),
            onBlur: () => ac.setFocus(false),
            onKeyDown: (e) => {
                if (e.key === "ArrowDown") ac.moveSelection(1)
                else if (e.key === "ArrowUp") ac.moveSelection(-1)
                else if (e.key === "Enter") (e.preventDefault(), ac.handleSelect(ac.selectedItem, ac.selectedIndex))
                else if (e.key === "Escape") ac.handleEscape(e)
            },
        }),
        // on <body>, so a scrollable modal body or an overflow:hidden card cannot clip the results; a server render has
        // no document, so the panel mounts on the client
        typeof document !== "undefined" &&
            createPortal(
                h(
                    "div",
                    {
                        ref: (el: HTMLDivElement | null) => {
                            ac.resultRef(el)
                            panel.current = el
                        },
                        style: ac.resultStyle,
                        className: "autocomplete-items",
                    },
                    h(
                        "div",
                        { role: "listbox", id: ac.listboxId, "aria-busy": ac.isLoading, className: "list-group" },
                        (ac.items ?? []).map((item, i) =>
                            h(
                                "div",
                                {
                                    key: item.id,
                                    id: ac.optionId(i),
                                    role: "option",
                                    "aria-selected": i == ac.selectedIndex,
                                    className: "autocomplete-item list-group-item list-group-item-action",
                                    onClick: () => ac.handleSelect(item, i),
                                },
                                ac.displayItemFormatter(item)
                            )
                        )
                    )
                ),
                document.body
            )
    )
}
```

The owner keeps the selection as `value`; after a select the input shows its text once that `value` arrives. With
`confirmSelection: true` the arrow keys only highlight and Enter or a click selects.

## Reload after sign-in

```ts
import { useListView, useOnAuthenticated } from "@regira/modules/react"

export function Dashboard() {
    const view = useListView<Product>({ service, searchObject: { isArchived: false } })
    useOnAuthenticated(() => view.listHandler()) // the first fetch, and again after each new token
    return h("p", null, `${view.itemsCount ?? 0} products`)
}
```

## An owned collection

```ts
import { useOwnedCollection } from "@regira/modules/react"

function OrderLines({ order, onChange }: { order: Order; onChange(lines: Array<OrderLine>): void }) {
    const lines = useOwnedCollection({ value: order.lines, onChange, createRow: () => OrderLine.create() })
    return h(
        "ul",
        null,
        lines.items.map((line) => h("li", { key: line.id }, line.$title)),
        lines.newItem && h("button", { onClick: () => lines.handleSave({ saved: lines.newItem!, isNew: true }) }, "Add")
    )
}
```

## Editing an owned collection's rows

```ts
import { useForm, useOwnedCollection, useListItemInput, type SaveResult } from "@regira/modules/react"
import { EntityServiceBase } from "@regira/modules/core"

// `OrderLine` carries `_deleted = false`. The API knows no `_deleted`: the service leaves the marked rows out of the
// save, and a row absent from it is what deletes it
class OrderService extends EntityServiceBase<Order> {
    toEntity(item: object): Order {
        return Object.assign(new Order(), item)
    }
}

type LineProps = { item: OrderLine; adding?: boolean; onSave(result: SaveResult<OrderLine>): void; edit(change: () => void): void }

// one row: a field edits the row in place through the owner's form; Remove marks it, and a second click undoes that
function OrderLineRow({ item, adding, onSave, edit }: LineProps) {
    const row = useListItemInput({ item, onSave })
    return h(
        "li",
        { className: item._deleted ? "is-deleted" : undefined },
        h("input", { type: "number", value: item.quantity, onChange: (e) => edit(() => (item.quantity = Number(e.target.value))) }),
        adding
            ? h("button", { type: "button", onClick: row.handleSave }, "Add")
            : h("button", { type: "button", onClick: () => row.handleRemove(item) }, item._deleted ? "Undo" : "Remove")
    )
}

function OrderForm({ order }: { order: Order }) {
    const form = useForm({ service, value: order })
    const lines = useOwnedCollection({
        value: form.item.lines,
        onChange: (value) => form.update((item) => (item.lines = value)),
        createRow: () => OrderLine.create(),
    })
    const edit = (change: () => void) => form.update(() => change())
    return h(
        "ul",
        null,
        lines.items.map((line, i) => h(OrderLineRow, { key: line.id || `new-${i}`, item: line, onSave: lines.handleSave, edit })),
        lines.newItem && h(OrderLineRow, { key: "add", item: lines.newItem, adding: true, onSave: lines.handleSave, edit })
    )
}
```

The add-row's `handleSave` appends it through `onChange` and mints the next one; a saved row's edits stay on the row
itself, which the owner's save sends.

## A pooled store

```ts
import { defineEntityStore, usePooledEntity } from "@regira/modules/react"

export const useProductStore = defineEntityStore<Product>(Product.name)

function ProductTitle({ id }: { id: number }) {
    const [product] = usePooledEntity(useProductStore(), Object.assign(new Product(), { id }))
    return h("span", null, product.$title)
}
```

## Preloading lookups

```ts
import { createRegira, defineEntityStore, preload, whenPreloaded, type Box } from "@regira/modules/react"

const regira = createRegira({ router, lang, auth })
// each sign-in lists the lookups again; the stores of these types read them from the pool
regira.onAuthenticated(() => preload([Country, Currency]))

// in a route loader that needs them
const results = await whenPreloaded()
if (results.some((x) => x.status === "rejected")) console.warn("a lookup failed to preload")

// read the pooled rows back, after whenPreloaded(): one Box per row, its entity in `value`
const useCountryStore = defineEntityStore<Country>(Country.name)
const countries = (useCountryStore().fromCache() as Array<Box<Country>>).map((x) => x.value)
```

`fromCache()` never fetches, where the store's `list()` fetches again, and it does not re-render a component when the
pool changes.

## Sign-in prompt

```ts
import { useAuth, useLoginForm } from "@regira/modules/react"

function SignIn() {
    const { authRequired, isAuthenticated, setAuthRequired } = useAuth()
    const form = useLoginForm({ onSuccess: () => setAuthRequired(false) })
    if (!authRequired || isAuthenticated) return null
    return h(
        "form",
        { onSubmit: (e) => (e.preventDefault(), void form.handleSubmit()) },
        h("input", { value: form.username, onChange: (e) => form.setUsername(e.target.value) }),
        h("input", { type: "password", value: form.password, onChange: (e) => form.setPassword(e.target.value) }),
        h("button", { disabled: form.signingIn }, "Sign in"),
        form.failed && (form.isLockedOut ? "Try again in 5 min." : "Signing in failed.")
    )
}
```
