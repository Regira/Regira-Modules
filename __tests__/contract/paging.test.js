import { describe, test, expect, afterEach } from "vitest"
import { pageWindow, visibleMaxPages } from "../../src/core/paging/paging"
import { windowSizeSource } from "../../src/core/screen/screen"
import { runOn } from "./drivers"

// A paging control shows a window of page buttons around the current page, within a budget that halves below the sm
// breakpoint, and hands its owner the paging info with the page a button chose.

/** the viewport at `width`: what the shared source's debounced resize listener assigns */
function viewport(width) {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true, writable: true })
    windowSizeSource().set([width, window.innerHeight])
}
afterEach(() => viewport(1024))

describe("pageWindow", () => {
    const window = (input) => pageWindow({ page: 1, pageSize: 10, count: 200, maxPages: 9, ...input })

    test("centres the window on the current page", () => {
        expect(window({ page: 10 })).toEqual({
            page: 10,
            totalPages: 20,
            totalVisiblePages: 9,
            firstPage: 6,
            lastPage: 15,
            pages: [6, 7, 8, 9, 10, 11, 12, 13, 14],
        })
    })

    test("near either end the window stays full and inside the pages", () => {
        expect(window({ page: 2 }).pages).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
        expect(window({ page: 20 }).pages).toEqual([12, 13, 14, 15, 16, 17, 18, 19, 20])
        expect(window({ page: 19, maxPages: 4 }).pages).toEqual([17, 18, 19, 20])
    })

    test("never shows more pages than exist", () => {
        expect(window({ count: 25 })).toMatchObject({ totalPages: 3, totalVisiblePages: 3, pages: [1, 2, 3] })
        expect(window({ count: 0 })).toMatchObject({ totalPages: 0, totalVisiblePages: 0, pages: [] })
        expect(window({ count: NaN }).pages).toEqual([])
    })

    test("a page size that is not a number falls back to the default page size", () => {
        expect(window({ pageSize: undefined, count: 25 }).totalPages).toBe(3)
        expect(window({ pageSize: "many", count: 25 }).totalPages).toBe(3)
        expect(window({ pageSize: undefined, count: 25, defaultPageSize: 5 }).totalPages).toBe(5)
        expect(window({ pageSize: "5", count: 25 }).totalPages).toBe(5)
    })

    test("a page size of 0 is every row: one page, and none without rows", () => {
        expect(window({ pageSize: 0, count: 25 })).toMatchObject({ totalPages: 1, totalVisiblePages: 1, pages: [1] })
        expect(window({ pageSize: "0", count: 25 }).totalPages).toBe(1)
        expect(window({ pageSize: 0, count: 0 })).toMatchObject({ totalPages: 0, pages: [] })
        expect(window({ pageSize: undefined, count: 25, defaultPageSize: 0 }).totalPages).toBe(1)
    })

    test("no page is the first page", () => {
        expect(window({ page: undefined }).page).toBe(1)
        expect(window({ page: 0 }).pages[0]).toBe(1)
    })
})

describe("visibleMaxPages", () => {
    test("the budget from the sm breakpoint up, half of it (rounded up) below", () => {
        expect(visibleMaxPages(9, { isSmall: true })).toBe(9)
        expect(visibleMaxPages(9, { isSmall: false })).toBe(5)
        expect(visibleMaxPages(8, { isSmall: false })).toBe(4)
    })
})

runOn(["core", "vue", "react"], "paging", (driver) => {
    test("a wide viewport shows the whole budget", async () => {
        viewport(768)
        const { view } = await driver.paging({ pagingInfo: { page: 1, pageSize: 10 }, count: 200 })

        expect(view.read("visibleMaxPages")).toBe(9)
        expect(view.read("pages")).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    })

    test("below the sm breakpoint the budget halves", async () => {
        viewport(320)
        const { view } = await driver.paging({ pagingInfo: { page: 1, pageSize: 10 }, count: 200 })

        expect(view.read("visibleMaxPages")).toBe(5)
        expect(view.read("pages")).toEqual([1, 2, 3, 4, 5])
    })

    test("never shows more pages than exist", async () => {
        const few = await driver.paging({ pagingInfo: { page: 1, pageSize: 10 }, count: 25 })
        const none = await driver.paging({ pagingInfo: { page: 1, pageSize: 10 }, count: 0 })

        expect(few.view.read("pages")).toEqual([1, 2, 3])
        expect(none.view.read("pages")).toEqual([])
    })

    test("follows the owner's paging and count", async () => {
        const page = await driver.paging({ pagingInfo: { page: 1, pageSize: 10 }, count: 200 })

        await page.setProps({ pagingInfo: { page: 10, pageSize: 10 } })
        expect(page.view.read("page")).toBe(10)
        expect(page.view.read("pages")).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14])

        await page.setProps({ pagingInfo: { page: 1, pageSize: 50 } })
        expect(page.view.read("totalPages")).toBe(4)

        await page.setProps({ count: 20 })
        expect(page.view.read("pages")).toEqual([1])
    })

    test("a page size that is not a number falls back to the default", async () => {
        const { view } = await driver.paging({ pagingInfo: { page: 2 }, count: 25 })

        expect(view.read("totalPages")).toBe(3)
        expect(view.read("lastPage")).toBe(3)
    })
})

runOn(["vue", "react"], "paging events", (driver) => {
    const changes = (events) => events.filter(([name]) => name === "update:modelValue")

    test("handleChangePage hands the owner its paging info with the new page", async () => {
        const pagingInfo = { page: 1, pageSize: 10 }
        const { view, events } = await driver.paging({ pagingInfo, count: 200 })

        view.call("handleChangePage", 3)

        expect(changes(events)).toEqual([["update:modelValue", { page: 3, pageSize: 10 }]])
        expect(pagingInfo).toEqual({ page: 1, pageSize: 10 })
    })

    test("handleChangePage reads the owner's paging as it is now", async () => {
        const page = await driver.paging({ pagingInfo: { page: 1, pageSize: 10 }, count: 200 })
        await page.setProps({ pagingInfo: { page: 4, pageSize: 20 } })

        page.view.call("handleChangePage", 2)

        expect(changes(page.events)).toEqual([["update:modelValue", { page: 2, pageSize: 20 }]])
    })
})
