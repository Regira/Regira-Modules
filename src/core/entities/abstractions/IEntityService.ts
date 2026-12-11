import type { IEntity } from "./IEntity"
import type { IPagingInfo } from "./PagingInfo"
import type { ISearchObject } from "./ISearchObject"
import type { ISortByInfo } from "./SortByInfo"

export type DetailsResult<T> = { item: T; duration?: number }
export type ListResult<T> = { items: Array<T>; duration?: number }
export type SearchResult<T> = { items: Array<T>; count: number; duration?: number }
export type SavedResult<T> = { item: T; isNew: boolean; duration?: number }
/** What save() returns: the API's SavedResult { item } repackaged — saved is the wire's item (insert()/update() return that item alone) */
export type SaveResult<T> = { saved: T; isNew: boolean; affected?: number; duration?: number }
export type DeleteResult<T> = { item: T; affected?: number; duration?: number }

export interface IEntityService<T extends IEntity = IEntity> {
    /** `so` carries extra query params — notably `{ archived: ArchivedFilter.included }` to resolve an archived row */
    details(id: number | string, so?: ISearchObject): Promise<T | undefined>
    /** a positive pageSize is clamped to the server's MaxPageSize (100 under UseDefaults()), without an error: use search() and compare count to detect a short list */
    list(so?: object): Promise<Array<T>>
    search(so?: object): Promise<SearchResult<T>>
    searchUnion(searchObjects: Array<object>, extra?: IPagingInfo | ISortByInfo): Promise<SearchResult<T>>

    save(item: T): Promise<SaveResult<T>>
    /**
     * Changes only the given fields of a stored row — a JSON merge patch — and answers the saved row. Optional, so a
     * service of your own keeps compiling; `EntityServiceBase` implements it, and so does the pooled service a store
     * hands out (`useEntityStore().service.patch`, typed as required there), which writes the saved row into the pool.
     */
    patch?(id: number | string, changes: Record<string, unknown>): Promise<T | undefined>
    remove(item: T): Promise<void>

    toEntity(item: object): T
    newEntity(values?: Record<string, any>): Promise<T>
}
