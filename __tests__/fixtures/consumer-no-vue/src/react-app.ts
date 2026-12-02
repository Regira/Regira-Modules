// A React app over the hooks, still without Vue: a hand-written overview and form, routed by a data router. No JSX,
// so the fixture needs no React plugin; it is type-checked with skipLibCheck off like the rest.
import { createElement as h } from "react"
import { createRoot } from "react-dom/client"
import { createBrowserRouter, Link } from "react-router"
import {
    createRegira,
    RegiraProvider,
    entityRoutes,
    useAuth,
    useSearchView,
    useRouteOverview,
    useDetails,
    useForm,
    useOnAuthenticated,
    useNavigateByName,
    FormStates,
    type SearchViewOut,
} from "@regira/modules/react"
import { EntityBase, EntityServiceBase, initAxios, MemoryTokenManager, type IConfig, type IEntity } from "@regira/modules/core"

class Product extends EntityBase implements IEntity {
    id = 0
    title = ""
    get $id() {
        return this.id
    }
    get $title() {
        return this.title
    }
}
const config: IConfig = { key: "Product", routePrefix: "products", api: "product", defaultPageSize: 20 } as IConfig
const axios = initAxios({ api: "https://example.test/api/" })
class ProductService extends EntityServiceBase<Product> {
    constructor() {
        super(axios, config)
    }
    toEntity(item: object): Product {
        return Object.assign(new Product(), item)
    }
}
const service = new ProductService()

function Overview() {
    const view: SearchViewOut<Product> = useSearchView<Product>({ service, searchObject: {}, defaultPageSize: config.defaultPageSize })
    const { updateOverviewRoute } = useRouteOverview({ ...view.controller, handler: () => view.searchHandler() })
    const navigateByName = useNavigateByName()
    return h(
        "section",
        null,
        h("input", {
            value: view.searchObject.q ?? "",
            onChange: (e: { target: { value: string } }) => view.setSearchObject({ ...view.searchObject, q: e.target.value }),
        }),
        h("button", { onClick: () => updateOverviewRoute(true), disabled: view.isLoading }, "Search"),
        h("button", { onClick: () => navigateByName({ name: "ProductForm", params: { id: "new" } }) }, "New"),
        h(
            "ul",
            null,
            (view.items ?? []).map((item) => h("li", { key: item.$id }, h(Link, { to: `/products/${item.$id}` }, item.$title)))
        ),
        view.feedback.message
    )
}

function Form() {
    const details = useDetails(service)
    if (!details.item) return h("p", null, details.isLoading ? "Loading" : details.feedback.message)
    return h(ProductForm, { item: details.item, onSaved: details.setItem })
}
function ProductForm({ item, onSaved }: { item: Product; onSaved(item: Product | undefined): void }) {
    const { isAuthenticated } = useAuth()
    const form = useForm({
        service,
        value: item,
        readonly: !isAuthenticated,
        onChange: onSaved,
        onChangeState: (state) => state === FormStates.saved && console.info("saved"),
    })
    return h(
        "form",
        { onSubmit: (e: { preventDefault(): void }) => (e.preventDefault(), void form.handleSubmit()) },
        h("input", {
            value: form.item.title,
            onChange: (e: { target: { value: string } }) => form.update((product) => (product.title = e.target.value)),
        }),
        h("button", { disabled: form.feedback.isPending }, "Save"),
        form.failure?.status === 409 ? "Someone else saved it first" : form.feedback.message
    )
}

function Shell() {
    useOnAuthenticated(() => console.info("signed in"))
    return null
}

const router = createBrowserRouter([
    ...entityRoutes(config, { Overview, Form }),
    { path: "/", Component: Shell },
    { path: "/forbidden", Component: () => h("p", null, "Forbidden"), handle: { name: "forbidden", allowAnonymous: true } },
])
const regira = createRegira({
    router,
    lang: { defaultLang: "en", messages: { Saved: { en: "Saved" } } },
    auth: { axios, tokenManager: new MemoryTokenManager(undefined) },
})
void regira.start()

const root = document.createElement("div")
document.body.append(root)
createRoot(root).render(h(RegiraProvider, { regira }))
