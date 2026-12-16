import { DEFAULT_PAGESIZE } from "../entities/abstractions/PagingInfo"
import type { IScreen } from "../screen/screen"

export type PageWindowInput = {
    /** the current page; `1` when left out */
    page?: number
    /** the page size; `defaultPageSize` when it is not a number. `0` is every row: one page */
    pageSize?: number
    /** how many items there are in all */
    count: number
    /** the button budget: how many page buttons the window shows at most */
    maxPages: number
    /** the page size when `pageSize` is not a number (`0`: every row); `DEFAULT_PAGESIZE` (10) when left out */
    defaultPageSize?: number
}
export type PageWindow = {
    page: number
    totalPages: number
    /** how many page buttons show: the budget, or fewer when there are fewer pages */
    totalVisiblePages: number
    firstPage: number
    lastPage: number
    /** the page numbers the buttons show, around `page` and never past `totalPages` */
    pages: Array<number>
}

/**
 * The page buttons a paging control shows: `maxPages` of them at most, centred on `page` while it is not near either
 * end, and none when there are no pages (or `count` is not a number).
 */
export function pageWindow({ page: current, pageSize, count, maxPages, defaultPageSize = DEFAULT_PAGESIZE }: PageWindowInput): PageWindow {
    const parsed = parseInt(pageSize + "")
    const size = isNaN(parsed) ? defaultPageSize : parsed
    const page = current || 1
    // a page size of 0 asks for every row, which is one page (none when there are no rows)
    const totalPages = size > 0 ? Math.ceil(count / size) : Math.min(Math.ceil(count), 1)
    const totalVisiblePages = Math.min(totalPages, maxPages)

    let firstPage = Math.max(page - Math.floor(totalVisiblePages / 2), 1)
    if (firstPage + maxPages > totalPages) {
        firstPage -= firstPage + maxPages - totalPages - 1
    }
    firstPage = Math.max(firstPage, 1)

    const lastPage = Math.min(firstPage + totalVisiblePages, totalPages)
    const pages =
        !isNaN(totalVisiblePages) && totalVisiblePages > 0
            ? Array(totalVisiblePages)
                  .fill(0)
                  .map((_, i) => firstPage + i)
                  .filter((x) => x <= lastPage)
            : []

    return { page, totalPages, totalVisiblePages, firstPage, lastPage, pages }
}

/** the effective button budget: `maxPages`, halved (rounded up) below the sm breakpoint so a phone's row fits */
export function visibleMaxPages(maxPages: number, screen: Pick<IScreen, "isSmall">): number {
    return screen.isSmall ? maxPages : Math.ceil(maxPages / 2)
}
