// @vitest-environment node
import { describe, test, expect } from "vitest"
import { createTokenScope } from "../../src/core/auth/token-scope"

// Without a page (server-side rendering) there is no origin to read a relative URL against.
describe("the token scope without a page", () => {
    const over = (baseURL) => createTokenScope({ defaults: { baseURL } })

    test("a relative baseURL covers relative requests, and nothing with a host", () => {
        expect(globalThis.document).toBeUndefined()
        expect(over("/api")({ url: "/products" })).toBe(true)
        expect(over("/api")({ url: "//evil.example/1" })).toBe(false)
        expect(over("/api")({ url: "https://evil.example/1" })).toBe(false)
    })

    test("an absolute baseURL covers its own origin", () => {
        expect(over("https://api.example.com")({ url: "/products" })).toBe(true)
        expect(over("https://api.example.com")({ url: "https://evil.example/1" })).toBe(false)
    })
})
