export enum NavTypes {
    dashboard = "Dashboard",
    navbar = "Navbar",
}

// index signature is intentionally `any` so apps can add & read arbitrary extra config fields without casts
export interface IConfig extends Record<string, any> {
    name?: string
    key: string
    requires?: Array<string>
    isComplex?: boolean
    /**
     * whether the signed-in user may create, edit and delete this entity — while it answers false the scaffolded
     * Overview has no "New" button and read-only rows, and Details a read-only form; absent, everyone may. It hides
     * buttons only: the API stays the one place writes are authorized
     */
    canWrite?: () => boolean

    /** the slice's URL path, without the leading "/": one segment ("products") or several ("admin/products") */
    routePrefix: string
    /**
     * sent on list/search/searchUnion only, under the search object, which wins per key (`{ ...baseQueryParams, ...so }`):
     * a filter the client must not lift belongs on the API; details() needs none: the API's Details loads every
     * registered include
     */
    baseQueryParams?: Record<string, unknown>
    initialQuery?: Record<string, unknown>

    overviewTitle?: string
    detailsTitle?: string
    description?: string
    icon?: string

    /**
     * rows per page for the service and the overviews; required, and DEFAULT_PAGESIZE (10) is the usual value. `0` asks
     * for every row (the API still caps a request at its MaxPageSize)
     */
    defaultPageSize: number

    api: string
    /**
     * the per-operation URLs; one left unset resolves off `api` when the service is made. The service keeps what it
     * resolved to itself: this object stays as the app wrote it
     */
    detailsUrl?: string
    listUrl?: string
    /**
     * the counted search endpoint `search()` and `searchUnion()` call; defaults to `api + "/search"`, which every Regira
     * entity controller and mapped entity endpoint group serves. Set it only for another route — `searchUrl: api` for a
     * server without `/search` (then `search()` gets no `count`, and paging stops after the first page)
     */
    searchUrl?: string
    saveUrl?: string
    deleteUrl?: string
}
