import { test, expect, afterEach } from "vitest"
import { createApp, h } from "vue"
import { createPinia } from "pinia"
import authPlugin from "../../../src/vue/auth/plugin"
import { initAxios } from "../../../src/core/http/axios"

let app
afterEach(() => app?.unmount())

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
