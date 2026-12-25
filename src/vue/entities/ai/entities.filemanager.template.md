# Regira Entities — File Manager Template (scaffold)

The **file manager** of the shared `entity-attachments` slice: the owner's files shown as **folders** — browse,
create, rename and move folders, move and rename files, upload into a folder, delete and restore — next to the plain
list of [entities.attachments.template.md](entities.attachments.template.md). It binds the same `v-model`
(`item.attachments`), stages offline in the same way and is saved by the same flush helpers, so a host switches views
by changing one tag in its form tab. `scaffold.mjs --attachments` writes both views; this guide holds the
file manager's source, the attachments guide the rest of the slice (the models, `data/functions.ts`, the list view and
the host wiring, which this view shares).

```vue
<!-- details/Form.vue — the files tab, as folders -->
<template #files><FileManager v-model="item.attachments" :readonly="readonly" /></template>
<!-- import { FileManager } from "../../entity-attachments" -->
```

**Which view.** The list is the tool for a few ordered pictures: it owns drag-to-reorder, and the first file is the
owner's primary one. The file manager is the tool for documents in folders; it never reorders the rows, so the order
the list saved survives, and its drag and drop moves files between folders instead.

## The folder is part of the file name

The API stores a file's client name as a path — `contracts/2026/nda.pdf` in `Attachment.FileName` — and writing a
different name re-files it, without touching the stored bytes (the storage key, `Identifier`, plays no part and never
reaches the client). So every change here is an edit of a row's path: `newFileName` on a stored row, `fileName` on a
staged one, sent by the same owner `PUT` that applies a rename in the list. No API change and no host change.

**Folders are derived, never stored.** The folder tree is computed from the paths of the rows: `contracts/2026/nda.pdf`
implies `contracts` and `contracts/2026`. There is no folder record on the client or the server, so:

- **An empty folder exists only in the form.** `New folder` adds it to a list the view holds, so the user can create it
  and then drop files in; the row says "Empty — not saved until it holds a file". A folder still empty at the save is
  not sent, because there is nothing to send, and is gone after a reload.
- **A folder that loses its last file** stays in the form, so it does not vanish under the cursor, and is gone after a
  reload.

**Path rules** — one framework-free file, `data/paths.ts`, holds them all:

| Rule                                                                                                                                                                                                              | Reason                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| A path is normalised as the API does it: forward slashes, no leading or trailing separator, no empty, `.` or `..` segment                                                                                         | The client predicts what the server stores, so a moved file does not show up elsewhere after the save                  |
| A folder or file name cannot be empty, contain `/` or `\`, or be `.` or `..`                                                                                                                                      | The server drops such segments silently                                                                                |
| A path is unique among the owner's rows not marked for deletion; an upload, move or rename that would collide gets ` (2)`, ` (3)`, … before the extension, and a folder that would collide gets it after its name | Two files on one path share a download URL (`GET {objectId}/files/{*fileName}`), and only the first is reachable by it |
| Names compare without regard to case                                                                                                                                                                              | The API compares with the database's collation, which on SQL Server ignores case by default                            |
| A change that makes any path longer than 256 characters is refused with a message                                                                                                                                 | The `FileName` column holds 256, folders included; a folder rename can push a deep file over it                        |
| A folder cannot be moved into itself or one of its own subfolders                                                                                                                                                 | —                                                                                                                      |

A restored file whose path another file took in the meantime gets a unique one as it comes back. A form-only folder belongs to the
record on screen: when the host loads another owner's rows, the view goes back to the root without them. Existing data with
two files on one path shows both (rows are keyed by id) and renames neither until the user touches one.

**What the user does:**

| Action          | How                                                                                                                                                                 | What changes in the data                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Open a folder   | Click its name, or double-click its row; the breadcrumb goes back up                                                                                                | Nothing: the current folder is view state                                      |
| Create a folder | `New folder`, type a name, Enter                                                                                                                                    | Nothing until a file lands in it                                               |
| Upload          | `Upload`, or drop on the pane or click its hint: lands in the current folder. Drop on a folder row: lands in that folder                                            | A staged row whose path is `{folder}/{name}`                                   |
| Move            | Drag a file or folder onto a folder row or a breadcrumb segment, or its move action, which opens a folder picker (the path that works without a mouse and on touch) | The row's folder part; a folder move rewrites the prefix of every row below it |
| Rename          | Its rename action: inline edit of the last segment only (Enter or leaving the field applies, Escape cancels)                                                        | A file's last segment; a folder's prefix on every row below it                 |
| Delete a file   | The row stays, struck through, with a restore action until the save                                                                                                 | `_deleted`, as in the list                                                     |
| Delete a folder | A confirm that says how many files go with it; the folder then shows as deleted, and its restore brings them all back                                               | `_deleted` on every row below it                                               |
| Replace         | As in the list; the file keeps its folder and takes the new file's name there, made unique                                                                          | The row's last segment, and the staged file                                    |
| Download        | As in the list; saved under the file's name, without its folder                                                                                                     | —                                                                              |
| Read-only       | Browse and download only                                                                                                                                            | —                                                                              |

A file shows the icon of its type where the icon map has one (`pdf`, `docx`, `xlsx`, `zip`, `csv`, `xml`) and the
generic file icon otherwise. `folder`, `folderOpen`, `folderNew` and `restore` are registered in both icon sets, so the
view renders under `iconPlugin({ source: "fa" })` as well.

**Saving.** Unchanged: the owner's `insert`/`update` overrides call `insertWithAttachments` /
`updateWithAttachments`. A new file's folder travels as its multipart file name, and `saveAll` also sets the row's
`newFileName` to its path once it is uploaded, so the owner's `PUT` that always follows states the path again — the
folder does not depend on the browser sending a `/` in a multipart file name untouched. A host that sends its files
inline (_Files in the creating request_, `entities.patterns`) needs nothing either: `newFileName` already carries the
path.

**Binding.** `update:modelValue` always emits the view's own array, mutated in place: an upload after a move pushes into the array emitted before. The view keeps a copy of the array it is given and watches for another one, so a host that adds rows itself assigns a new array (`rows.value = [...rows.value, ...added]`); a `push` can go unseen. The view orders a new array by `sortOrder`, so give each added row the next one (`const next = Math.max(-1, ...rows.value.map((x) => x.sortOrder ?? 0)) + 1`, then `x.sortOrder = next + i`) and a negative `id` no other row has, as the view does for a picked file. A host that derives state from it watches it deeply (`{ deep: true }`; a shallow `watch` sees only the first emit) and compares arrays with `toRaw`, since the emitted array is a reactive proxy.

**Styling.** The view renders the library's class contract (`vue/ui` → `ui.customize`): the pane is an `rg-surface`
holding an `entity-list` with one `entity-list__row` per folder or file (`entity-list__title`, `entity-list__detail`),
each with an `rg-avatar rg-avatar--sm` icon and quiet `btn-link` actions; the state classes `is-deleted` (marked for
deletion), `is-dragging` (the entry being dragged) and `rg-accent-bg` (a drop target under the pointer). With
`@regira/modules/theme.css` it takes the theme's look; without it, plain Bootstrap. It mints no class of its own —
restyle it through those hooks, or edit the copy, which is yours.

**Scope.** The view works on the `attachments` array the owner already loaded (no paging, no virtualisation), which
suits an owner with up to a few hundred files. Every file is a link row of one owner: no shared drive, no move to
another owner, no permissions per folder.

> **Shared slice — copied verbatim.** Like the rest of `entity-attachments`, these files are yours once scaffolded;
> an app that scaffolded the slice before the file manager existed copies the five files below, the `FileManager`
> export in `index.ts` and in `data/functions.ts` the `newFileName` line of `saveAll` and
> `download`, or rescaffolds with `scaffold.mjs --attachments --force`, which also rewrites a
> `data/Entity.ts` the app extended.

The view's texts are seeded in the shell's `translations.json` (`newFolder`, `upload`, `create`, `close`, `rename`,
`moveTo`, `fileCount`, `emptyFolder`, `notSavedYet`, `deleteFolder`, `dropFilesHere`, and the refusals `nameInvalid`,
`pathTooLong`, `moveIntoSelf`).

An extra field on the link goes in the `extra` slot, as with the list: it renders in each file's row with
`{ row, readonly, change }`; call `change()` after an edit.

## `data/paths.ts`

The path rules. Framework-free: it imports nothing from Vue.

```ts
import type Entity from "./Entity"

// A file's folder is part of its name: the API stores `contracts/2026/nda.pdf` as the file name, and writing another
// name re-files it. Folders are never stored — they are derived from the paths of the rows. Framework-free: nothing
// here imports Vue.

/** The API's `FileName` column holds 256 characters, folders included. */
export const MAX_PATH_LENGTH = 256

/** The translation keys a refused change reports. */
export type PathError = "nameInvalid" | "pathTooLong" | "moveIntoSelf"

export type FolderInfo = {
    /** the folder's full path, in the spelling first met */
    path: string
    /** its last segment */
    name: string
    /** files below it, at any depth, not marked for deletion */
    count: number
    /** files below it, at any depth, deleted ones included */
    total: number
}

const key = (path: string) => path.toLowerCase() // the API's collation ignores case by default
/** Two paths name the same file or folder when they differ only by case. */
export const samePath = (a: string, b: string) => key(a) === key(b)
/** Whether `path` lies below `folder` (at any depth); every path lies below the root, `""`. */
export const isBelow = (path: string, folder: string) => !folder || key(path).startsWith(key(folder) + "/")

/** What the API stores for a name: forward slashes, no leading or trailing separator, no empty, `.` or `..` segment. */
export function normalizePath(path?: string): string {
    return (path ?? "")
        .replace(/\\/g, "/")
        .split("/")
        .filter((s) => s && s !== "." && s !== "..")
        .join("/")
}
export function splitPath(path?: string): { folder: string; name: string } {
    const p = normalizePath(path)
    const i = p.lastIndexOf("/")
    return i < 0 ? { folder: "", name: p } : { folder: p.slice(0, i), name: p.slice(i + 1) }
}
export function joinPath(...parts: Array<string | undefined>): string {
    return normalizePath(parts.filter(Boolean).join("/"))
}

// A stored row edits newFileName (applied by the owner's PUT); a staged row edits fileName — the rule ListItem.vue and
// saveAll follow.
export function rowPath(row: Entity): string {
    return normalizePath(row.id > 0 ? row.newFileName || row.fileName : row.fileName)
}
export function setRowPath(row: Entity, path: string): void {
    if (row.id > 0) row.newFileName = path
    else row.fileName = path
}

/** A folder or file name: not empty, no `/` or `\`, not `.` or `..`. Returns the error, or nothing when it is valid. */
export function validateName(name?: string): PathError | undefined {
    const n = name?.trim() ?? ""
    if (!n || /[\\/]/.test(n) || n === "." || n === "..") return "nameInvalid"
}

/** Every folder the rows imply (each ancestor of each path) and the extra ones the form holds, sorted. */
export function allFolders(rows: Array<Entity>, extraFolders: Array<string> = []): Array<string> {
    const found = new Map<string, string>()
    const add = (folder: string) => {
        const parts = normalizePath(folder).split("/").filter(Boolean)
        for (let i = 1; i <= parts.length; i++) {
            const path = parts.slice(0, i).join("/")
            if (!found.has(key(path))) found.set(key(path), path)
        }
    }
    rows.forEach((row) => add(splitPath(rowPath(row)).folder))
    extraFolders.forEach(add)
    return [...found.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
}

/** The subfolders and files directly in `folder` (`""` is the root). Files keep the array order. */
export function listFolder(
    rows: Array<Entity>,
    folder: string,
    extraFolders: Array<string> = []
): { folders: Array<FolderInfo>; files: Array<Entity> } {
    const folders = allFolders(rows, extraFolders)
        .filter((path) => samePath(splitPath(path).folder, folder))
        .map((path) => {
            const below = rows.filter((row) => isBelow(rowPath(row), path))
            return { path, name: splitPath(path).name, count: below.filter((row) => !row._deleted).length, total: below.length }
        })
    const files = rows.filter((row) => samePath(splitPath(rowPath(row)).folder, folder))
    return { folders, files }
}

// `report.pdf` → `report (2).pdf`; a folder has no extension (`v1.2` → `v1.2 (2)`)
function withSuffix(path: string, n: number, isFile: boolean) {
    const { folder, name } = splitPath(path)
    const dot = isFile ? name.lastIndexOf(".") : -1
    const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""]
    return joinPath(folder, `${base} (${n})${ext}`)
}

/**
 * `path`, or `path` with ` (2)`, ` (3)`, … before its extension, so that no other row that is not marked for deletion
 * has it: two files on one path share a download URL, and only the first is reachable by it. `except` is the row being
 * renamed or moved; `reserved` holds paths already handed out in the same change.
 */
export function uniquePath(rows: Array<Entity>, path: string, except?: Entity, reserved: Iterable<string> = []): string {
    const taken = new Set([...rows.filter((row) => row !== except && !row._deleted).map((row) => key(rowPath(row))), ...[...reserved].map(key)])
    let result = normalizePath(path)
    for (let n = 2; taken.has(key(result)); n++) result = withSuffix(path, n, true)
    return result
}

/** `path`, or `path (2)`, … so that it names no other folder. `except` is the folder being renamed (a change of case). */
export function uniqueFolder(rows: Array<Entity>, path: string, extraFolders: Array<string> = [], except?: string): string {
    const taken = new Set(
        allFolders(rows, extraFolders)
            .filter((f) => !except || !samePath(f, except))
            .map(key)
    )
    let result = normalizePath(path)
    for (let n = 2; taken.has(key(result)); n++) result = withSuffix(path, n, false)
    return result
}

/** `path` with its `from` prefix replaced by `to`, or nothing when it does not lie in `from` (nor is it). */
export function rebase(path: string, from: string, to: string): string | undefined {
    if (samePath(path, from)) return to
    if (from && isBelow(path, from)) return joinPath(to, path.slice(from.length + 1))
}

/** Moves files into `toFolder`, keeping their names (made unique there). Nothing changes when one would not fit. */
export function moveRows(rows: Array<Entity>, moving: Array<Entity>, toFolder: string): PathError | undefined {
    const reserved: Array<string> = []
    const targets = moving.map((row) => {
        const current = rowPath(row)
        const wanted = joinPath(toFolder, splitPath(current).name)
        const path = samePath(splitPath(current).folder, toFolder) ? current : uniquePath(rows, wanted, row, reserved)
        reserved.push(path)
        return path
    })
    if (targets.some((path) => path.length > MAX_PATH_LENGTH)) return "pathTooLong"
    moving.forEach((row, i) => setRowPath(row, targets[i]!))
}

/**
 * Re-files every row below `from` under `to` — a folder rename, or a move (`to` in another folder). The caller makes
 * `to` unique among the folders. Deleted rows move too, so a restore brings them back where the folder now is.
 */
export function renameFolder(rows: Array<Entity>, from: string, to: string): PathError | undefined {
    if (!samePath(from, to) && isBelow(to, from)) return "moveIntoSelf"
    const below = rows.filter((row) => isBelow(rowPath(row), from))
    const targets = below.map((row) => rebase(rowPath(row), from, to)!)
    if (targets.some((path) => path.length > MAX_PATH_LENGTH)) return "pathTooLong"
    below.forEach((row, i) => setRowPath(row, targets[i]!))
}
```

## `explorer/file-manager.ts`

`useFileManager({ props, emit })` wraps `useEntityAttachments` for the rows and adds the current folder, the form's
extra folders, the entries of the current folder, and the actions. Every mutation is guarded on `readonly`.

```ts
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
```

## `explorer/FileManager.vue`

The toolbar, the breadcrumb and the pane, a `FileDropZone`. Props: `modelValue`, `readonly`; the `extra` slot as in the list.

```vue
<template>
    <FormSection :title="$t('files')">
        <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <!-- each segment is a drop target, so a file or folder can move up -->
            <nav class="flex-grow-1 text-truncate" :aria-label="$t('files')">
                <ol class="breadcrumb mb-0 flex-nowrap">
                    <li
                        v-for="(crumb, i) in breadcrumb"
                        :key="crumb.path"
                        class="breadcrumb-item text-truncate"
                        :class="{ active: i === breadcrumb.length - 1 }"
                        @dragover.prevent
                        @drop.prevent.stop="handleDrop(crumb.path, $event)"
                    >
                        <span v-if="i === breadcrumb.length - 1" aria-current="page">
                            <Icon v-if="i > 0" name="folderOpen" class="me-1" />{{ crumb.name || $t("files") }}
                        </span>
                        <a
                            v-else
                            href="#"
                            class="link-body-emphasis link-underline-opacity-0 link-underline-opacity-100-hover"
                            @click.prevent="open(crumb.path)"
                            >{{ crumb.name || $t("files") }}</a
                        >
                    </li>
                </ol>
            </nav>
            <template v-if="!readonly">
                <!-- icon-only on a phone: the label goes, the name stays -->
                <button type="button" class="btn btn-outline-secondary" :aria-label="$t('newFolder')" @click="startCreate">
                    <Icon name="folderNew" /><span class="ms-1 d-none d-sm-inline">{{ $t("newFolder") }}</span>
                </button>
                <button type="button" class="btn btn-primary" :aria-label="$t('upload')" @click="triggerUpload()">
                    <Icon name="upload" /><span class="ms-1 d-none d-sm-inline">{{ $t("upload") }}</span>
                </button>
            </template>
        </div>

        <div v-if="creating" class="input-group mb-2">
            <span class="input-group-text"><Icon name="folderNew" /></span>
            <input
                ref="newFolderInput"
                v-model="newFolderName"
                class="form-control"
                maxlength="256"
                :aria-label="$t('newFolder')"
                @keydown.enter.prevent="create"
                @keydown.esc.prevent="creating = false"
            />
            <button type="button" class="btn btn-outline-secondary" @click="creating = false">{{ $t("cancel") }}</button>
            <button type="button" class="btn btn-primary" @click="create">{{ $t("create") }}</button>
        </div>

        <div v-if="error" class="alert alert-warning d-flex align-items-center py-2" role="alert">
            <span class="flex-grow-1">{{ $t(error) }}</span>
            <button type="button" class="btn-close" :aria-label="$t('close')" @click="error = undefined"></button>
        </div>

        <!-- the pane: files dropped on it land in the current folder (a read-only pane still takes the drop, so the
             browser never navigates to the file and unloads the form) -->
        <FileDropZone v-slot="{ isDropping }" @drop-files="upload">
            <!-- the pane tints while files from the OS are over it (not while a row is dragged inside it); the tint sits on
                 the list, since the surface paints its own background -->
            <div class="rg-surface">
                <div class="entity-list" :class="{ 'rg-accent-bg': isDropping && !readonly }">
                    <div class="row entity-list__header">
                        <div class="col-auto">
                            <span class="rg-avatar rg-avatar--sm invisible" aria-hidden="true"><Icon name="file" /></span>
                        </div>
                        <div class="col">{{ $t("name") }}</div>
                    </div>
                    <Entry
                        v-for="entry in entries"
                        :key="entry.kind + ':' + (entry.kind === 'file' ? entry.row.$id : entry.path)"
                        :entry="entry"
                        :readonly="readonly"
                        :is-dragging="dragged?.kind === entry.kind && dragged.path === entry.path"
                        @open="open(entry.path)"
                        @rename="rename(entry, $event)"
                        @move="moving = entry"
                        @remove="remove(entry)"
                        @replace="entry.kind === 'file' && triggerReplace(entry.row)"
                        @download="entry.kind === 'file' && download(entry.row)"
                        @dragstart="handleDragStart(entry, $event)"
                        @dragend="handleDragEnd"
                        @drop="handleDrop(entry.path, $event)"
                    >
                        <template v-if="$slots.extra && entry.kind === 'file'" #extra>
                            <slot name="extra" :row="entry.row" :readonly="readonly" :change="sync" />
                        </template>
                    </Entry>
                    <div v-if="!entries.length && readonly" class="entity-list__detail text-center p-3">{{ $t("noResults") }}</div>
                    <div v-if="!readonly" class="entity-list__detail text-center p-3" style="cursor: pointer" @click="triggerUpload()">
                        {{ $t("dropFilesHere", { folder: currentName || $t("files") }) }}
                    </div>
                </div>
            </div>
        </FileDropZone>

        <FolderPicker :is-visible="!!moving" :folders="folders" :entry="moving" :title="$t('moveTo')" @select="moveTo" @close="moving = undefined" />
        <Debug :modelValue="items" />
    </FormSection>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from "vue"
import { FileDropZone, FormSection, Icon } from "@regira/modules/vue/ui"
import { Debug } from "@regira/modules/vue/debug"
import type EntityAttachment from "../data/Entity"
import { useFileManager, type Entry as EntryModel } from "./file-manager"
import Entry from "./Entry.vue"
import FolderPicker from "./FolderPicker.vue"

const emit = defineEmits<{ (e: "update:modelValue", v: Array<EntityAttachment>): void }>()
const props = withDefaults(defineProps<{ modelValue?: Array<EntityAttachment>; readonly?: boolean }>(), { modelValue: () => [] })
defineSlots<{ extra?(props: { row: EntityAttachment; readonly?: boolean; change: () => void }): any }>()

const {
    items,
    sync,
    folders,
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
    triggerReplace,
    download,
    handleDragStart,
    handleDragEnd,
    handleDrop,
} = useFileManager({ props, emit })

const currentName = computed(() => breadcrumb.value[breadcrumb.value.length - 1]!.name)

const creating = ref(false)
const newFolderName = ref("")
const newFolderInput = useTemplateRef<HTMLInputElement>("newFolderInput")
async function startCreate() {
    newFolderName.value = ""
    creating.value = true
    await nextTick()
    newFolderInput.value?.focus()
}
function create() {
    if (createFolder(newFolderName.value)) creating.value = false
}

function rename(entry: EntryModel, name: string) {
    if (entry.kind === "file") renameFile(entry.row, name)
    else renameFolder(entry.path, name)
}
function remove(entry: EntryModel) {
    if (entry.kind === "file") toggleRemove(entry.row)
    else toggleRemoveFolder(entry.path)
}

const moving = ref<EntryModel>()
function moveTo(toFolder: string) {
    if (moving.value) move(moving.value, toFolder)
    moving.value = undefined
}
</script>
```

## `explorer/Entry.vue`

One folder or file: icon, name with inline rename, size or file count, actions. A drag source and, for a folder, a drop
target.

```vue
<template>
    <!-- a folder is a drop target: a file or folder dragged onto it moves there, files from the OS land in it -->
    <div
        class="row entity-list__row align-items-center"
        :class="{ 'is-deleted': isDeleted, 'is-dragging': isDragging, 'rg-accent-bg': isOver }"
        :draggable="canDrag"
        @dragstart="canDrag && emit('dragstart', $event)"
        @dragend="emit('dragend')"
        @dragenter="isFolder && (over += 1)"
        @dragleave="isFolder && (over -= 1)"
        @dragover="isFolder && $event.preventDefault()"
        @drop="isFolder && handleDrop($event)"
        @dblclick="handleDblClick"
    >
        <div class="col-auto">
            <span class="rg-avatar rg-avatar--sm" aria-hidden="true"><Icon :name="isOver ? 'folderOpen' : iconOf(entry)" /></span>
        </div>
        <!-- the name, and its size or file count: beside it from md up, below it on a phone -->
        <div class="col d-flex flex-column flex-md-row align-items-md-center gap-md-3">
            <div class="flex-grow-1 text-truncate entity-list__title">
                <!-- inline rename of the last segment only; Enter or leaving the field applies it, Escape cancels -->
                <input
                    v-if="editing"
                    ref="input"
                    v-model="name"
                    class="form-control form-control-sm"
                    maxlength="256"
                    :aria-label="$t('rename')"
                    @keydown.enter.prevent="commit"
                    @keydown.esc.prevent="editing = false"
                    @blur="commit"
                />
                <a v-else-if="isFolder" href="#" class="link-body-emphasis text-decoration-none" @click.prevent="emit('open')">{{ entry.name }}</a>
                <span v-else :title="entry.path">{{ entry.name }}</span>
            </div>
            <div class="entity-list__detail text-nowrap">
                <template v-if="entry.kind === 'folder'">
                    <!-- a deleted folder says how many files its restore brings back -->
                    <span v-if="entry.total">{{ $t("fileCount", { count: isDeleted ? entry.total : entry.count }) }}</span>
                    <span v-else class="italic-muted">{{ $t("emptyFolder") }}</span>
                </template>
                <template v-else>
                    <span v-if="!(entry.row.id > 0)" class="badge rounded-pill rg-accent-bg text-primary-emphasis fw-medium me-2">{{
                        $t("notSavedYet")
                    }}</span>
                    {{ formatFileSize(entry.row.attachment?.length ?? 0) }}
                </template>
            </div>
        </div>
        <!-- an extra field on the link (a featured flag, a caption): FileManager's `extra` slot -->
        <div v-if="$slots.extra" class="col-auto"><slot name="extra" /></div>
        <!-- every row has the same action slots, so the columns line up; a slot the row has no use for keeps its width
             (`invisible`), like the spacers of the scaffolded List.vue -->
        <div class="col-auto text-nowrap">
            <button v-if="entry.kind === 'file'" type="button" class="btn btn-link p-1" :aria-label="$t('download')" @click="emit('download')">
                <Icon name="download" />
            </button>
            <span v-else class="btn btn-link p-1 invisible" aria-hidden="true"><Icon name="download" /></span>
            <template v-if="!readonly">
                <button
                    v-if="entry.kind === 'file' && !isDeleted"
                    type="button"
                    class="btn btn-link p-1"
                    :aria-label="$t('replaceFile')"
                    @click="emit('replace')"
                >
                    <Icon name="upload" />
                </button>
                <span v-else class="btn btn-link p-1 invisible" aria-hidden="true"><Icon name="upload" /></span>
                <template v-if="!isDeleted">
                    <button type="button" class="btn btn-link p-1" :aria-label="$t('rename')" @click="startRename"><Icon name="edit" /></button>
                    <button type="button" class="btn btn-link p-1" :aria-label="$t('moveTo')" @click="emit('move')"><Icon name="move" /></button>
                </template>
                <template v-else>
                    <span class="btn btn-link p-1 invisible" aria-hidden="true"><Icon name="edit" /></span>
                    <span class="btn btn-link p-1 invisible" aria-hidden="true"><Icon name="move" /></span>
                </template>
                <button v-if="isDeleted" type="button" class="btn btn-link p-1" :aria-label="$t('restore')" @click="emit('remove')">
                    <Icon name="restore" />
                </button>
                <!-- a folder with files asks first, and says how many go with it -->
                <ConfirmButton
                    v-else-if="entry.kind === 'folder' && entry.count"
                    icon="delete"
                    class="btn-link p-1"
                    :aria-label="$t('delete')"
                    :modal-type="ModalType.danger"
                    :modal-title="$t('delete')"
                    :modal-labels="{ cancel: $t('cancel'), submit: $t('delete') }"
                    @confirm="emit('remove')"
                >
                    {{ $t("deleteFolder", { folder: entry.name, count: entry.count }) }}
                </ConfirmButton>
                <button v-else type="button" class="btn btn-link p-1" :aria-label="$t('delete')" @click="emit('remove')">
                    <Icon name="delete" />
                </button>
            </template>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from "vue"
import { formatFileSize } from "@regira/modules/utilities/file-utility"
import { ConfirmButton, Icon, ModalType } from "@regira/modules/vue/ui"
import { iconOf, type Entry } from "./file-manager"

const emit = defineEmits<{
    (e: "open"): void
    (e: "rename", name: string): void
    (e: "move"): void
    (e: "remove"): void
    (e: "replace"): void
    (e: "download"): void
    (e: "dragstart", event: DragEvent): void
    (e: "dragend"): void
    (e: "drop", event: DragEvent): void
}>()
const props = defineProps<{ entry: Entry; readonly?: boolean; isDragging?: boolean }>()
defineSlots<{ extra?(): any }>()

const isFolder = computed(() => props.entry.kind === "folder")
// a folder whose every file is marked for deletion shows as deleted, with a restore
const isDeleted = computed(() => (props.entry.kind === "file" ? props.entry.row._deleted : props.entry.total > 0 && props.entry.count === 0))
const canDrag = computed(() => !props.readonly && !isDeleted.value && !editing.value)

const over = ref(0) // dragenter/dragleave fire for every child the pointer crosses: count them
const isOver = computed(() => isFolder.value && over.value > 0)
// a double click on the row opens a folder — not one on its name, its actions or the rename field, whose own clicks act
function handleDblClick(e: MouseEvent) {
    if (isFolder.value && !editing.value && !(e.target as Element | null)?.closest("a, button, input")) emit("open")
}
function handleDrop(e: DragEvent) {
    e.preventDefault()
    e.stopPropagation() // the pane would stage the files in the current folder too
    over.value = 0
    emit("drop", e)
}

const editing = ref(false)
const name = ref("")
const input = useTemplateRef<HTMLInputElement>("input")
async function startRename() {
    name.value = props.entry.name
    editing.value = true
    await nextTick()
    input.value?.select()
}
function commit() {
    if (!editing.value) return
    editing.value = false
    if (name.value.trim() !== props.entry.name) emit("rename", name.value)
}
</script>
```

## `explorer/FolderPicker.vue`

The move dialog: every folder, indented, in the app's modal (`injectModal()`).

```vue
<template>
    <!-- the keyboard and touch path for a move: every folder, indented; the entry's own folder (and, for a folder,
         the folder itself and what lies below it) cannot be picked -->
    <Teleport to="#modals">
        <component :is="Modal" :is-visible="isVisible" :title="title" :show-footer="false" size="md" @close="emit('close')">
            <div class="list-group list-group-flush">
                <button
                    v-for="option in options"
                    :key="option.path"
                    type="button"
                    class="list-group-item list-group-item-action d-flex align-items-center gap-2"
                    :style="{ paddingInlineStart: `${1 + option.depth * 1.25}rem` }"
                    :disabled="option.disabled"
                    @click="emit('select', option.path)"
                >
                    <span class="rg-avatar rg-avatar--sm" aria-hidden="true"><Icon name="folder" /></span>
                    <span class="text-truncate">{{ option.name || $t("files") }}</span>
                </button>
            </div>
        </component>
    </Teleport>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { Icon, injectModal } from "@regira/modules/vue/ui"
import { isBelow, samePath, splitPath } from "../data/paths"
import type { Entry } from "./file-manager"

const emit = defineEmits<{ (e: "select", folder: string): void; (e: "close"): void }>()
const props = defineProps<{ isVisible: boolean; folders: Array<string>; entry?: Entry; title?: string }>()

const Modal = injectModal() // the app's modal (modalPlugin), DefaultModal by default

const options = computed(() => {
    const from = props.entry ? splitPath(props.entry.path).folder : undefined
    const self = props.entry?.kind === "folder" ? props.entry.path : undefined
    return ["", ...props.folders].map((path) => ({
        path,
        name: splitPath(path).name,
        depth: path ? path.split("/").length : 0,
        disabled: (from != null && samePath(path, from)) || (self != null && (samePath(path, self) || isBelow(path, self))),
    }))
})
</script>
```
