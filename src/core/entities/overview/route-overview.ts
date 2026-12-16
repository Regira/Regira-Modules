import type { Box } from "../../box"
import { stringifyDate } from "../../../utilities/datetime-utility"
import { parseQueryParams, cleanQueryParams } from "../utilities/query"
import { DEFAULT_PAGESIZE, type IPagingInfo, type ISearchObject } from "../abstractions"

export type RouteQuery = Record<string, unknown>
/** what the overview needs of a route: which page it is, and its full path */
export type RouteState = { name?: unknown; fullPath: string }

export type RouteOverviewInput<SO extends ISearchObject = ISearchObject> = {
    pagingInfo: Box<IPagingInfo>
    searchObject: Box<SO>
    /**
     * the page size of a URL that names none; left out, the page size `pagingInfo` started with, so a view made with
     * `defaultPageSize: 0` (every row) keeps it
     */
    defaultPageSize?: number
    handler(): Promise<void>
    /** the current route's query */
    query(): RouteQuery
    /** goes to the current page with this query */
    navigate(query: RouteQuery): void
}
export type RouteOverview = {
    updateOverviewRoute(resetPaging?: boolean): void
    routeSearchHandler(): Promise<void>
    /** the first search, when the view mounts: a query without search parameters keeps the search object's defaults */
    load(): Promise<void>
}

// A router coerces a query value with String(), which turns a Date into Date.prototype.toString() — a value the
// API's DateTime binder rejects. Serialize it the way the request's own query string does (http/query.ts).
export const toRouteValue = (value: unknown): unknown =>
    value instanceof Date ? stringifyDate(value) : Array.isArray(value) ? value.map(toRouteValue) : value

type QueryKind = "number" | "boolean"
type QueryShape = { array: boolean; item?: QueryKind }

const kindOf = (value: unknown): QueryKind | undefined => (typeof value === "number" ? "number" : typeof value === "boolean" ? "boolean" : undefined)
const shapeOf = (value: unknown): QueryShape | undefined => {
    if (Array.isArray(value)) return { array: true, item: value.map(kindOf).find((kind) => kind != null) }
    const item = kindOf(value)
    return item == null ? undefined : { array: false, item }
}
const fromQueryValue = (value: unknown, kind?: QueryKind): unknown => {
    if (typeof value !== "string") return value
    if (kind === "number") return value.trim() !== "" && !isNaN(Number(value)) ? Number(value) : value
    if (kind === "boolean") return value === "true" ? true : value === "false" ? false : value
    return value
}

/**
 * A search object read from a query, typed after the values the search object held (`templates`, the first that
 * tells): a key that held an array comes back as an array, also for one value; a number or a boolean, and the items of
 * an array that held one, come back as that type. A key none of them tells about keeps the query's string(s).
 */
function typeQueryValues(searchObject: Record<string, unknown>, ...templates: Array<object | undefined>): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(searchObject).map(([key, value]) => {
            const shapes = templates.map((template) => shapeOf((template as Record<string, unknown> | undefined)?.[key]))
            const shape = shapes.find((s) => s != null)
            if (shape == null || value == null) return [key, value]
            const item = shape.item ?? shapes.find((s) => s?.item != null)?.item
            if (shape.array) return [key, (Array.isArray(value) ? value : [value]).map((v) => fromQueryValue(v, item))]
            return [key, Array.isArray(value) ? value : fromQueryValue(value, item)]
        })
    )
}

/**
 * A navigation the overview searches again for: the same page with another query. A hash-only change (a tab
 * selection) is not one — the query did not move, and re-reading it would drop the search object's defaults.
 */
export function isNewQuery(next: RouteState, previous: RouteState): boolean {
    const withoutHash = (fullPath: string) => fullPath.split("#")[0]
    return next.name === previous.name && withoutHash(next.fullPath) !== withoutHash(previous.fullPath)
}

export function createRouteOverview<SO extends ISearchObject = ISearchObject>({
    pagingInfo,
    searchObject,
    defaultPageSize,
    handler,
    query,
    navigate,
}: RouteOverviewInput<SO>): RouteOverview {
    // the search object the view started with: the types a query value is read back as, also for a key a later
    // search object no longer holds
    const initial = searchObject.value
    const pageSizeOfUrlWithout = defaultPageSize ?? pagingInfo.value?.pageSize ?? DEFAULT_PAGESIZE
    function updateOverviewRoute(resetPaging = false): void {
        if (resetPaging && pagingInfo != null) {
            pagingInfo.value = {
                ...pagingInfo?.value,
                page: 1,
            }
        }

        // remove empty parameters (null/undefined) from query
        navigate(
            cleanQueryParams(
                Object.fromEntries(
                    Object.entries({
                        ...query(), // values that should be removed should explicitly be overwritten by <<null|undefined>> in searchObject
                        ...searchObject.value,
                        ...(pagingInfo.value ?? {}),
                    }).map(([key, value]) => [key, toRouteValue(value)])
                ),
                pageSizeOfUrlWithout
            )
        )
    }

    // `keepInitial`: a query that carries no search parameters leaves the search object as the view created it, so
    // the defaults it was given apply. Only the first search does this — later, an empty query means the user
    // cleared the filters.
    async function applyRoute(keepInitial: boolean): Promise<void> {
        const { searchObject: so, pagingInfo: pi } = parseQueryParams(query())
        if (!pi.page) {
            pi.page = 1
        }
        if (pi.pageSize == null || isNaN(pi.pageSize)) {
            pi.pageSize = pageSizeOfUrlWithout
        }
        if (searchObject.value != null && !(keepInitial && Object.keys(so).length === 0)) {
            searchObject.value = typeQueryValues(so, searchObject.value, initial) as SO
        }
        if (pagingInfo.value != null) {
            pagingInfo.value = pi
        }
        await handler()
    }

    return {
        updateOverviewRoute,
        routeSearchHandler: () => applyRoute(false),
        load: () => applyRoute(true),
    }
}
