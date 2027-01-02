import { describe, test, expect } from "vitest"
import { TreeList } from "../../src/treelist"

/** Rows shaped like the flat lists an API returns: a key plus a foreign key to the parent. */
const row = (id, parentId = null) => ({ id, parentId })
const byParentId = (value, candidates) => candidates.filter((c) => c.id === value.parentId)

/** Values can carry several parents, so the selector reads a list of foreign keys. */
const byParentIds = (value, candidates) => candidates.filter((c) => (value.parentIds ?? []).includes(c.id))

const names = (nodes) => nodes.map((n) => n.value.id)

describe("TreeList.init", () => {
    test("builds from rows shuffled across more than one level", () => {
        const r = row("R")
        const a = row("A", "R")
        const b = row("B", "A")

        // B before A before R: every parent is synthesised while visiting its child
        const tree = new TreeList().init([b, a, r], byParentId)

        expect(tree.length).toBe(3)
        expect(names(tree.roots)).toEqual(["R"])
        expect(names(tree.roots[0].children)).toEqual(["A"])
        expect(names(tree.roots[0].children[0].children)).toEqual(["B"])
    })

    test("builds from a child listed before its root-level parent", () => {
        const r = row("R")
        const a = row("A", "R")

        const tree = new TreeList().init([a, r], byParentId)

        expect(tree.length).toBe(2)
        expect(names(tree.roots)).toEqual(["R"])
        expect(names(tree.roots[0].children)).toEqual(["A"])
    })

    test("keeps insertion order when the rows are already ordered top-down", () => {
        const r = row("R")
        const a = row("A", "R")
        const b = row("B", "A")

        const tree = new TreeList().init([r, a, b], byParentId)

        expect(names(tree)).toEqual(["R", "A", "B"])
        expect(names(tree.roots)).toEqual(["R"])
    })

    test("gives a value with several parents one node per parent", () => {
        const p1 = { id: "P1", parentIds: [] }
        const p2 = { id: "P2", parentIds: [] }
        const c = { id: "C", parentIds: ["P1", "P2"] }

        const tree = new TreeList().init([c, p1, p2], byParentIds)

        expect(tree.length).toBe(4)
        expect(names(tree.roots)).toEqual(["P1", "P2"])
        expect(tree.getNodes(c).length).toBe(2)
    })

    test("terminates on cyclic input without duplicating nodes", () => {
        const a = row("A", "B")
        const b = row("B", "A")

        const tree = new TreeList().init([a, b], byParentId)

        // The edge that would close the cycle is skipped, leaving its child as a root
        expect(tree.length).toBe(2)
        expect(tree.roots.length).toBe(1)
        expect(new Set(names(tree))).toEqual(new Set(["A", "B"]))
    })

    test("terminates on a cycle hanging off a valid root", () => {
        const r = row("R")
        const a = row("A", "B")
        const b = row("B", "A")

        const tree = new TreeList().init([r, a, b], byParentId)

        expect(tree.length).toBe(3)
        expect(new Set(names(tree))).toEqual(new Set(["R", "A", "B"]))
    })
})

describe("TreeList navigation", () => {
    test("getOffspring returns every descendant once", () => {
        const r = row("R")
        const a = row("A", "R")
        const b = row("B", "A")
        const tree = new TreeList().init([r, a, b], byParentId)

        // R yields [A, B] and A yields [B] — B belongs to both subtrees but is one node
        expect(names(tree.getOffspring())).toEqual(["A", "B"])
        expect(names(tree.getOffspring(tree.roots[0]))).toEqual(["A", "B"])
    })

    test("getValues returns every value once", () => {
        const p1 = { id: "P1", parentIds: [] }
        const p2 = { id: "P2", parentIds: [] }
        const c = { id: "C", parentIds: ["P1", "P2"] }
        const tree = new TreeList().init([c, p1, p2], byParentIds)

        // C occupies a node under each parent
        expect(tree.length).toBe(4)
        expect(tree.getValues()).toEqual([p1, c, p2])
    })
})

describe("TreeList.move", () => {
    /** R → A → B, plus a second root C. */
    const build = () => {
        const tree = new TreeList().init([row("R"), row("A", "R"), row("B", "A"), row("C")], byParentId)
        const [R, A, B, C] = ["R", "A", "B", "C"].map((id) => tree.find((n) => n.value.id === id))
        return { tree, R, A, B, C }
    }

    test("re-derives level for the moved node and its descendants", () => {
        const { tree, R, A, B, C } = build()

        tree.move(A, C)
        expect([A.level, B.level]).toEqual([1, 2])
        expect(A.parent).toBe(C)
        expect(names(C.children)).toEqual(["A"])
        expect(names(R.children)).toEqual([])

        tree.move(A)
        expect([A.level, B.level]).toEqual([0, 1])
        expect(tree.roots).toContain(A)

        // A root moved deep takes its depth from the new parent
        tree.move(C, B)
        expect(C.level).toBe(2)
        expect(tree.getAncestors(C)).toEqual([B, A])
    })

    test("moves a node up under an ancestor other than its parent", () => {
        const { tree, R, B } = build()

        tree.move(B, R)

        expect(B.level).toBe(1)
        expect(names(R.children)).toEqual(["A", "B"])
    })

    test("throws on a move under the node itself or a descendant, leaving the tree untouched", () => {
        const { tree, R, A, B } = build()

        expect(() => tree.move(R, R)).toThrow()
        expect(() => tree.move(R, B)).toThrow()
        expect(() => tree.move(A, B)).toThrow()

        expect(names(tree.roots)).toEqual(["R", "C"])
        expect(names(R.children)).toEqual(["A"])
        expect(A.parent).toBe(R)
        expect([R.level, A.level, B.level]).toEqual([0, 1, 2])
        expect(tree.getRoots(B)).toEqual([R])
    })
})

describe("TreeList.remove", () => {
    test("removes a node with every descendant, at any depth", () => {
        const rows = [row("R"), row("A", "R"), row("B", "R"), row("C", "R"), row("D", "R"), row("A1", "A"), row("A2", "A"), row("Other")]
        const tree = new TreeList().init(rows, byParentId)
        const [R, other] = ["R", "Other"].map((id) => tree.find((n) => n.value.id === id))

        expect(tree.remove(R)).toBe(true)

        expect(names(tree)).toEqual(["Other"])
        expect(tree.roots).toEqual([other])
        expect(tree.remove(R)).toBe(false)
    })

    test("takes the removed node out of its parent's children and keeps its siblings", () => {
        const rows = [row("R"), row("A", "R"), row("B", "R"), row("A1", "A"), row("A2", "A"), row("B1", "B")]
        const tree = new TreeList().init(rows, byParentId)
        const [R, A] = ["R", "A"].map((id) => tree.find((n) => n.value.id === id))

        R.remove(A)

        expect(names(tree)).toEqual(["R", "B", "B1"])
        expect(names(R.children)).toEqual(["B"])
    })
})
