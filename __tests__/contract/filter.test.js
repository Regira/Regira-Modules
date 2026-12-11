import { describe, test, expect } from "vitest"
import { isFilterActive } from "../../src/core/entities/filter/filter"
import { DefaultSearchObject } from "../../src/core/entities/abstractions/SearchObjectBase"
import { runOn } from "./drivers"

// A filter edits its owner's search object: it is active while a key the search object's class declares holds a value,
// and its handlers hand the owner a new search object (`update:modelValue`) and run the search (`filter`).
class SearchObject {
    q = undefined
    brandId = undefined
}

describe("isFilterActive", () => {
    test("a key the class declares, with a value, is a filter", () => {
        expect(isFilterActive({ q: "x" }, SearchObject)).toBe(true)
        expect(isFilterActive({ brandId: 0 }, SearchObject)).toBe(true)
        expect(isFilterActive({ brandId: false }, SearchObject)).toBe(true)
        expect(isFilterActive({ brandId: [1] }, SearchObject)).toBe(true)
    })

    test("null, undefined and an empty array are no filter: the last chip of a multi-select was removed", () => {
        expect(isFilterActive({ q: null, brandId: undefined }, SearchObject)).toBe(false)
        expect(isFilterActive({ brandId: [] }, SearchObject)).toBe(false)
    })

    test("a key the class does not declare is no filter", () => {
        expect(isFilterActive({ other: "x" }, SearchObject)).toBe(false)
    })

    test("no search object is no filter", () => {
        expect(isFilterActive(undefined, SearchObject)).toBe(false)
        expect(isFilterActive(null)).toBe(false)
    })

    test("without a class, the keys of a new DefaultSearchObject count", () => {
        expect(Object.keys(new DefaultSearchObject())).toContain("q")
        expect(isFilterActive({ q: "x" })).toBe(true)
        expect(isFilterActive({ other: "x" })).toBe(false)
    })
})

runOn(["core", "vue", "react"], "filter", (driver) => {
    describe("filterIsActive", () => {
        test("follows the owner's search object against the class's keys", async () => {
            const page = await driver.filter({ searchObject: { q: undefined }, Constructor: SearchObject })
            expect(page.view.read("filterIsActive")).toBe(false)

            await page.setSearchObject({ q: "x" })
            expect(page.view.read("filterIsActive")).toBe(true)

            await page.setSearchObject({ brandId: [] })
            expect(page.view.read("filterIsActive")).toBe(false)

            await page.setSearchObject({ brandId: [3] })
            expect(page.view.read("filterIsActive")).toBe(true)

            await page.setSearchObject({ brandId: 0 })
            expect(page.view.read("filterIsActive")).toBe(true)
        })

        test("null, undefined, an empty array and a key the class does not declare are no filter", async () => {
            const page = await driver.filter({ searchObject: { q: null, brandId: [], other: "x" }, Constructor: SearchObject })
            expect(page.view.read("filterIsActive")).toBe(false)
        })

        test("without a class, the keys of a new DefaultSearchObject count", async () => {
            const page = await driver.filter({ searchObject: { other: "x" } })
            expect(page.view.read("filterIsActive")).toBe(false)

            await page.setSearchObject({ q: "x" })
            expect(page.view.read("filterIsActive")).toBe(true)
        })
    })

    describe("events", () => {
        test("handleUpdate hands the owner a copy, then filters", async () => {
            const searchObject = { q: "x", brandId: [1] }
            const { view, events } = await driver.filter({ searchObject, Constructor: SearchObject })

            view.call("handleUpdate")

            expect(events.map(([name]) => name)).toEqual(["update:modelValue", "filter"])
            const [, copy] = events[0]
            expect(copy).toEqual({ q: "x", brandId: [1] })
            expect(copy).not.toBe(searchObject)
            expect(events[1][1]).toBe(copy)
        })

        test("handleReset sets every key of the search object to undefined, then filters", async () => {
            const { view, events } = await driver.filter({ searchObject: { q: "x", brandId: [1], other: 2 }, Constructor: SearchObject })

            view.call("handleReset")

            expect(events.map(([name]) => name)).toEqual(["update:modelValue", "filter"])
            const [, cleared] = events[0]
            expect(Object.keys(cleared).sort()).toEqual(["brandId", "other", "q"])
            expect(Object.values(cleared).every((value) => value === undefined)).toBe(true)
        })

        test("after handleReset, filter carries the cleared search object, though the owner has not taken it yet", async () => {
            const { view, events } = await driver.filter({ searchObject: { q: "x", brandId: [1] }, Constructor: SearchObject })

            view.call("handleReset")

            const [, cleared] = events[0]
            expect(events[1][1]).toBe(cleared)
            expect(events[1][1]).toEqual({ q: undefined, brandId: undefined })
        })

        test("handleFilter filters with the owner's search object as it is now", async () => {
            const page = await driver.filter({ searchObject: { q: "x" }, Constructor: SearchObject })
            await page.setSearchObject({ q: "y" })

            page.view.call("handleFilter")

            expect(page.events).toEqual([["filter", { q: "y" }]])
        })

        test("handleToggle asks for the advanced filter", async () => {
            const { view, events } = await driver.filter({ searchObject: {}, Constructor: SearchObject })

            view.call("handleToggle")

            expect(events).toEqual([["toggle-adv"]])
        })
    })
})
