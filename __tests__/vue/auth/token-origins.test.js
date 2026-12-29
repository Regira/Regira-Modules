import { test, expect, afterEach, vi } from "vitest"
import { createApp, h } from "vue"
import { createPinia } from "pinia"
import authPlugin from "../../../src/vue/auth/plugin"
import { useAuthStore } from "../../../src/vue/auth/store"
import { initAxios } from "../../../src/core/http/axios"

let app
afterEach(() => {
    app?.unmount()
    vi.restoreAllMocks()
})

test("the plugin scopes the bearer header to the API and its tokenOrigins", async () => {
    const axios = initAxios({ api: "https://api.example.com" })
    axios.defaults.adapter = async (config) => ({ status: 200, statusText: "OK", data: {}, headers: {}, config })
    app = createApp({ render: () => h("div") })
    app.use(createPinia())
    app.use(authPlugin, { axios, tokenManager: { token: "t" }, enableRouteGuard: false, tokenOrigins: ["https://files.example.com"] })
    app.mount(document.createElement("div"))

    const sent = async (url) => (await axios.get(url)).config.headers.Authorization
    expect(await sent("/products")).toBe("Bearer t")
    expect(await sent("https://files.example.com/1")).toBe("Bearer t")
    expect(await sent("https://cdn.example.com/1")).toBeUndefined()
})

test("an entry that is no origin makes app.use throw, before any of auth is installed", () => {
    const axios = initAxios({ api: "https://api.example.com" })
    app = undefined
    const broken = createApp({ render: () => h("div") }).use(createPinia())
    expect(() => broken.use(authPlugin, { axios, tokenManager: { token: "t" }, tokenOrigins: ["files.example.com"] })).toThrow(/tokenOrigins/)
    expect(broken.config.globalProperties.$auth).toBeUndefined()
})

test("the plugin asks for a sign-in after a 401 of a listed origin, not of another", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const axios = initAxios({ api: "https://api.example.com" })
    axios.defaults.adapter = async (config) => {
        if (config.url === "auth/validate") return { status: 200, statusText: "OK", data: {}, headers: {}, config }
        throw Object.assign(new Error("refused"), { config, response: { status: 401, data: {} } })
    }
    app = createApp({ render: () => h("div") })
    app.use(createPinia())
    const store = useAuthStore()
    const options = { axios, tokenManager: { token: "t" }, enableRouteGuard: false, tokenOrigins: ["https://files.example.com"] }
    await authPlugin.install(app, options)
    app.mount(document.createElement("div"))

    await expect(axios.get("https://cdn.example.com/1")).rejects.toBeDefined()
    expect(store.authRequired).toBe(false)
    await expect(axios.get("https://files.example.com/1")).rejects.toBeDefined()
    expect(store.authRequired).toBe(true)
})

test("with auth disabled, tokenOrigins is not read", () => {
    const axios = initAxios({ api: "https://api.example.com" })
    app = undefined
    const off = createApp({ render: () => h("div") }).use(createPinia())
    expect(() => off.use(authPlugin, { axios, tokenManager: {}, enabled: false, tokenOrigins: [""] })).not.toThrow()
})
