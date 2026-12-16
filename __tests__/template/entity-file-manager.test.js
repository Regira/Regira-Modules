import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"
import { createApp, defineComponent, nextTick, reactive } from "vue"
import { readFileSync } from "fs"
import { dirname, join, resolve } from "path"
import { fileURLToPath } from "url"

const templateRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../_template")

// The generated file manager: the path rules (framework-free) and the composable over the generated useEntityAttachments.
// jsdom has no object URLs, so the test hands them out; the model is the link row's own shape.
vi.mock("@regira/modules/utilities/file-utility", () => ({ browse: vi.fn(), fileToBlob: vi.fn(), saveAs: vi.fn() }))
vi.mock("@regira/modules/utilities/promise-utility", () => ({ enqueue: vi.fn() }))
vi.mock("@regira/modules/vue/http", () => ({ useAxios: vi.fn() }))
vi.mock("../../_template/entity-attachments/data/Entity", () => {
    class Link {
        id = 0
        _deleted = false
        get fileName() {
            return this.attachment?.fileName
        }
        set fileName(v) {
            ;(this.attachment ??= {}).fileName = v
        }
        static create(v) {
            const item = Object.assign(new Link(), v)
            if (item.id > 0 && item.fileName && !item.newFileName) item.newFileName = item.fileName
            return item
        }
    }
    return { default: Link }
})
vi.mock("../../_template/entity-attachments/attachments/Entity", () => ({ default: class {} }))

const paths = await import("../../_template/entity-attachments/data/paths")
const { useFileManager, iconOf } = await import("../../_template/entity-attachments/explorer/file-manager")

// a stored row (id > 0) edits newFileName; a staged one (id < 0) its fileName
const stored = (id, path, more) => ({ id, newFileName: path, attachment: { fileName: path }, _deleted: false, ...more })
const staged = (id, path) => ({
    id,
    attachment: { fileName: path },
    _deleted: false,
    get fileName() {
        return this.attachment.fileName
    },
    set fileName(v) {
        this.attachment.fileName = v
    },
})
const named = (name) => Object.assign(new Blob([name]), { name })

describe("generated paths.ts", () => {
    test("normalises a path the way the API stores it", () => {
        expect(paths.normalizePath("\\contracts//2026/./../nda.pdf/")).toBe("contracts/2026/nda.pdf")
        expect(paths.normalizePath("/a/b/")).toBe("a/b")
        expect(paths.normalizePath(undefined)).toBe("")
        expect(paths.splitPath("a/b/c.pdf")).toEqual({ folder: "a/b", name: "c.pdf" })
        expect(paths.splitPath("c.pdf")).toEqual({ folder: "", name: "c.pdf" })
        expect(paths.joinPath("", "a", undefined, "b.pdf")).toBe("a/b.pdf")
    })

    test("refuses a name the API would drop or split", () => {
        for (const name of ["", "  ", "a/b", "a\\b", ".", ".."]) expect(paths.validateName(name)).toBe("nameInvalid")
        expect(paths.validateName(" report.pdf ")).toBeUndefined()
    })

    test("reads and writes a stored row's newFileName and a staged row's fileName", () => {
        const a = stored(1, "a/x.pdf")
        const b = staged(-1, "y.pdf")
        paths.setRowPath(a, "b/x.pdf")
        paths.setRowPath(b, "b/y.pdf")
        expect(a.newFileName).toBe("b/x.pdf")
        expect(b.attachment.fileName).toBe("b/y.pdf")
        expect([a, b].map(paths.rowPath)).toEqual(["b/x.pdf", "b/y.pdf"])
    })

    test("derives every folder, ancestors included, merging names that differ by case", () => {
        const rows = [stored(1, "contracts/2026/nda.pdf"), stored(2, "Contracts/offer.docx"), stored(3, "top.pdf")]
        expect(paths.allFolders(rows, ["drafts", "contracts/2026/signed"])).toEqual([
            "contracts",
            "contracts/2026",
            "contracts/2026/signed",
            "drafts",
        ])
    })

    test("lists a folder's subfolders with their counts and its files in array order", () => {
        const rows = [
            stored(1, "a/z.pdf"),
            stored(2, "a/b/x.pdf"),
            stored(3, "a/b/y.pdf", { _deleted: true }),
            stored(4, "a/c.pdf"),
            stored(5, "root.pdf"),
        ]
        const { folders, files } = paths.listFolder(rows, "A", ["a/empty"])
        expect(folders).toEqual([
            { path: "a/b", name: "b", count: 1, total: 2 },
            { path: "a/empty", name: "empty", count: 0, total: 0 },
        ])
        expect(files.map((row) => row.id)).toEqual([1, 4])
    })

    test("makes a path unique before its extension, ignoring case, deleted rows and the row itself", () => {
        const self = stored(1, "a/nda.pdf")
        const rows = [self, stored(2, "a/NDA (2).pdf"), stored(3, "a/nda (3).pdf", { _deleted: true })]
        expect(paths.uniquePath(rows, "a/nda.pdf", self)).toBe("a/nda.pdf")
        expect(paths.uniquePath(rows, "a/nda.pdf")).toBe("a/nda (3).pdf")
        expect(paths.uniquePath(rows, "a/nda.pdf", undefined, ["a/nda (3).pdf"])).toBe("a/nda (4).pdf")
        expect(paths.uniquePath(rows, "a/.env")).toBe("a/.env")
        expect(paths.uniqueFolder(rows, "A", [])).toBe("A (2)")
        expect(paths.uniqueFolder([], "v1.2", ["v1.2"])).toBe("v1.2 (2)")
    })

    test("moves files into a folder, keeping their names and making them unique there", () => {
        const rows = [stored(1, "a/x.pdf"), staged(-1, "x.pdf"), stored(2, "b/x.pdf")]
        expect(paths.moveRows(rows, [rows[0], rows[1]], "b")).toBeUndefined()
        expect(rows.map(paths.rowPath)).toEqual(["b/x (2).pdf", "b/x (3).pdf", "b/x.pdf"])
    })

    test("renames a folder on every row below it, deleted ones too, and leaves the rest", () => {
        const rows = [stored(1, "a/b/x.pdf"), stored(2, "a/b/c/y.pdf", { _deleted: true }), stored(3, "a/bc.pdf")]
        expect(paths.renameFolder(rows, "a/B", "d")).toBeUndefined()
        expect(rows.map(paths.rowPath)).toEqual(["d/x.pdf", "d/c/y.pdf", "a/bc.pdf"])
    })

    test("refuses a folder move into itself and a change past 256 characters, changing nothing", () => {
        const rows = [stored(1, "a/x.pdf")]
        expect(paths.renameFolder(rows, "a", "a/b")).toBe("moveIntoSelf")
        expect(paths.renameFolder(rows, "a", "x".repeat(251))).toBe("pathTooLong")
        expect(paths.moveRows(rows, rows, "x".repeat(251))).toBe("pathTooLong")
        expect(paths.rowPath(rows[0])).toBe("a/x.pdf")
        expect(paths.renameFolder(rows, "a", "x".repeat(250))).toBeUndefined()
    })
})

function mount(props, emit = () => {}) {
    let manager
    createApp(
        defineComponent({
            setup() {
                manager = useFileManager({ props, emit })
                return () => null
            },
        })
    ).mount(document.createElement("div"))
    return manager
}
const names = (manager) => manager.entries.value.map((e) => (e.kind === "folder" ? e.name + "/" : e.name))

describe("generated useFileManager", () => {
    beforeEach(() => {
        let n = 0
        URL.createObjectURL = vi.fn(() => `blob:staged-${++n}`)
        URL.revokeObjectURL = vi.fn()
    })
    afterEach(() => {
        delete URL.createObjectURL
        delete URL.revokeObjectURL
    })

    test("uploads land in the current folder, under unique names, after the rows that were there", () => {
        const emit = vi.fn()
        const manager = mount(reactive({ modelValue: [stored(1, "docs/a.pdf"), stored(2, "b.pdf")] }), emit)
        manager.open("DOCS")
        expect(manager.folder.value).toBe("docs")

        manager.upload([named("a.pdf"), named("a.pdf"), named("c.pdf")])

        const rows = manager.items.value
        expect(rows.map(paths.rowPath)).toEqual(["docs/a.pdf", "b.pdf", "docs/a (2).pdf", "docs/a (3).pdf", "docs/c.pdf"])
        expect(rows.map((row) => row.sortOrder)).toEqual([0, 1, 2, 3, 4])
        expect(names(manager)).toEqual(["a.pdf", "a (2).pdf", "a (3).pdf", "c.pdf"])
        expect(emit).toHaveBeenLastCalledWith("update:modelValue", rows)
    })

    test("a file dropped on a folder row lands in that folder", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "docs/a.pdf")] }))
        manager.handleDrop("docs", { dataTransfer: { files: [named("b.pdf")] } })
        expect(manager.items.value.map(paths.rowPath)).toEqual(["docs/a.pdf", "docs/b.pdf"])
    })

    test("a move keeps the array order and sortOrder, and the folder it empties stays in the form", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "a/x.pdf", { sortOrder: 0 }), stored(2, "y.pdf", { sortOrder: 1 })] }))
        const [x, y] = manager.items.value
        manager.open("a")
        manager.move(manager.entries.value[0], "")

        expect(manager.items.value).toEqual([x, y])
        expect([x.sortOrder, y.sortOrder]).toEqual([0, 1])
        expect(x.newFileName).toBe("x.pdf")
        manager.open("")
        expect(names(manager)).toEqual(["a/", "x.pdf", "y.pdf"])
        expect(manager.entries.value[0]).toMatchObject({ count: 0, total: 0 })
    })

    test("a drag onto a folder moves the folder there, with the files below it", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "a/x.pdf"), stored(2, "b/y.pdf")] }))
        const [a] = manager.entries.value
        manager.handleDragStart(a, { dataTransfer: { setData: vi.fn() } })
        manager.handleDrop("b", { dataTransfer: { files: [] } })

        expect(manager.items.value.map(paths.rowPath)).toEqual(["b/a/x.pdf", "b/y.pdf"])
        expect(manager.dragged.value).toBeUndefined()
    })

    test("a folder cannot move into its own subfolder", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "a/b/x.pdf")] }))
        manager.move(manager.entries.value[0], "a/b")
        expect(manager.error.value).toBe("moveIntoSelf")
        expect(paths.rowPath(manager.items.value[0])).toBe("a/b/x.pdf")
    })

    test("renaming the open folder follows it, and a taken name gets a suffix", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "a/x.pdf"), stored(2, "b/y.pdf")] }))
        manager.open("a")
        manager.createFolder("sub")
        manager.renameFolder("a", "b")

        expect(manager.items.value.map(paths.rowPath)).toEqual(["b (2)/x.pdf", "b/y.pdf"])
        expect(manager.folder.value).toBe("b (2)")
        expect(names(manager)).toEqual(["sub/", "x.pdf"])
    })

    test("renaming a file changes its last segment only, and a refused name changes nothing", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "a/x.pdf")] }))
        const [row] = manager.items.value
        manager.renameFile(row, "z/y.pdf")
        expect(manager.error.value).toBe("nameInvalid")
        manager.renameFile(row, " y.pdf ")
        expect(manager.error.value).toBeUndefined()
        expect(row.newFileName).toBe("a/y.pdf")
    })

    test("a created folder is form-only until it holds a file", () => {
        const emit = vi.fn()
        const manager = mount(reactive({ modelValue: [] }), emit)
        expect(manager.createFolder("Drafts")).toBe("Drafts")
        expect(manager.createFolder("drafts")).toBe("drafts (2)")
        expect(emit).not.toHaveBeenCalled()
        expect(names(manager)).toEqual(["Drafts/", "drafts (2)/"])

        manager.toggleRemoveFolder("drafts (2)")
        expect(names(manager)).toEqual(["Drafts/"])
    })

    test("deleting a folder marks every file below it, and restoring brings them back", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "a/x.pdf"), stored(2, "a/b/y.pdf"), stored(3, "z.pdf")] }))
        manager.toggleRemoveFolder("a")
        expect(manager.items.value.map((row) => row._deleted)).toEqual([true, true, false])
        expect(manager.entries.value[0]).toMatchObject({ path: "a", count: 0, total: 2 })

        manager.toggleRemoveFolder("a")
        expect(manager.items.value.map((row) => row._deleted)).toEqual([false, false, false])
    })

    test("a restored file whose path was taken meanwhile comes back under a unique one", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "x.pdf")] }))
        const [row] = manager.items.value
        manager.toggleRemove(row)
        manager.upload([named("x.pdf")])
        manager.toggleRemove(row)

        expect(row._deleted).toBe(false)
        expect(manager.items.value.map(paths.rowPath)).toEqual(["x (2).pdf", "x.pdf"])
    })

    test("read-only ignores every change", () => {
        const emit = vi.fn()
        const manager = mount(reactive({ modelValue: [stored(1, "a/x.pdf")], readonly: true }), emit)
        const [row] = manager.items.value
        const [a] = manager.entries.value
        manager.upload([named("y.pdf")])
        manager.createFolder("b")
        manager.renameFile(row, "y.pdf")
        manager.renameFolder("a", "b")
        manager.move(a, "")
        manager.toggleRemove(row)
        manager.toggleRemoveFolder("a")
        manager.handleDragStart(a, { dataTransfer: { setData: vi.fn() } })
        manager.handleDrop("", { dataTransfer: { files: [named("z.pdf")] } })

        expect(manager.items.value).toEqual([row])
        expect(row).toMatchObject({ newFileName: "a/x.pdf", _deleted: false })
        expect(names(manager)).toEqual(["a/"])
        expect(emit).not.toHaveBeenCalled()
    })

    test("replacing a file keeps it in its folder, under the new file's name made unique there", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "a/x.pdf"), stored(2, "a/y.pdf"), staged(-1, "a/z.pdf")] }))
        const [x, , z] = manager.items.value
        manager.replace(x, named("y.pdf"))
        manager.replace(z, named("w.pdf"))

        expect(x.newFileName).toBe("a/y (2).pdf")
        expect(paths.rowPath(z)).toBe("a/w.pdf")
        expect(x.attachment._file.name).toBe("y.pdf")
    })

    test("a folder dropped back on its own row changes nothing and reports nothing", () => {
        const manager = mount(reactive({ modelValue: [stored(1, "a/x.pdf")] }))
        manager.handleDragStart(manager.entries.value[0], { dataTransfer: { setData: vi.fn() } })
        manager.handleDrop("a", { dataTransfer: { files: [] } })

        expect(manager.error.value).toBeUndefined()
        expect(paths.rowPath(manager.items.value[0])).toBe("a/x.pdf")
    })

    test("another owner's rows take the view back to the root, without the form-only folders", async () => {
        const props = reactive({ modelValue: [stored(1, "a/x.pdf", { objectId: 3 })] })
        const manager = mount(props)
        manager.open("a")
        manager.createFolder("drafts")

        // the same record, re-mapped after a save: the view stays
        props.modelValue = [stored(1, "a/x.pdf", { objectId: 3 })]
        await nextTick()
        expect([manager.folder.value, manager.extraFolders.value]).toEqual(["a", ["a/drafts"]])

        props.modelValue = [stored(9, "b/y.pdf", { objectId: 5 })]
        await nextTick()
        expect([manager.folder.value, manager.extraFolders.value]).toEqual(["", []])
        expect(names(manager)).toEqual(["b/"])
    })

    test("a file shows the icon of its type", () => {
        const file = (name) => ({ kind: "file", name })
        expect([iconOf({ kind: "folder" }), iconOf(file("a.PDF")), iconOf(file("b.doc")), iconOf(file("c.png")), iconOf(file(".xml"))]).toEqual([
            "folder",
            "pdf",
            "docx",
            "file",
            "file",
        ])
    })
})

describe("generated saveAll", () => {
    test("the owner's PUT carries the path of a newly uploaded file", async () => {
        const { enqueue } = await import("@regira/modules/utilities/promise-utility")
        const { fileToBlob } = await import("@regira/modules/utilities/file-utility")
        const { useAxios } = await import("@regira/modules/vue/http")
        const { updateWithAttachments } = await import("../../_template/entity-attachments/data/functions")
        enqueue.mockImplementation(async (tasks) => {
            for (const task of tasks) await task()
        })
        fileToBlob.mockImplementation(async (file, name) => named(name))
        useAxios.mockReturnValue({ upload: vi.fn(async () => ({ data: { item: { id: 9, objectId: 3, attachmentId: 90 } } })) })
        const row = staged(-1, "contracts/2026/nda.pdf")
        row.attachment._file = named("nda.pdf")
        const item = { id: 3, attachments: [row] }
        let sent
        await updateWithAttachments("/products", item, async () => {
            sent = item.attachments.map((x) => ({ id: x.id, newFileName: x.newFileName }))
            return item
        })

        expect(fileToBlob).toHaveBeenCalledWith(expect.any(Blob), "contracts/2026/nda.pdf")
        expect(sent).toEqual([{ id: 9, newFileName: "contracts/2026/nda.pdf" }])
    })
})

describe("generated download", () => {
    test("saves under the row's current name, without its folder", async () => {
        const { saveAs } = await import("@regira/modules/utilities/file-utility")
        const { useAxios } = await import("@regira/modules/vue/http")
        const { download } = await import("../../_template/entity-attachments/data/functions")
        const blob = new Blob(["pdf"])
        useAxios.mockReturnValue({ getFile: vi.fn(async () => blob) })

        await download(stored(7, "contracts/2026/nda.pdf", { uri: "/files/7", attachment: { fileName: "old.pdf" } }))
        await download(staged(-1, "drafts\\offer.docx"))

        expect(saveAs).toHaveBeenNthCalledWith(1, blob, "nda.pdf")
        expect(saveAs).toHaveBeenNthCalledWith(2, blob, "offer.docx")
    })
})

describe("generated file manager translations", () => {
    test("every refusal paths.ts reports is seeded by the shell", () => {
        const source = readFileSync(join(templateRoot, "entity-attachments", "data", "paths.ts"), "utf8")
        const errors = [...source.match(/export type PathError = ([^\n]+)/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])
        const translations = JSON.parse(readFileSync(join(templateRoot, "app-shell", "public", "data", "translations.json"), "utf8"))

        expect(errors).toEqual(["nameInvalid", "pathTooLong", "moveIntoSelf"])
        expect(errors.filter((key) => !(key in translations))).toEqual([])
    })
})
