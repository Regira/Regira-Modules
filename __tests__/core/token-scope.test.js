import { describe, test, expect } from "vitest"
import axios from "axios"
import { initAxios } from "../../src/core/http/axios"
import { addBearerHeader } from "../../src/core/auth/auth-axios"

// The bearer token goes to the API's own origin and the ones the app lists, whatever URL a request is given: an
// attachment's `uri` is absolute and may point at blob storage. Real axios instances, so its URL rules are the ones tested.

const PAGE = window.location.origin

/** the Authorization header each request leaves with */
function sender(instance, options) {
    instance.defaults.adapter = async (config) => ({ status: 200, statusText: "OK", data: {}, headers: {}, config })
    addBearerHeader(instance, { token: "t" }, options)
    return async (url, config) => (await instance.get(url, config)).config.headers.Authorization
}
const api = "https://api.example.com/v1"

describe("the bearer token goes to the baseURL's origin only", () => {
    const send = sender(initAxios({ api }))

    test.each([
        ["a relative URL", "products"],
        ["a rooted URL", "/products"],
        ["an absolute URL on the API", "https://api.example.com/files/1"],
        ["the API's host in capitals, with its default port", "HTTPS://API.example.com:443/files/1"],
        ["a protocol-relative URL inside a query", "/go?url=//evil.example"],
    ])("sent: %s", async (_, url) => {
        expect(await send(url)).toBe("Bearer t")
    })

    test.each([
        ["another host", "https://files.example.com/1"],
        ["a protocol-relative URL", "//evil.example/1"],
        ["another scheme", "http://api.example.com/1"],
        ["another port", "https://api.example.com:8443/1"],
        ["the API's host as user info", "https://api.example.com@evil.example/1"],
        ["the API's host as a prefix", "https://api.example.com.evil.example/1"],
        ["the page's own origin", `${PAGE}/1`],
    ])("not sent: %s", async (_, url) => {
        expect(await send(url)).toBeUndefined()
    })

    test("not sent with a baseURL of another origin given for one request", async () => {
        expect(await send("/1", { baseURL: "https://evil.example" })).toBeUndefined()
    })

    test("not sent with baseURL: null, which leaves the API's base out", async () => {
        expect(await send("/1", { baseURL: null })).toBeUndefined()
    })

    test("allowAbsoluteUrls: false puts the baseURL before every URL, so that one decides", async () => {
        expect(await send("//products", { allowAbsoluteUrls: false })).toBe("Bearer t")
        expect(await send(`${api}/1`, { allowAbsoluteUrls: false, baseURL: "https://evil.example" })).toBeUndefined()
    })

    test("a header the caller set for another origin is left alone", async () => {
        expect(await send("https://files.example.com/1", { headers: { Authorization: "Basic x" } })).toBe("Basic x")
    })
})

describe("the baseURL", () => {
    test("a relative one is the page's origin", async () => {
        const send = sender(initAxios({ api: "/api" }))
        expect(await send("/products")).toBe("Bearer t")
        expect(await send(`${PAGE}/api/files/1`)).toBe("Bearer t")
        expect(await send("https://api.example.com/files/1")).toBeUndefined()
    })

    test("without one, a request to the page's origin gets the token", async () => {
        const send = sender(axios.create())
        expect(await send("/products")).toBe("Bearer t")
        expect(await send("https://api.example.com/products")).toBeUndefined()
        expect(await send("/\\evil.example/1")).toBeUndefined()
    })

    test("one set after auth is installed counts", async () => {
        const instance = axios.create()
        const send = sender(instance)
        instance.defaults.baseURL = api
        expect(await send("https://api.example.com/files/1")).toBe("Bearer t")
    })

    test("two hosts under a custom scheme are two origins", async () => {
        const send = sender(initAxios({ api: "capacitor://localhost/api" }))
        expect(await send("/products")).toBe("Bearer t")
        expect(await send("capacitor://evil/1")).toBeUndefined()
    })
})

describe("tokenOrigins", () => {
    test("each listed origin gets the token too, a path or a trailing slash aside", async () => {
        const send = sender(initAxios({ api }), { tokenOrigins: ["https://files.example.com/", "http://localhost:5000/x"] })
        expect(await send("https://files.example.com/1")).toBe("Bearer t")
        expect(await send("http://localhost:5000/1")).toBe("Bearer t")
        expect(await send("https://other.example.com/1")).toBeUndefined()
    })

    // read as a path, it would silently allow the page's origin instead
    test.each(["files.example.com", "localhost:5000", "//files.example.com", "/files", "", "*"])("%j is refused", (origin) => {
        expect(() => sender(initAxios({ api }), { tokenOrigins: [origin] })).toThrow(/tokenOrigins/)
    })
})
