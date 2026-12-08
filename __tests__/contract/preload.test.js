import { test, expect, afterEach, vi } from "vitest"
import serviceProvider from "../../src/core/ioc/ServiceProvider"
import { defaultPoolCache, defineEntityStore } from "../../src/react/pooling"
import { preload } from "../../src/react/preloading"
import { usePreloader, plugin as preloaderPlugin } from "../../src/vue/entities/preloading/preloader"
import { runOn } from "./drivers"

// The preloader lists every row of each type into its pool, with the service the container holds under the type's
// name, so a view that reads the pool later finds them there. Vue's and React's preloader is one per app: each
// scenario starts a batch of its own, which replaces whatever the one before left.

// the pool keys a row on its class's name, and the container a service on the type's name: the same name
class Country {
    constructor() {
        this.id = 0
        this.title = ""
    }
    get $id() {
        return this.id
    }
    get $title() {
        return this.title
    }
}
class Currency extends Country {}

/** a service over `rows` of `Type`; `lists` records each list's search object, `fetched` each id `details` fetched */
function rowService(Type, rows) {
    const service = {
        lists: [],
        fetched: [],
        toEntity: (item) => Object.assign(new Type(), item),
        list: async (so) => (service.lists.push(so), rows.map((row) => ({ ...row }))),
        details: async (id) => (service.fetched.push(id), rows.find((row) => row.id === id)),
    }
    return service
}
/** a service whose lists wait until the test settles them: `resolve(rows)` or `reject(error)` the oldest one */
function heldListService(Type) {
    const held = []
    return {
        toEntity: (item) => Object.assign(new Type(), item),
        list: () => new Promise((resolve, reject) => held.push({ resolve, reject })),
        resolve: (rows) => held.shift().resolve(rows),
        reject: (error) => held.shift().reject(error),
    }
}
const register = (Type, service) => serviceProvider.add(Type.name, () => service)
/** whether `promise` has settled by the time the queued work has run */
async function settled(promise) {
    let done = false
    promise.then(
        () => (done = true),
        () => (done = true)
    )
    await new Promise((resolve) => setTimeout(resolve))
    return done
}

afterEach(() => {
    serviceProvider.services.delete(Country.name)
    serviceProvider.services.delete(Currency.name)
})

runOn(["core", "vue", "react"], "preload", (driver) => {
    test("a preloaded type's rows are in the pool, so a later read is served from it", async () => {
        const service = rowService(Country, [
            { id: 1, title: "Belgium" },
            { id: 2, title: "France" },
        ])
        register(Country, service)
        const { view, cache } = driver.preloader()

        await view.call("preload", [Country])
        const pool = driver.pool({ service, type: Country.name, cache })

        expect(service.lists).toEqual([{ pageSize: 0 }])
        expect(pool.call("fromCache", 2).value.$title).toBe("France")
        expect(pool.call("fromPool", { id: 1 }).$title).toBe("Belgium")
        expect(service.fetched).toEqual([])
    })

    test("a preloaded type survives the pool's cleanup", async () => {
        register(Country, rowService(Country, [{ id: 1, title: "Belgium" }]))
        const { view, cache } = driver.preloader()

        await view.call("preload", [Country])
        cache.getEntityMap(Country.name).get(1).timestamp = 0 // expired long ago
        cache.cleanup()

        expect(cache.get(Country.name, 1)?.value.$title).toBe("Belgium")
    })

    test("ready settles once every list has, a failed one included", async () => {
        const countries = heldListService(Country)
        const currencies = heldListService(Currency)
        register(Country, countries)
        register(Currency, currencies)
        const { view } = driver.preloader()

        view.call("preload", [Country, Currency])
        const ready = view.call("ready")
        countries.reject(new Error("offline"))
        expect(await settled(ready)).toBe(false)
        currencies.resolve([{ id: 1, title: "Euro" }])

        const results = await ready
        expect(results.map((x) => x.status)).toEqual(["rejected", "fulfilled"])
        expect(results[0].reason.message).toBe("offline")
    })

    test("a type with no service fails its own list, and the batch still settles", async () => {
        register(Currency, rowService(Currency, [{ id: 1, title: "Euro" }]))
        const { view } = driver.preloader()

        const results = await view.call("preload", [Country, Currency])

        expect(results.map((x) => x.status)).toEqual(["rejected", "fulfilled"])
    })

    test("a second preload replaces the batch", async () => {
        const countries = heldListService(Country)
        register(Country, countries)
        register(Currency, rowService(Currency, [{ id: 1, title: "Euro" }]))
        const { view } = driver.preloader()

        view.call("preload", [Country]) // never settles
        const results = await view.call("preload", [Currency])

        expect(results).toHaveLength(1)
        expect(results[0].value.map((x) => x.title)).toEqual(["Euro"])
        expect(await view.call("ready")).toHaveLength(1)
    })

    test("ready called before a preload settles with the batch already there, not the next one", async () => {
        register(Country, rowService(Country, [{ id: 1, title: "Belgium" }]))
        const currencies = heldListService(Currency)
        register(Currency, currencies)
        const { view } = driver.preloader()
        await view.call("preload", [Country])

        const ready = view.call("ready")
        view.call("preload", [Currency]) // never settles

        const results = await ready
        expect(results.map((x) => x.value.map((row) => row.title))).toEqual([["Belgium"]])
    })

    test("a batch that stopped part-way keeps ready waiting until a later preload completes one", async () => {
        vi.useFakeTimers()
        try {
            serviceProvider.add(Country.name, () => {
                throw new Error("no axios")
            })
            register(Currency, rowService(Currency, [{ id: 1, title: "Euro" }]))
            const { view } = driver.preloader()
            let results
            expect(() => view.call("preload", [Currency, Country])).toThrow("no axios")
            view.call("ready").then((value) => (results = value))

            await vi.advanceTimersByTimeAsync(500)
            expect(results).toBeUndefined()
            view.call("preload", [Currency])
            await vi.advanceTimersByTimeAsync(50)

            expect(results.map((x) => x.status)).toEqual(["fulfilled"])
        } finally {
            vi.useRealTimers()
        }
    })
})

runOn(["core"], "preload", (driver) => {
    test("ready called before any preload settles at once, with no results", async () => {
        const { view } = driver.preloader()

        expect(await view.call("ready")).toEqual([])
    })
})

runOn(["vue"], "preload", () => {
    test("every handle shares the app's one batch", async () => {
        register(Country, rowService(Country, [{ id: 1, title: "Belgium" }]))

        usePreloader().preload([Country])
        const results = await preloaderPlugin.ready()

        expect(results.map((x) => x.value.map((row) => row.title))).toEqual([["Belgium"]])
    })
})

runOn(["react"], "preload", (driver) => {
    afterEach(() => defaultPoolCache.clear())

    test("a type with no service fails with a message that names it", async () => {
        const results = await preload([Country])

        expect(results[0].reason.message).toContain(`"${Country.name}"`)
    })

    test("what preload lists is what a defined store and usePooledEntity read, without a fetch", async () => {
        const service = rowService(Country, [{ id: 1, title: "Belgium" }])
        register(Country, service)
        const useCountryStore = defineEntityStore(Country.name)

        await preload([Country])
        const page = await driver.mount.pooled({ pool: useCountryStore(), ids: [1] })

        expect(useCountryStore().fromCache(1).value.$title).toBe("Belgium")
        expect(page.items().map((x) => x.$title)).toEqual(["Belgium"])
        expect(service.fetched).toEqual([])
    })
})
