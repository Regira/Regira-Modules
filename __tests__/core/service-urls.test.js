import { describe, test, expect } from "vitest"
import { EntityServiceBase } from "../../src/core/entities/abstractions"

class TestService extends EntityServiceBase {
    toEntity(item) {
        return Object.assign({}, item)
    }
}

function makeService(config) {
    return makeServiceOver({ key: "test", ...config })
}
function makeServiceOver(config) {
    const calls = []
    const axios = {
        get: async (url) => (calls.push(["GET", url]), { status: 200, data: { items: [], count: 0 } }),
        post: async (url) => (calls.push(["POST", url]), { status: 200, data: { items: [], count: 0 } }),
    }
    const service = new TestService(axios, config)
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

// A slice exports one config object, which its store, views and routes share: the URLs a service resolves are its own.
describe("EntityServiceBase and the config passed in", () => {
    test("the config is left as the app wrote it", () => {
        const config = { key: "test", api: "/api/models" }
        makeServiceOver(config)
        expect(config).toEqual({ key: "test", api: "/api/models" })
    })

    test("a second service over the same config resolves its URLs again, from the api it has then", async () => {
        const config = { key: "test", api: "/api/models" }
        makeServiceOver(config)
        config.api = "/api/v2/models"
        const { service, calls } = makeServiceOver(config)

        await service.search()

        expect(calls[0][1]).toMatch(/^\/api\/v2\/models\/search(\?|$)/)
    })

    test("a field the app set changes on the config later and still reaches the service", async () => {
        const config = { key: "test", api: "/api/models", searchUrl: "/api/models/search" }
        const { service, calls } = makeServiceOver(config)
        config.baseQueryParams = { includes: "Lines" }
        config.searchUrl = "/api/models/find"

        await service.search()

        expect(calls[0][1]).toMatch(/^\/api\/models\/find\?.*includes=Lines/)
    })
})
