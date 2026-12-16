import { computed, ref, watch } from "vue"
import { browse } from "@regira/modules/utilities/file-utility"
import type Entity from "../data/Entity"
import { download, useEntityAttachments } from "../data/functions"
import {
    MAX_PATH_LENGTH,
    allFolders,
    isBelow,
    joinPath,
    listFolder,
    moveRows,
    rebase,
    renameFolder as renameFolderRows,
    rowPath,
    samePath,
    setRowPath,
    splitPath,
    uniqueFolder,
    uniquePath,
    validateName,
    type FolderInfo,
    type PathError,
} from "../data/paths"

export type FolderEntry = FolderInfo & { kind: "folder" }
export type FileEntry = { kind: "file"; path: string; name: string; row: Entity }
export type Entry = FolderEntry | FileEntry

const fileIcons: Record<string, string> = { pdf: "pdf", doc: "docx", docx: "docx", xls: "xlsx", xlsx: "xlsx", zip: "zip", csv: "csv", xml: "xml" }
/** The icon key for an entry: a folder, a known file type, or the generic file. */
export function iconOf(entry: Entry): string {
    if (entry.kind === "folder") return "folder"
    const dot = entry.name.lastIndexOf(".")
    return (dot > 0 && fileIcons[entry.name.slice(dot + 1).toLowerCase()]) || "file"
}

// The file manager: the rows of useEntityAttachments (same staging, same flush on the parent's save) shown as
// folders. The current folder and the folders created in the form are view state; every change is an edit of a row's
// path. It never reorders the array, so the order the list view saved survives.
export function useFileManager({
    props,
    emit,
}: {
    props: { modelValue?: Array<Entity>; readonly?: boolean }
    emit: (e: "update:modelValue", v: Array<Entity>) => void
}) {
    const attachments = useEntityAttachments({ props, emit })
    const { items, sync } = attachments

    const folder = ref("") // the folder on screen; "" is the root
    // folders that exist in the form only: created and still empty, or emptied by a move. Not saved — there is no
    // folder record — so one still empty at the save is gone after a reload.
    const extraFolders = ref<Array<string>>([])
    const error = ref<PathError>() // the last refused change, as a translation key

    const folders = computed(() => allFolders(items.value, extraFolders.value))
    const listing = computed(() => listFolder(items.value, folder.value, extraFolders.value))
    const entries = computed<Array<Entry>>(() => [
        ...listing.value.folders.map((f): FolderEntry => ({ ...f, kind: "folder" })),
        ...listing.value.files.map((row): FileEntry => ({ kind: "file", path: rowPath(row), name: splitPath(rowPath(row)).name, row })),
    ])
    const breadcrumb = computed(() => {
        const parts = folder.value.split("/").filter(Boolean)
        return [{ path: "", name: "" }, ...parts.map((name, i) => ({ path: parts.slice(0, i + 1).join("/"), name }))]
    })

    // another record's rows (an owner id other than the one shown): its folders are not this record's — back to the
    // root, without the form-only folders. A re-map of the same record (after a save) keeps them, and so does the first
    // save of a new record, whose rows had no owner id yet.
    const ownerOf = (rows?: Array<Entity>) => rows?.find((row) => row.objectId != null)?.objectId
    watch(
        () => props.modelValue,
        (rows, previous) => {
            const was = ownerOf(previous)
            if (rows !== items.value && was != null && ownerOf(rows) !== was) {
                extraFolders.value = []
                folder.value = ""
            }
        }
    )
    // the rows under the current folder are gone: back to the root
    watch(folders, (all) => {
        if (folder.value && !all.some((f) => samePath(f, folder.value))) folder.value = ""
    })

    const refuse = (e?: PathError) => {
        error.value = e
        return !e
    }
    // a folder that loses its last file stays in the form, so it does not vanish under the cursor
    const keep = (...paths: Array<string>) => {
        for (const path of paths) if (path && !extraFolders.value.some((f) => samePath(f, path))) extraFolders.value.push(path)
    }
    const rebaseFolders = (from: string, to: string) => {
        extraFolders.value = extraFolders.value.map((f) => rebase(f, from, to) ?? f)
        folder.value = rebase(folder.value, from, to) ?? folder.value
    }

    function open(path: string) {
        folder.value = allFolders(items.value, extraFolders.value).find((f) => samePath(f, path)) ?? (path ? folder.value : "")
        error.value = undefined
    }

    /** Creates a folder in the current one; returns its path, or nothing when the name is refused. */
    function createFolder(name: string): string | undefined {
        if (props.readonly) return
        if (!refuse(validateName(name))) return
        const path = uniqueFolder(items.value, joinPath(folder.value, name.trim()), extraFolders.value)
        // the folder must leave room for a file in it: "/" and at least one character
        if (!refuse(path.length + 2 > MAX_PATH_LENGTH ? "pathTooLong" : undefined)) return
        keep(path)
        return path
    }

    /** Stages files in `toFolder` (the current one by default), each under a name no other file there has. */
    function upload(files: Array<Blob & { name?: string }>, toFolder = folder.value) {
        if (props.readonly || !files.length) return
        const reserved: Array<string> = []
        const accepted = files.filter((file) => {
            const path = uniquePath(items.value, joinPath(toFolder, file.name || "file"), undefined, reserved)
            if (path.length > MAX_PATH_LENGTH) return false
            reserved.push(path)
            return true
        })
        refuse(accepted.length < files.length ? "pathTooLong" : undefined)
        if (!accepted.length) return
        attachments.handleBrowse(accepted) // appends the staged rows, in this order
        items.value.slice(-accepted.length).forEach((row, i) => setRowPath(row, reserved[i]!))
        sync()
    }
    async function triggerUpload(toFolder = folder.value) {
        upload(await browse({ multiple: true }), toFolder)
    }

    function renameFile(row: Entity, name: string) {
        if (props.readonly) return
        if (!refuse(validateName(name))) return
        const current = rowPath(row)
        const wanted = joinPath(splitPath(current).folder, name.trim())
        if (wanted === current) return
        const path = samePath(wanted, current) ? wanted : uniquePath(items.value, wanted, row)
        if (!refuse(path.length > MAX_PATH_LENGTH ? "pathTooLong" : undefined)) return
        setRowPath(row, path)
        sync()
    }

    // re-files a folder under `to` (made unique), with every row below it and the form's folders below it
    function refileFolder(from: string, to: string) {
        const target = uniqueFolder(items.value, to, extraFolders.value, samePath(from, to) ? from : undefined)
        if (!refuse(renameFolderRows(items.value, from, target))) return
        keep(splitPath(from).folder) // the parent the folder leaves
        rebaseFolders(from, target)
        sync()
    }
    function renameFolder(path: string, name: string) {
        if (props.readonly) return
        if (!refuse(validateName(name))) return
        const to = joinPath(splitPath(path).folder, name.trim())
        if (to !== path) refileFolder(path, to)
    }

    /** Moves a file or a folder into `toFolder`. */
    function move(entry: Entry, toFolder: string) {
        if (props.readonly) return
        if (entry.kind === "file") {
            if (samePath(splitPath(entry.path).folder, toFolder)) return
            if (!refuse(moveRows(items.value, [entry.row], toFolder))) return
            keep(splitPath(entry.path).folder)
            sync()
            return
        }
        // already there, or dropped back on its own row (a short drag): nothing to do
        if (samePath(splitPath(entry.path).folder, toFolder) || samePath(toFolder, entry.path)) return
        if (!refuse(isBelow(toFolder, entry.path) ? "moveIntoSelf" : undefined)) return
        refileFolder(entry.path, joinPath(toFolder, entry.name))
    }

    // Replace swaps the file and keeps the row in its folder: the row takes the new file's name there, made unique (the
    // list's replace takes the bare name). A name that would not fit keeps the row's current one.
    function replace(row: Entity, file: Blob & { name?: string }) {
        if (props.readonly) return
        const { folder: at, name } = splitPath(rowPath(row))
        attachments.handleReplace(row, file)
        const path = uniquePath(items.value, joinPath(at, splitPath(file.name).name || name), row)
        setRowPath(row, refuse(path.length > MAX_PATH_LENGTH ? "pathTooLong" : undefined) ? path : joinPath(at, name))
        sync()
    }
    async function triggerReplace(row: Entity) {
        const [file] = await browse({ multiple: false })
        if (file) replace(row, file)
    }

    // delete is undoable until the save; a restored file whose path another file took meanwhile gets a unique one
    function toggleRemove(row: Entity) {
        if (props.readonly) return
        if (row._deleted) setRowPath(row, uniquePath(items.value, rowPath(row), row))
        row._deleted = !row._deleted
        sync()
    }
    /** Marks every file below the folder for deletion — or, when all of them are, restores them. An empty folder goes. */
    function toggleRemoveFolder(path: string) {
        if (props.readonly) return
        const below = items.value.filter((row) => isBelow(rowPath(row), path))
        if (!below.length) {
            extraFolders.value = extraFolders.value.filter((f) => !samePath(f, path) && !isBelow(f, path))
            return
        }
        const restore = below.every((row) => row._deleted)
        for (const row of below) {
            if (restore) setRowPath(row, uniquePath(items.value, rowPath(row), row))
            row._deleted = !restore
        }
        sync()
    }

    // Drag and drop — native HTML5. An entry dragged inside the manager is held here; a drop that carries no held entry
    // brings files from the OS and stages them in the folder it lands on.
    const dragged = ref<Entry>()
    function handleDragStart(entry: Entry, e: DragEvent) {
        dragged.value = entry
        e.dataTransfer?.setData("text/plain", entry.path) // Firefox refuses to start a drag without data
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"
    }
    function handleDragEnd() {
        dragged.value = undefined
    }
    function handleDrop(toFolder: string, e: DragEvent) {
        const entry = dragged.value
        dragged.value = undefined
        if (props.readonly) return
        if (entry) move(entry, toFolder)
        else upload(Array.from(e.dataTransfer?.files ?? []), toFolder)
    }

    return {
        items,
        sync,
        folder,
        folders,
        extraFolders,
        entries,
        breadcrumb,
        error,
        dragged,
        open,
        createFolder,
        upload,
        triggerUpload,
        renameFile,
        renameFolder,
        move,
        toggleRemove,
        toggleRemoveFolder,
        replace,
        triggerReplace,
        download,
        handleDragStart,
        handleDragEnd,
        handleDrop,
    }
}
