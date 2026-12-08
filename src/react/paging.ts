import { useCallback, useEffect, useMemo, useState } from "react"
import { useHref, useLocation } from "react-router"
import type { IPagingInfo } from "../core/entities/abstractions/PagingInfo"
import { pageWindow, visibleMaxPages as visibleBudget } from "../core/paging/paging"
import { useLatest } from "./box"
import { toQuery, toSearch } from "./overview"
import { useScreen } from "./screen"

export type PagingIn = {
    /** the owner's paging: `page` and `pageSize`, as a search view's `pagingInfo` holds them */
    pagingInfo: IPagingInfo
    /** how many items there are in all */
    count: number
    /** the button budget on a viewport from the sm breakpoint up; half of it (rounded up) below. 9 when left out */
    maxPages?: number
    /** the page size when `pagingInfo.pageSize` is not a number; `DEFAULT_PAGESIZE` (10) when left out */
    defaultPageSize?: number
    /** `handleChangePage`: the owner's new paging info, `pagingInfo` with the chosen page */
    onChange?(pagingInfo: IPagingInfo): void
}
export type PagingOut = {
    page: number
    totalPages: number
    /** how many page buttons show: the budget, or fewer when there are fewer pages */
    totalVisiblePages: number
    firstPage: number
    lastPage: number
    /** the page numbers the buttons show, around `page` */
    pages: Array<number>
    /** the effective button budget — half of `maxPages` below the sm breakpoint */
    visibleMaxPages: number
    /**
     * the current location's href on page `p`: the rest of the query stays, page 1 drops `page`, and the hash goes, as
     * vue-router's `pagedRoute` does. The query is written as `URLSearchParams` writes it: a bare `?flag` comes back as
     * `flag=`, and `/` as `%2F`, which decode to the same query.
     */
    pagedHref(p: number): string
    /** hands the owner `pagingInfo` with page `p` through `onChange` */
    handleChangePage(p: number): void
}

/**
 * A paging control's numbers: the page buttons around the current page, within a budget that halves on a phone and
 * follows the viewport, each page's href on the current location, and the handler that hands the owner the chosen
 * page. Reads React Router's location, so it renders inside a router.
 */
export function usePaging({ pagingInfo, count, maxPages = 9, defaultPageSize, onChange }: PagingIn): PagingOut {
    const latest = useLatest({ pagingInfo, onChange })
    const { screen } = useScreen()
    const visibleMaxPages = visibleBudget(maxPages, screen)
    const { page, totalPages, totalVisiblePages, firstPage, lastPage, pages } = pageWindow({
        page: pagingInfo.page,
        pageSize: pagingInfo.pageSize,
        count,
        maxPages: visibleMaxPages,
        defaultPageSize,
    })

    // the path on the current location, the router's basename (or a hash router's #) included; the query is the page's
    const { pathname, search } = useLocation()
    const path = useHref({ pathname })
    const pagedHref = useCallback(
        (p: number) => {
            // as vue-router's pagedRoute: the page takes its old place in the query, and page 1 drops it
            const query: Record<string, string | Array<string>> = { ...toQuery(search), page: String(p) }
            if (p <= 1) delete query.page
            return path + toSearch(query)
        },
        [path, search]
    )

    // one identity; a click after unmount hands nothing on, as Vue drops a detached component's emits. It tracks the
    // unmount rather than the mount, so a call from a child's effect, which runs before this one, is passed on
    const [unmounted] = useState(() => ({ current: false }))
    useEffect(() => {
        unmounted.current = false
        return () => void (unmounted.current = true)
    }, [unmounted])
    const [handleChangePage] = useState(() => (p: number) => {
        if (unmounted.current) return
        const { pagingInfo, onChange } = latest.current
        onChange?.({ ...pagingInfo, page: p })
    })

    return useMemo(
        () => ({ page, totalPages, totalVisiblePages, firstPage, lastPage, pages, visibleMaxPages, pagedHref, handleChangePage }),
        // `pages` is a new array each render: its numbers are what decide
        [page, totalPages, totalVisiblePages, firstPage, lastPage, pages.join(), visibleMaxPages, pagedHref, handleChangePage]
    )
}
