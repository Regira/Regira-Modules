import { useEffect, useMemo, useRef } from "react"
import { useLocation, useMatches, useNavigate } from "react-router"
import type { Box } from "../core/box"
import type { FeedbackSink, FeedbackState } from "../core/feedback/feedback"
import type { IEntity, IPagingInfo, ISearchObject, SaveResult } from "../core/entities/abstractions"
import { createOverviewCore } from "../core/entities/overview/overview-core"
import { createSearchView } from "../core/entities/overview/search-view"
import { createListView } from "../core/entities/overview/list-view"
import { createRouteOverview, isNewQuery, type RouteQuery, type RouteState } from "../core/entities/overview/route-overview"
import type { ListView, ListViewInput, OverviewCore, OverviewCoreInput, SearchView, SearchViewInput } from "../core/entities/overview/types"
import { useActive, useController, useLatest } from "./box"
import { feedbackView, type FeedbackView } from "./feedback"
import { pageOf } from "./route"

type Input<I> = Omit<I, "box" | "feedback" | "active">

export type OverviewCoreIn<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = Input<
    OverviewCoreInput<T, SO>
> & {
    /** where the view reports; a feedback of its own when left out */
    feedback?: F
}
export type OverviewCoreOut<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = {
    searchObject: SO
    setSearchObject(value: SO): void
    pagingInfo: IPagingInfo
    setPagingInfo(value: IPagingInfo): void
    items: Array<T> | undefined
    itemsCount: number | undefined
    isLoading: boolean
    feedback: F

    /** saves on the server only (`undefined` when it failed): pass the result to `handleSave` to show it */
    applySave(item: T): Promise<SaveResult<T> | undefined>
    /** deletes on the server only, `false` when refused: `if (await applyRemove(item)) handleRemove(item)` */
    applyRemove(item: T): Promise<boolean>
    /** puts a saved row in `items`: replaces it by `$id`, or appends a new one and raises `itemsCount` */
    handleSave(result: SaveResult<T>): void
    handleRemove(item: T): void
    resetPage(): void
    /** the controller itself: its boxes are what {@link useRouteOverview} binds the URL to */
    controller: OverviewCore<T, SO, FeedbackSink>
}

export type ListViewIn<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = Input<
    ListViewInput<T, SO>
> & { feedback?: F }
export type ListViewOut<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = OverviewCoreOut<
    T,
    SO,
    F
> & {
    listHandler(): Promise<void>
    debouncedListHandler(): Promise<void>
    controller: ListView<T, SO, FeedbackSink>
}

export type SearchViewIn<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = Input<
    SearchViewInput<T, SO>
> & { feedback?: F }
export type SearchViewOut<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView> = OverviewCoreOut<
    T,
    SO,
    F
> & {
    /**
     * with `append`: without `resetPaging` it fetches every page on screen again, one request per page, so a refresh
     * keeps the list's length and place; `searchHandler(true)` starts the list over at one page, as a changed filter
     * needs (`useRouteOverview({ ...view.controller, handler: () => view.searchHandler(true) })`)
     */
    searchHandler(resetPaging?: boolean): Promise<void>
    debouncedSearchHandler(resetPaging?: boolean): Promise<void>
    /** `append` only: adds the server's next page below the rows on screen */
    loadMore(): Promise<void>
    /** `append` only: the server has rows past the pages fetched so far */
    hasMore: boolean
    controller: SearchView<T, SO, FeedbackSink>
}

/** the controller's state as it is now; the feedback is the caller's when they passed one */
function overviewOut<T extends IEntity, SO extends ISearchObject, F extends FeedbackSink>(
    controller: OverviewCore<T, SO, FeedbackSink>,
    feedback: F | undefined
): OverviewCoreOut<T, SO, F> {
    return {
        searchObject: controller.searchObject.value,
        setSearchObject: (value) => void (controller.searchObject.value = value),
        pagingInfo: controller.pagingInfo.value,
        setPagingInfo: (value) => void (controller.pagingInfo.value = value),
        items: controller.items.value,
        itemsCount: controller.itemsCount.value,
        isLoading: controller.isLoading.value,
        feedback: feedback ?? (feedbackView(controller.feedback as FeedbackState) as unknown as F),
        applySave: controller.applySave,
        applyRemove: controller.applyRemove,
        handleSave: controller.handleSave,
        handleRemove: controller.handleRemove,
        resetPage: controller.resetPage,
        controller,
    }
}

/**
 * The state and the writes an overview shares, without a fetch of its own. It fetches nothing on mount: the view does
 * that, or {@link useRouteOverview} does.
 */
export function useOverviewCore<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView>(
    input: OverviewCoreIn<T, SO, F>
): OverviewCoreOut<T, SO, F> {
    const active = useActive()
    const [controller, version] = useController((box) => createOverviewCore<T, SO, FeedbackSink>({ ...input, box, active }))
    return useMemo(() => overviewOut(controller, input.feedback), [controller, version, input.feedback])
}

/**
 * a paged search over the service; it fetches nothing on mount: the view starts the first search, or
 * {@link useRouteOverview} does
 */
export function useSearchView<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView>(
    input: SearchViewIn<T, SO, F>
): SearchViewOut<T, SO, F> {
    const active = useActive()
    const [controller, version] = useController((box) => createSearchView<T, SO, FeedbackSink>({ ...input, box, active }))
    return useMemo(
        () => ({
            ...overviewOut<T, SO, F>(controller, input.feedback),
            searchHandler: controller.searchHandler,
            debouncedSearchHandler: controller.debouncedSearchHandler,
            loadMore: controller.loadMore,
            hasMore: controller.hasMore(),
            controller,
        }),
        [controller, version, input.feedback]
    )
}

/**
 * one page of the list over the service (page 1, `defaultPageSize` or 10 rows, and every row with `defaultPageSize: 0`;
 * a `pageSize` in the search object is overwritten by the paging). It fetches nothing on mount: the view starts the
 * first fetch, or {@link useRouteOverview} does
 */
export function useListView<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackView>(
    input: ListViewIn<T, SO, F>
): ListViewOut<T, SO, F> {
    const active = useActive()
    const [controller, version] = useController((box) => createListView<T, SO, FeedbackSink>({ ...input, box, active }))
    return useMemo(
        () => ({
            ...overviewOut<T, SO, F>(controller, input.feedback),
            listHandler: controller.listHandler,
            debouncedListHandler: controller.debouncedListHandler,
            controller,
        }),
        [controller, version, input.feedback]
    )
}

export type RouteOverviewIn<SO extends ISearchObject = ISearchObject> = {
    /** the boxes the URL is bound to: a search view's own, `useRouteOverview({ ...view.controller, handler })` */
    pagingInfo: Box<IPagingInfo>
    searchObject: Box<SO>
    /** the page size of a URL that names none; left out, the page size `pagingInfo` started with */
    defaultPageSize?: number
    /** the search; it runs on mount and after each navigation to another query on this page */
    handler(): Promise<void>
}
export type RouteOverviewOut = {
    /** writes the search object and the paging into the URL, which runs the search */
    updateOverviewRoute(resetPaging?: boolean): void
    routeSearchHandler(): Promise<void>
}

/** the query string of `search` as a router's query: a repeated key as an array of its values */
export function toQuery(search: string): RouteQuery {
    const query: Record<string, string | Array<string>> = {}
    for (const [key, value] of new URLSearchParams(search)) {
        const current = query[key]
        query[key] = current == null ? value : [current, value].flat()
    }
    return query
}
/** a router's query as a query string, `?`-prefixed when it has any parameter */
export function toSearch(query: RouteQuery): string {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
        for (const item of [value].flat()) if (item != null) params.append(key, String(item))
    }
    const search = params.toString()
    return search ? `?${search}` : ""
}

/**
 * The search in the URL: the first search reads the query on mount, `updateOverviewRoute` writes the search object
 * and paging into it, and a navigation to another query on the same page (Back included) searches again. A hash-only
 * change, such as a tab, does not. Needs React Router's data router.
 */
export function useRouteOverview<SO extends ISearchObject = ISearchObject>({
    pagingInfo,
    searchObject,
    defaultPageSize,
    handler,
}: RouteOverviewIn<SO>): RouteOverviewOut {
    const location = useLocation()
    const navigate = useNavigate()
    const page = pageOf(useMatches())
    const route = useLatest({ location, navigate, handler })
    const [overview] = useController(() =>
        createRouteOverview<SO>({
            pagingInfo,
            searchObject,
            defaultPageSize,
            handler: () => route.current.handler(),
            query: () => toQuery(route.current.location.search),
            navigate: (query) => {
                const { location, navigate } = route.current
                void navigate({ pathname: location.pathname, search: toSearch(query), hash: location.hash })
            },
        })
    )

    // the route this effect saw last: a ref survives StrictMode's second run of the effect, so a mount searches once
    const previous = useRef<RouteState>(undefined)
    const fullPath = location.pathname + location.search + location.hash
    useEffect(() => {
        const current = { name: page, fullPath }
        const last = previous.current
        previous.current = current
        if (last == null) void overview.load()
        else if (isNewQuery(current, last)) void overview.routeSearchHandler()
    }, [overview, page, fullPath])

    return useMemo(() => ({ updateOverviewRoute: overview.updateOverviewRoute, routeSearchHandler: overview.routeSearchHandler }), [overview])
}
