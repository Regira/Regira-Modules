import { describe, test, expect } from "vitest"
import { EntityServiceBase } from "../../src/core/entities/abstractions"

// What insert and update send: the owned rows marked `_deleted` are left out at every depth before prepareItem runs, so
// a subclass needs no purge of its own, and one that still has one keeps working.

class Line {
    _deleted = false
    constructor(id, parts) {
        this.id = id
        if (parts) this.parts = parts
    }
    get $id() {
        return this.id
    }
}
class Order {
    id = 5
    get $id() {
        return this.id
    }
}
const order = (values) => Object.assign(new Order(), values)
const marked = (row) => Object.assign(row, { _deleted: true })
const ids = (rows) => rows?.map((x) => x.id)

function serviceOf(Service) {
    const sent = []
    const answer = async (url, body) => (sent.push(body), { status: 200, data: { item: body } })
    const service = new Service({ put: answer, post: answer }, { key: "order", api: "/orders" })
    return { service, sent }
}
class OrderService extends EntityServiceBase {
    toEntity(item) {
        return item instanceof Order ? item : Object.assign(new Order(), item)
    }
}

describe("EntityServiceBase: owned rows marked _deleted", () => {
    test("every array property drops its marked rows, at every depth, and keeps the rest", async () => {
        const { service, sent } = serviceOf(OrderService)
        const item = order({
            lines: [new Line(1, [new Line(11), marked(new Line(12))]), marked(new Line(2))],
            labels: [new Line(3)],
            tags: ["a", "b"],
            notes: undefined,
        })

        await service.save(item)

        expect(ids(sent[0].lines)).toEqual([1])
        expect(ids(sent[0].lines[0].parts)).toEqual([11])
        expect(sent[0].lines[0]).toBeInstanceOf(Line) // a copied row keeps its prototype
        expect(ids(sent[0].labels)).toEqual([3])
        expect(sent[0].labels).toBe(item.labels) // a collection that loses no row is sent as it is
        expect(sent[0].tags).toEqual(["a", "b"])
        expect("notes" in sent[0]).toBe(true) // an unloaded collection stays unset: [] would delete every row
    })

    test("the item keeps its marks, so a save the server refuses can be sent again", async () => {
        const { service } = serviceOf(OrderService)
        const item = order({ lines: [new Line(1, [marked(new Line(12))]), marked(new Line(2))] })

        await service.save(item)

        expect(ids(item.lines)).toEqual([1, 2])
        expect(ids(item.lines[0].parts)).toEqual([12])
    })

    test("a new item is posted without its marked rows too", async () => {
        const { service, sent } = serviceOf(OrderService)

        await service.save(order({ id: 0, lines: [new Line(-1), marked(new Line(-2))] }))

        expect(ids(sent[0].lines)).toEqual([-1])
    })

    test("an override of prepareItem sees only the rows that stay, whether it calls super or not", async () => {
        const seen = []
        class WithSuper extends OrderService {
            prepareItem(item) {
                seen.push(ids(item.lines))
                item.lines = item.lines?.filter((x) => !x._deleted) // a purge of its own still works
                return super.prepareItem(item)
            }
        }
        class WithoutSuper extends OrderService {
            prepareItem(item) {
                seen.push(ids(item.lines))
                return item
            }
        }
        const withSuper = serviceOf(WithSuper)
        const withoutSuper = serviceOf(WithoutSuper)

        await withSuper.service.save(order({ lines: [new Line(1), marked(new Line(2))] }))
        await withoutSuper.service.save(order({ lines: [new Line(1), marked(new Line(2))] }))

        expect(seen).toEqual([[1], [1]])
        expect(ids(withSuper.sent[0].lines)).toEqual([1])
        expect(ids(withoutSuper.sent[0].lines)).toEqual([1])
    })

    test("a row reached twice does not loop", async () => {
        const { service, sent } = serviceOf(OrderService)
        const line = new Line(1)
        const item = order({ lines: [line] })
        line.siblings = item.lines

        await service.save(item)

        expect(ids(sent[0].lines)).toEqual([1])
    })

    test("a row shared by two arrays loses its marked rows in both", async () => {
        const { service, sent } = serviceOf(OrderService)
        const line = new Line(3, [{ id: 30 }, marked({ id: 31 })])

        await service.save(order({ lines: [line], extras: [line] }))

        expect(ids(sent[0].lines[0].parts)).toEqual([30])
        expect(ids(sent[0].extras[0].parts)).toEqual([30])
        expect(ids(line.parts)).toEqual([30, 31])
    })
})
