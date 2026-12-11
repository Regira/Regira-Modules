import { describe, test, expect, vi, afterEach } from "vitest"
import { ref } from "vue"
import { ArchivedFilter } from "../../src/core/entities/abstractions/ISearchObject"
import { runOn } from "./drivers"

// A modal form opens one item for a form it hosts: a new one with the defaults when its owner has none, a saved one
// fetched again — archived included, as the details route does. A failed fetch goes to the feedback and leaves the
// modal closed. The form's answers pass through it, and the `closeOn…` flags say which of them close it.
class Model {
    constructor(id = 7, title = "row") {
        this.id = id
        this.title = title
    }
    get $id() {
        return this.id
    }
    get $title() {
        return this.title
    }
}

const failing = (status) => Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data: "Denied." } })
const names = (events) => events.map(([name]) => name)

/** a service that makes a new item from the defaults and fetches a saved one; each call is recorded */
function modelService({ details } = {}) {
    const calls = { newEntity: [], details: [] }
    return {
        calls,
        newEntity: async (defaults) => (calls.newEntity.push(defaults), Object.assign(new Model(0, null), defaults)),
        toEntity: (item) => Object.assign(new Model(), item),
        details: async (id, options) => (calls.details.push([id, options]), details ? details(id) : new Model(id, `fetched ${id}`)),
    }
}
/** a feedback that records each failure as [message, error] */
function recording() {
    const failures = []
    return { failures, pending() {}, success() {}, reset() {}, fail: (...args) => failures.push(args) }
}

let mounted = []
afterEach(() => {
    mounted.forEach((page) => page.unmount?.())
    mounted = []
    vi.restoreAllMocks()
})

runOn(["core", "vue", "react"], "modal form", (driver) => {
    async function modal(props, { service = modelService(), feedback = recording(), events = [] } = {}) {
        const page = await driver.modalForm({ service, props: { model: undefined, ...props }, feedback, events })
        mounted.push(page)
        return { ...page, service, feedback }
    }
    const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {})

    describe("open", () => {
        test("without a model it opens a new item made from a copy of the defaults", async () => {
            const defaults = { title: "draft", tags: ["a"] }
            const { view, service, events } = await modal({ itemDefaults: defaults })

            await view.call("open")

            expect(service.calls.newEntity).toEqual([defaults])
            expect(service.calls.newEntity[0]).not.toBe(defaults)
            expect(service.calls.newEntity[0].tags).not.toBe(defaults.tags)
            expect(service.calls.details).toEqual([])
            expect(view.read("item")).toBeInstanceOf(Model)
            expect(view.read("item").title).toBe("draft")
            expect(view.read("isOpen")).toBe(true)
            expect(names(events)).toEqual(["open"])
            expect(events[0][1]).toBe(view.read("item"))
        })

        test("a saved model is fetched again, archived included", async () => {
            const { view, service } = await modal({ model: new Model(7) })

            await view.call("open")

            expect(service.calls.details).toEqual([[7, { archived: ArchivedFilter.included }]])
            expect(view.read("item").title).toBe("fetched 7")
            expect(view.read("isOpen")).toBe(true)
        })

        test("a model without `$id` is made an entity first, then fetched", async () => {
            const { view, service } = await modal({ model: { id: 5 } })

            await view.call("open")

            expect(service.calls.details).toEqual([[5, { archived: ArchivedFilter.included }]])
            expect(view.read("item").$id).toBe(5)
        })

        test("a fetch that finds nothing keeps the model", async () => {
            const model = new Model(7, "kept")
            const { view } = await modal({ model }, { service: modelService({ details: () => undefined }) })

            await view.call("open")

            expect(view.read("item").$title).toBe("kept")
            expect(view.read("isOpen")).toBe(true)
        })

        test("the model is read when `open` runs", async () => {
            const { view, service, setModel } = await modal({ model: new Model(7) })

            await setModel(new Model(8))
            await view.call("open")

            expect(service.calls.details.map(([id]) => id)).toEqual([8])
        })

        test("a function `itemDefaults` finishes the item after the fetch, and the new item starts without defaults", async () => {
            const seen = []
            const itemDefaults = async (item) => (seen.push(item.title), Object.assign(item, { title: `${item.title}, finished` }))
            const saved = await modal({ model: new Model(7), itemDefaults })
            const fresh = await modal({ itemDefaults })

            await saved.view.call("open")
            await fresh.view.call("open")

            expect(seen).toEqual(["fetched 7", null])
            expect(saved.view.read("item").title).toBe("fetched 7, finished")
            expect(fresh.service.calls.newEntity).toEqual([{}])
        })

        test("`open` hands back a setter that replaces the item", async () => {
            const { view, events } = await modal({ model: new Model(7) })
            await view.call("open")
            const [, , setItem] = events[0]

            setItem(new Model(9, "other"))
            await driver.settle()

            expect(view.read("item").$title).toBe("other")
        })
    })

    describe("a failed fetch", () => {
        test("a 403 reports the item as not allowed and leaves the modal closed", async () => {
            quiet()
            const service = modelService({
                details: () => {
                    throw failing(403)
                },
            })
            const { view, feedback, events } = await modal({ model: new Model(7) }, { service })

            await view.call("open")

            expect(feedback.failures).toEqual([["Fetching row failed", "Not allowed"]])
            expect(view.read("isOpen")).toBe(false)
            expect(events).toEqual([])
        })

        test("another refusal passes the server's answer on", async () => {
            quiet()
            const service = modelService({
                details: () => {
                    throw failing(500)
                },
            })
            const { view, feedback } = await modal({ model: new Model(7) }, { service })

            await view.call("open")

            expect(feedback.failures).toEqual([["Fetching row failed", "Denied."]])
        })

        test("a network failure has no response, and an item without a title is named by its id", async () => {
            quiet()
            const service = modelService({
                details: () => {
                    throw new Error("Network Error")
                },
            })
            const { view, feedback } = await modal({ model: new Model(7, null) }, { service })

            await view.call("open")

            expect(feedback.failures).toEqual([["Fetching item #7 failed", undefined]])
            expect(view.read("isOpen")).toBe(false)
        })
    })

    describe("closing", () => {
        async function opened(props) {
            const page = await modal({ model: new Model(7), ...props })
            await page.view.call("open")
            page.events.length = 0
            return page
        }

        test("a save passes the saved item on, and closes with `closeOnSave`", async () => {
            const saved = new Model(7, "saved")
            const staying = await opened({ closeOnSave: false })
            const closing = await opened({ closeOnSave: true })

            staying.view.call("handleSave", { saved, isNew: false })
            closing.view.call("handleSave", { saved, isNew: false })
            await driver.settle()

            expect(staying.events).toEqual([
                ["save", { saved, isNew: false }],
                ["update:modelValue", saved],
            ])
            expect(staying.view.read("isOpen")).toBe(true)
            expect(names(closing.events)).toEqual(["save", "update:modelValue", "close"])
            expect(closing.view.read("isOpen")).toBe(false)
        })

        test("a cancel closes only with `closeOnCancel`, and passes nothing on without it", async () => {
            const staying = await opened({ closeOnCancel: false })
            const closing = await opened({ closeOnCancel: true })
            const canceled = { canceled: new Model(7), original: new Model(7) }

            staying.view.call("handleCancel", canceled)
            closing.view.call("handleCancel", canceled)
            await driver.settle()

            expect(staying.events).toEqual([])
            expect(staying.view.read("isOpen")).toBe(true)
            expect(closing.events[0]).toEqual(["cancel", canceled])
            expect(names(closing.events)).toEqual(["cancel", "close"])
            expect(closing.view.read("isOpen")).toBe(false)
        })

        test("a delete passes the item on, and closes with `closeOnDelete`", async () => {
            const staying = await opened({ closeOnDelete: false })
            const closing = await opened({ closeOnDelete: true })

            staying.view.call("handleRemove")
            closing.view.call("handleRemove")
            await driver.settle()

            expect(names(staying.events)).toEqual(["remove"])
            expect(staying.events[0][1].$title).toBe("fetched 7")
            expect(staying.view.read("isOpen")).toBe(true)
            expect(names(closing.events)).toEqual(["remove", "close"])
            expect(closing.view.read("isOpen")).toBe(false)
        })

        test("`close` passes the item on and closes", async () => {
            const { view, events } = await opened({})

            view.call("close")
            await driver.settle()

            expect(names(events)).toEqual(["close"])
            expect(events[0][1].$title).toBe("fetched 7")
            expect(view.read("isOpen")).toBe(false)
        })
    })
})

// `open(item)` is the core's and React's: a React handler that picks a row cannot hand it over as `value` in time
runOn(["core", "react"], "modal form opened with an item", (driver) => {
    test("`open(item)` opens that item in place of the owner's", async () => {
        const service = modelService()
        const page = await driver.modalForm({ service, props: { model: new Model(7) }, feedback: recording() })
        mounted.push(page)

        await page.view.call("open", new Model(9))

        expect(service.calls.details.map(([id]) => id)).toEqual([9])
        expect(page.view.read("item").title).toBe("fetched 9")
    })
})

runOn(["vue"], "modal form, Vue's inputs", (driver) => {
    async function modal(props) {
        const service = modelService()
        const page = await driver.modalForm({ service, props: { model: undefined, ...props }, feedback: recording() })
        mounted.push(page)
        return { ...page, service }
    }

    test("`open` bound as a click handler ignores the event", async () => {
        const { view, service } = await modal({ model: new Model(7) })

        await view.call("open", new MouseEvent("click"))

        expect(service.calls.details.map(([id]) => id)).toEqual([7])
    })

    test("the app's `$feedback` is read when a fetch fails, so one replaced after setup is used", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        const service = {
            ...modelService(),
            details: async () => {
                throw failing(403)
            },
        }
        const page = await driver.modalForm({ service, props: { model: new Model(7) } })
        mounted.push(page)
        const replaced = recording()

        page.setAppFeedback(replaced)
        await page.view.call("open")

        expect(page.appFailures).toEqual([])
        expect(replaced.failures).toEqual([["Fetching row failed", "Not allowed"]])
    })

    test("a Ref `itemDefaults` is read when `open` runs", async () => {
        const itemDefaults = ref({ title: "first" })
        const { view, service } = await modal({ itemDefaults })

        itemDefaults.value = { title: "second" }
        await view.call("open")

        expect(service.calls.newEntity).toEqual([{ title: "second" }])
        expect(view.read("item").title).toBe("second")
    })
})

runOn(["vue", "react"], "modal form without a feedback of its own", (driver) => {
    test("a failed fetch goes to the app's feedback", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        const service = {
            ...modelService(),
            details: async () => {
                throw failing(403)
            },
        }
        const page = await driver.modalForm({ service, props: { model: new Model(7) } })
        mounted.push(page)

        await page.view.call("open")

        expect(page.appFailures).toEqual([["Fetching row failed", "Not allowed"]])
    })
})

runOn(["core", "vue", "react"], "owned modal", (driver) => {
    class Row {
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
    async function modal(props) {
        const events = []
        const page = await driver.ownedModal({ Entity: Row, props, events })
        mounted.push(page)
        return { ...page, events }
    }

    test("open builds a fresh entity from the owner's item, with a copy of the defaults over it", async () => {
        const modelValue = Object.assign(new Row(), { id: 5, title: "kept" })
        const itemDefaults = { title: "default", tags: ["a"] }
        const { view } = await modal({ modelValue, itemDefaults })

        view.call("handleOpen")
        await driver.settle()

        const item = view.read("item")
        expect(item).toBeInstanceOf(Row)
        expect(item).not.toBe(modelValue)
        expect(item.id).toBe(5)
        expect(item.title).toBe("default")
        expect(item.tags).toEqual(["a"])
        expect(item.tags).not.toBe(itemDefaults.tags)
        expect(view.read("isOpen")).toBe(true)
    })

    test("cancel passes nothing back and closes", async () => {
        const { view, events } = await modal({})
        view.call("handleOpen")
        await driver.settle()

        view.call("handleCancel")
        await driver.settle()

        expect(events).toEqual([["cancel"]])
        expect(view.read("isOpen")).toBe(false)
    })

    test("submit hands the item back, new when its id is 0, and closes", async () => {
        const fresh = await modal({})
        const existing = await modal({ modelValue: Object.assign(new Row(), { id: 5 }) })
        for (const { view } of [fresh, existing]) view.call("handleOpen")
        await driver.settle()

        for (const { view } of [fresh, existing]) view.call("handleSubmit")
        await driver.settle()

        const [freshSave, freshChange] = fresh.events
        expect(freshSave[0]).toBe("save")
        expect(freshSave[1].isNew).toBe(true)
        expect(freshChange).toEqual(["update:modelValue", freshSave[1].saved])
        expect(existing.events[0][1].isNew).toBe(false)
        expect(existing.events[0][1].saved.id).toBe(5)
        expect(fresh.view.read("isOpen")).toBe(false)
    })
})
