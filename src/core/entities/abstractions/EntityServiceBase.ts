import type { AxiosInstance } from "axios"
import { type IEntity, isNewEntity } from "./IEntity"
import type { IConfig } from "./IConfig"
import type { HttpClient } from "../../http/client"
import { createQueryString } from "../../http/query"
import { cleanQueryParams } from "../utilities/query"
import { DEFAULT_PAGESIZE, type IPagingInfo } from "./PagingInfo"
import type { ISortByInfo } from "./SortByInfo"
import type { IEntityService } from "./IEntityService"
import type { DetailsResult, ListResult, SearchResult, SaveResult, SavedResult, DeleteResult } from "./IEntityService"
import type { ISearchObject } from "./ISearchObject"

type HasDefaultPageSize = { defaultPageSize: number }

const isMarkedDeleted = (row: unknown): boolean => row != null && typeof row === "object" && (row as { _deleted?: unknown })._deleted === true
const isRow = (value: unknown): value is object => value != null && typeof value === "object" && !Array.isArray(value)
const copyOf = <V extends object>(value: V): V => Object.assign(Object.create(Object.getPrototypeOf(value)), value) as V

/**
 * `value` without the rows marked `_deleted`: each array property leaves out its objects whose `_deleted` is `true`, at
 * every depth reached through such arrays (a kept row's own arrays too). What loses a row is copied, with its
 * prototype, so the model a form edits keeps its marks; what loses none is handed back as it is.
 */
function withoutDeletedRows<V extends object>(value: V, seen = new WeakMap<object, object>()): V {
    // a row reached again gets what its first visit made of it, so a row shared by two arrays is filtered in both
    if (seen.has(value)) return seen.get(value) as V
    seen.set(value, value)
    let copy: V | undefined
    for (const [key, field] of Object.entries(value)) {
        if (!Array.isArray(field)) continue
        let changed = false
        const kept: Array<unknown> = []
        for (const row of field) {
            if (isMarkedDeleted(row)) {
                changed = true
                continue
            }
            const next = isRow(row) ? withoutDeletedRows(row, seen) : row
            changed ||= next !== row
            kept.push(next)
        }
        if (!changed) continue
        copy ??= copyOf(value)
        ;(copy as Record<string, unknown>)[key] = kept
    }
    seen.set(value, copy ?? value)
    return copy ?? value
}

export abstract class EntityServiceBase<T extends IEntity> implements IEntityService<T>, HasDefaultPageSize {
    defaultPageSize = DEFAULT_PAGESIZE
    /** what the constructor was given, typed as the axios instance `initAxios` returns: a subclass may use all of it */
    protected axios: AxiosInstance
    constructor(
        axios: HttpClient,
        protected config: IConfig
    ) {
        if (axios == null) {
            throw new Error(
                `EntityServiceBase ("${config?.key ?? "unknown entity"}") was constructed without an axios instance. ` +
                    `Register the shared axios in the IoC container so services can resolve it: ` +
                    `app.use(servicesPlugin, { configure: (sp) => sp.add("axios", () => initAxios({ api })) }).`
            )
        }
        this.axios = axios as AxiosInstance
        // The per-operation URLs left unset resolve off config.api: search to the counted `{api}/search` endpoint every
        // Regira entity controller serves, the others to `api` itself. They are this service's own, so they go on an
        // object that inherits from the config rather than into it: the config a slice shares with its store, views and
        // routes stays as the app wrote it, and a later change to a field the app set still reaches here.
        const resolved = Object.create(config) as IConfig
        const api = config.api
        if (api) {
            resolved.detailsUrl ??= api
            resolved.listUrl ??= api
            resolved.searchUrl ??= `${api.replace(/\/+$/, "")}/search`
            resolved.saveUrl ??= api
            resolved.deleteUrl ??= api
        }
        this.config = resolved
        this.defaultPageSize = config.defaultPageSize ?? DEFAULT_PAGESIZE
    }

    /** Returns the URL or throws a clear error instead of issuing a request to `undefined`. */
    private requireUrl(url: string | undefined, field: string): string {
        if (url == null || url === "") {
            throw new Error(
                `EntityServiceBase ("${this.config.key ?? "unknown entity"}"): config.${field} could not be resolved ` +
                    `(config.api is also unset). Set config.api so the request URL can be built.`
            )
        }
        return url
    }

    /** Returns the item's `$id` or throws instead of building a `/undefined` URL. */
    private requireId(item: T, op: string): string | number {
        const id = item.$id
        if (id == null || id === "") {
            throw new Error(
                `EntityServiceBase ("${this.config.key ?? "unknown entity"}"): cannot ${op} — $id is ${String(id)}. ` +
                    `$id/$title are prototype getters; spreading a model ({ ...item }) drops them. ` +
                    `Mutate the instance in place (item.prop = …) instead of spreading before ${op}.`
            )
        }
        return id
    }

    /**
     * `GET /{id}`. The server 404s on an archived row, so pass `{ archived: ArchivedFilter.included }`
     * to resolve one (the only way to open it in a form and restore it).
     */
    public async details(id: string | number, so?: ISearchObject): Promise<T | undefined> {
        const url = `${this.requireUrl(this.config.detailsUrl, "detailsUrl")}/${id}`
        const queryString = createQueryString(cleanQueryParams({ ...(so || {}) })).toString()
        const response = await this.axios.get<DetailsResult<T>>(queryString ? `${url}?${queryString}` : url)
        if (response?.status == 200) {
            const {
                data: { item },
            } = response
            return this.processItem(item)
        }
        throw response
    }
    /**
     * `GET {listUrl}` — uncounted rows. Paging and sorting ride **this argument**, flat, not the
     * `SearchObject` class: `list({ ...so, pageSize: 0, sortBy: ["TitleDesc"] })`. `ISearchObject` extends
     * `Record<string, any>`, so any other key reaches the query string too (arrays as repeated keys).
     */
    public async list(so?: ISearchObject & IPagingInfo & Partial<ISortByInfo>): Promise<Array<T>> {
        const { items } = await this.fetchItems<ListResult<T>>(this.requireUrl(this.config.listUrl, "listUrl"), so)

        return items.map((item) => this.processItem(item)!)
    }
    /**
     * `GET {searchUrl}` — rows **plus `count`**, on simple and complex entities alike. Paging and sorting
     * ride this argument, flat: `search({ ...so, pageSize: 25, page: 2, sortBy: ["Created"] })`.
     */
    public async search(so?: ISearchObject & IPagingInfo & Partial<ISortByInfo>): Promise<SearchResult<T>> {
        const { items, count } = await this.fetchItems<SearchResult<T>>(this.requireUrl(this.config.searchUrl, "searchUrl"), so)

        return {
            items: items.map((item) => this.processItem(item)!),
            count,
        }
    }
    public async searchUnion(searchObjects: Array<ISearchObject>, extra?: IPagingInfo | ISortByInfo): Promise<SearchResult<T>> {
        const queryParams = {
            ...(this.config.baseQueryParams || {}),
            ...(extra || {}),
        }
        const queryString = createQueryString(cleanQueryParams(queryParams, this.defaultPageSize))
        const url = `${this.requireUrl(this.config.searchUrl, "searchUrl")}?${queryString}`
        const {
            data: result,
            //  status,
        } = await this.axios.post<SearchResult<T>>(url, searchObjects)
        return result
    }

    async save(item: T): Promise<SaveResult<T>> {
        const isNew = isNewEntity(item.$id)
        const saved = isNew ? await this.insert(item) : await this.update(item)
        return { saved: this.processItem(saved)!, isNew }
    }
    /**
     * `PATCH /{id}` with a JSON merge patch (RFC 7386): only the fields in `changes` change, and `null` clears one —
     * a status toggle without sending the whole row. The server merges them onto the stored row, validates the
     * result as it validates a save, and answers the saved row. Field names are the JSON names of the input DTO;
     * an owned collection left out stays as it is.
     */
    async patch(id: string | number, changes: Record<string, unknown>): Promise<T | undefined> {
        if (id == null || id === "" || isNewEntity(id)) {
            throw new Error(`EntityServiceBase ("${this.config.key ?? "unknown entity"}"): cannot patch — the row has no id yet. Save it first.`)
        }
        const url = `${this.requireUrl(this.config.saveUrl, "saveUrl")}/${id}`
        const response = await this.axios.patch<SavedResult<T>>(url, changes, { headers: { "Content-Type": "application/merge-patch+json" } })
        return this.processItem(response.data.item)
    }
    async remove(item: T): Promise<void> {
        const url = `${this.requireUrl(this.config.deleteUrl, "deleteUrl")}/${this.requireId(item, "delete")}`
        await this.axios.delete<DeleteResult<T>>(url).then((r) => r.data)
    }

    async update(item: T) {
        const url = `${this.requireUrl(this.config.saveUrl, "saveUrl")}/${this.requireId(item, "update")}`
        const prepared = this.forSave(item)
        const response = (await this.axios.put<SavedResult<T>>(url, prepared)) as any
        // an app's own interceptor may answer a refused request with the error instead of rejecting
        if (response instanceof Error) {
            throw response
        }
        const { item: saved } = await response.data
        return this.processItem(saved)
    }

    async insert(item: T) {
        const url = this.requireUrl(this.config.saveUrl, "saveUrl")
        const prepared = this.forSave(item)
        // The server mints the key, so an unsaved sentinel is dropped from the payload rather than posted.
        // `id = 0` is harmless on an int key, but a string/Guid model must initialize `id` to `""`
        // (strictPropertyInitialization), and `""` fails the server's `Guid?` binder with
        // "The JSON value could not be converted to System.Nullable`1[System.Guid]" — a 400 on every
        // create from the SPA. Copied, not deleted in place: the model keeps its own `id` if the post fails.
        const keyed = prepared as T & { id?: number | string }
        const payload = "id" in keyed && isNewEntity(keyed.id) ? (({ id, ...rest }) => rest)(keyed) : prepared
        const response = await this.axios.post<SavedResult<T>>(url, payload)
        // an app's own interceptor may answer a refused request with the error instead of rejecting
        if (response instanceof Error) {
            throw response
        }
        const { item: saved } = response.data
        if ("id" in saved) {
            // quickfix to set id in original item
            Object.defineProperty(item, "id", { value: saved.id, writable: true, configurable: true, enumerable: true })
        }
        return this.processItem(saved)
    }

    protected async fetchItems<TResult extends { items: Array<T> }>(
        api: string,
        so?: ISearchObject & IPagingInfo & Partial<ISortByInfo>
    ): Promise<TResult> {
        const queryParams = {
            ...(this.config.baseQueryParams || {}),
            // only the values the search object holds: a class field declared without a value (`includes?: …`) is an
            // own property holding undefined, and spreading it would erase the base default it means to leave alone
            ...Object.fromEntries(Object.entries(so || {}).filter(([, value]) => value !== undefined)),
        }

        if (!queryParams.pageSize && queryParams.pageSize !== 0) {
            queryParams.pageSize = this.defaultPageSize
        }
        // `archived` is passed through as-is. Left unset it is omitted from the URL and the server hides
        // archived rows, so forcing `excluded` here would only override a deliberate server-side default.

        const queryString = createQueryString(cleanQueryParams(queryParams, this.defaultPageSize))
        const fetchUrl = `${api}?${queryString}`
        const {
            data: result,
            //  status,
        } = await this.axios.get<TResult>(fetchUrl)

        return result
    }

    // abstract to force items to be instances of T
    // https://www.typescriptlang.org/docs/handbook/2/generics.html (not working for generic generics...)
    protected processItem(item: T | undefined): T | undefined {
        if (item == null) {
            return undefined
        }
        const entity = this.toEntity(item)
        if ("created" in item) {
            const itemWithCreated = entity as T & { created: string }
            if (itemWithCreated.created != null) {
                ;(entity as T & { created: Date }).created = new Date(Date.parse(itemWithCreated.created))
            }
        }
        if ("lastModified" in item) {
            const itemWithLastModified = entity as T & { lastModified: string }
            if (itemWithLastModified.lastModified != null) {
                ;(entity as T & { lastModified: Date }).lastModified = new Date(Date.parse(itemWithLastModified.lastModified))
            }
        }
        return entity
    }
    /**
     * What `insert` and `update` send: `copyForSave`'s copy, without the owned rows marked `_deleted` (the API knows no
     * `_deleted`, and a row absent from the payload is deleted), through `prepareItem`. Every array property drops its
     * marked rows, at every depth, before `prepareItem` runs, so an override of it sees only the rows that stay.
     */
    private forSave(item: T): T {
        return this.prepareItem(withoutDeletedRows(this.copyForSave(item)))
    }
    /**
     * The copy `prepareItem` works on. The item is usually the live form model, and a save the server refuses must
     * leave its `_deleted` marks and staged `_` fields in place for the next attempt. Shallow, with the item's
     * prototype: reassigning a collection or deleting a top-level key leaves the item alone.
     */
    protected copyForSave(item: T): T {
        return copyOf(item)
    }
    /**
     * The last step before a save: strips the item's own top-level properties whose key starts with `_` (client-only
     * state). The owned rows marked `_deleted` are already gone, at every depth.
     */
    protected prepareItem(item: T): T {
        // remove all (private) properties starting with '_'
        Object.keys(item).forEach((key) => {
            if (key[0] == "_") {
                delete (item as Record<string, unknown>)[key]
            }
        })
        return item
    }
    protected createInstance<T>(type: { new (): T }): T {
        return new type()
    }

    // an empty item as an instance of T
    async newEntity(values?: Record<string, any>): Promise<T> {
        return this.toEntity(values || {})
    }
    // creates an instance of T from a plain object
    abstract toEntity(item: Object): T
}

export default EntityServiceBase
