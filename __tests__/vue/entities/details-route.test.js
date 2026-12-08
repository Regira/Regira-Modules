import { test, expect, afterEach } from "vitest"
import { createApp, h, nextTick } from "vue"
import { createRouter, createWebHistory } from "vue-router"
import { useDetails } from "../../../src/vue/entities/details"

// The way back to the overview through vue-router's own back entry (`history.state.back`), which a memory history
// does not keep: a web history over jsdom's. The naming rules are the shared scenario `contract/details-route.test.js`.

const blank = { render: () => null }
const routes = [
    { path: "/things", name: "ThingOverview", component: blank },
    { path: "/other", name: "Other", component: blank },
    { path: "/things/:id/edit", name: "ThingForm", component: blank },
]
const service = { details: async () => ({ id: 7 }), newEntity: async () => ({ id: 0 }) }

let unmount
afterEach(() => unmount?.())

async function detailsAfter(from) {
    const router = createRouter({ history: createWebHistory(), routes })
    await router.push(from)
    await router.push("/things/7/edit")
    let details
    const app = createApp({ setup: () => ((details = useDetails(service)), () => h("div")) })
    app.use(router)
    app.mount(document.createElement("div"))
    await router.isReady()
    await nextTick()
    unmount = () => app.unmount()
    return details
}

test("coming from an overview, the way back is that entry, its query string kept", async () => {
    expect((await detailsAfter("/things?q=x&page=2")).overviewUrl).toBe("/things?q=x&page=2")
})

test("coming from another page, the way back is the overview route named like the page", async () => {
    expect((await detailsAfter("/other")).overviewUrl).toMatchObject({ name: "ThingOverview", path: "/things" })
})
