import { describe, test, expect, vi, beforeAll, afterAll } from "vitest"
import { ref } from "vue"

// usePaging only needs a router to build the page hrefs — stub it so the composable can run standalone
const currentQuery = { value: {} }
vi.mock("vue-router", () => ({
    useRouter: () => ({
        currentRoute: { value: { name: "list", path: "/list", hash: "", query: currentQuery.value } },
        resolve: (route) => ({ fullPath: `/list?${new URLSearchParams(route.query)}`.replace(/\?$/, "") }),
    }),
}))

import usePaging from "../../../src/vue/ui/paging/paging"
import { useScreen } from "../../../src/vue/ui/screen"

function setViewportWidth(width) {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true, writable: true })
}
async function resizeTo(width) {
    setViewportWidth(width)
    window.dispatchEvent(new Event("resize"))
    await vi.advanceTimersByTimeAsync(300) // the shared screen listener is debounced (250ms)
}
function paging({ count = 200, page = 1, pageSize = 10, maxPages = 9 } = {}) {
    return usePaging({ pagingInfo: ref({ page, pageSize }), count: ref(count), maxPages, emit: () => {} })
}

beforeAll(() => {
    vi.useFakeTimers()
    setViewportWidth(768) // tablet — the width the list "loads at"
})
afterAll(() => vi.useRealTimers())

// The page-window maths and the budget a viewport starts with are the shared scenarios' (`__tests__/contract/paging.test.js`);
// what stays here is Vue's own: the refs following a resize, vue-router's pagedRoute, and the emits.
describe("usePaging button budget", () => {
    test("halves the budget below the sm breakpoint AFTER setup — a rotate/split-screen must not overflow", async () => {
        // regression: maxPages was reduced once, non-reactively, at composable setup. A list opened at 768px
        // and resized to 320px kept all 11 buttons and pushed the page ~62px into horizontal overflow.
        const { pages, visibleMaxPages } = paging()
        expect(pages.value.length).toBe(9)

        await resizeTo(320)

        expect(visibleMaxPages.value).toBe(5)
        expect(pages.value).toEqual([1, 2, 3, 4, 5])
    })

    test("widening again restores the full budget", async () => {
        const { pages } = paging()
        await resizeTo(320)
        expect(pages.value.length).toBe(5)

        await resizeTo(1200)

        expect(pages.value.length).toBe(9)
    })

    test("a new composable created while narrow starts halved", async () => {
        await resizeTo(320)

        expect(paging().visibleMaxPages.value).toBe(5)

        await resizeTo(1200)
    })
})

describe("usePaging pagedRoute", () => {
    test("page 1 drops the page parameter and keeps the rest of the query", () => {
        currentQuery.value = { page: "3", q: "lamp" }
        try {
            const { pagedRoute } = paging({ page: 3 })

            expect(pagedRoute(1)).toBe("/list?q=lamp")
            expect(pagedRoute(2)).toBe("/list?page=2&q=lamp")
        } finally {
            currentQuery.value = {}
        }
    })
})

describe("usePaging events", () => {
    test("handleChangePage emits update:modelValue, then change, with the new page", () => {
        const events = []
        const { handleChangePage } = usePaging({
            pagingInfo: ref({ page: 1, pageSize: 10 }),
            count: ref(200),
            maxPages: 9,
            emit: (name, value) => events.push([name, value]),
        })

        handleChangePage(3)

        expect(events).toEqual([
            ["update:modelValue", { page: 3, pageSize: 10 }],
            ["change", { page: 3, pageSize: 10 }],
        ])
    })
})

describe("useScreen", () => {
    test("is one shared instance — a per-call ref would only update for whoever owns the listener", () => {
        expect(useScreen()).toBe(useScreen())
    })

    test("tracks the viewport without an app installing the plugin", async () => {
        const { screen } = useScreen()

        await resizeTo(320)
        expect(screen.isSmall).toBe(false)
        expect(screen.layout).toBe("xs")

        await resizeTo(1200)
        expect(screen.isSmall).toBe(true)
        expect(screen.layout).toBe("xl")
    })
})
