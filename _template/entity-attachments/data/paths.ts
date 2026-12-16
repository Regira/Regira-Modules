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
