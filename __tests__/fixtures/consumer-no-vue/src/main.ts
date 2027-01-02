// An app without Vue, using the core the way a plain TypeScript app would; react-app.ts adds a React app over the
// hooks. It is type-checked with skipLibCheck off, so a declaration that reaches for a Vue type fails here.
import {
    EntityBase,
    EntityServiceBase,
    ServiceProvider,
    defaultServiceProvider,
    initAxios,
    createQueryString,
    toFeedbackError,
    fieldMessages,
    setErrorTranslator,
    translate,
    formatDate,
    AuthService,
    MemoryTokenManager,
    type IConfig,
    type IEntity,
    type FeedbackError,
    type HttpClient,
} from "@regira/modules/core"
// the opt-in finished look is plain CSS: an app without Vue imports it the same way
import "@regira/modules/theme.css"
import type { AxiosInstance } from "axios"
import { groupBy } from "@regira/modules/utilities/array-utility"
import "./react-app"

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

const config: IConfig = { key: "product", routePrefix: "products", api: "product" } as IConfig
const axios = initAxios({ api: "https://example.test/api/" })

class ProductService extends EntityServiceBase<Product> {
    constructor() {
        super(axios, config)
    }
    toEntity(item: object): Product {
        return Object.assign(new Product(), item)
    }
}

// a service written against axios' own types: the constructor hands an AxiosInstance up, and `this.axios` has all of it
class AxiosProductService extends EntityServiceBase<Product> {
    constructor(axios: AxiosInstance, config: IConfig) {
        super(axios, config)
    }
    toEntity(item: object): Product {
        return Object.assign(new Product(), item)
    }
    async export(onProgress: (loaded: number) => void): Promise<Blob> {
        const instance: AxiosInstance = this.axios
        const response = await instance.get<Blob>("export", { responseType: "blob", onDownloadProgress: (e) => onProgress(e.loaded) })
        return response.data
    }
}
// and one written against the library's client type
class HttpProductService extends ProductService {
    constructor(protected http: HttpClient = axios) {
        super()
    }
    async count(): Promise<number> {
        const { data } = await this.http.get<{ count: number }>("product/count", { params: { q: "x" } })
        return data.count
    }
}

const services = new ServiceProvider().add(ProductService, () => new ProductService())
defaultServiceProvider.add(ProductService, () => services.get<ProductService>(ProductService) ?? new ProductService())

setErrorTranslator((key) => translate(key, { Required: { en: "Fill this in" } }, "en"))
const error: FeedbackError | undefined = toFeedbackError({ response: { status: 400, data: { errors: { Title: ["Required"] } } } })
const auth = new AuthService(axios, new MemoryTokenManager(undefined))

document.body.textContent = [
    services.get<ProductService>(ProductService) != null,
    fieldMessages(error, "title").join(),
    formatDate(new Date(2026, 0, 2)),
    createQueryString({ q: "x" }).toString(),
    Object.keys(groupBy([new Product()], (p) => p.title)).length,
    auth.options.clientApp ?? "",
    new AxiosProductService(axios, config).defaultPageSize,
    new HttpProductService().defaultPageSize,
].join(" | ")
