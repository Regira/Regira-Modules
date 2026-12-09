import { describe, test, expect } from "vitest"
import { EntityServiceBase } from "../../src/core/entities/abstractions"

class TestService extends EntityServiceBase {
    toEntity(item) {
        return Object.assign({}, item)
    }
}

function makeService(config) {
    const calls = []
    const axios = {
        get: async (url) => (calls.push(["GET", url]), { status: 200, data: { items: [], count: 0 } }),
        post: async (url) => (calls.push(["POST", url]), { status: 200, data: { items: [], count: 0 } }),
    }
    const service = new TestService(axios, { key: "test", ...config })
    return { service, calls }
}

describe("EntityServiceBase default URLs", () => {
    // search() promises a count, which only the /search endpoint sends; the List endpoint at `api` has none
    test("search() calls the counted {api}/search endpoint by default", async () => {
        const { service, calls } = makeService({ api: "/api/models" })
        await service.search()
        expect(calls[0][1]).toMatch(/^\/api\/models\/search(\?|$)/)
    })

    test("a trailing slash on api is not doubled", async () => {
        const { service, calls } = makeService({ api: "/api/models/" })
        await service.search()
        expect(calls[0][1]).toMatch(/^\/api\/models\/search(\?|$)/)
    })

    test("searchUnion() posts to the same search endpoint", async () => {
        const { service, calls } = makeService({ api: "/api/models" })
        await service.searchUnion([{ q: "a" }])
        expect(calls[0][0]).toBe("POST")
        expect(calls[0][1]).toMatch(/^\/api\/models\/search(\?|$)/)
    })

    test("list() still calls api itself", async () => {
        const { service, calls } = makeService({ api: "/api/models" })
        await service.list()
        expect(calls[0][1]).toMatch(/^\/api\/models(\?|$)/)
    })

    test("an explicit searchUrl wins — searchUrl: api for a server without /search", async () => {
        const { service, calls } = makeService({ api: "/api/models", searchUrl: "/api/models" })
        await service.search()
        expect(calls[0][1]).toMatch(/^\/api\/models(\?|$)/)
    })

    test("without api, search() still fails with the clear unset-URL error", async () => {
        const { service } = makeService({})
        await expect(service.search()).rejects.toThrow(/config\.searchUrl could not be resolved/)
    })
})
