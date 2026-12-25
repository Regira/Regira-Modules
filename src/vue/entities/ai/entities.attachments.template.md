# Regira Entities — Attachments Slice Template (scaffold)

The **shared** `entity-attachments` slice: a file/picture editor that stages **offline** (add via drop or
browse, rename, replace, remove, drag-to-reorder) and commits everything on the **parent entity's save**. Scaffold it
once per app, then bind it in a tab on every entity that owns files.

```bash
node .../scaffold.mjs <Entity> --attachments   # the shared slice + the wiring, into a NEW <Entity> slice
node .../scaffold.mjs --attachments            # the shared slice only → src/entities/entity-attachments/
```

Name an entity and the generator writes the edits below into that slice — the `attachments` field, the
`insert`/`update` overrides and the `toEntity` lift — leaving you the form tab. It only does
so for a slice it is generating: against one that already exists, it scaffolds the shared slice and prints
the same edits for you to apply, because those files are yours.

It builds on shipped primitives — `FileDropZone` (`vue/ui`), `useAxios().upload`/`getFile` (`vue/http`,
field name defaults to `"file"`, baseURL-aware), and `file-utility` — so **do not** reach for
`FileHelper.send` (bare axios, no baseURL, field `"files"`). Full explanation + host wiring:
[entities.patterns.md → Attachments (files)](entities.patterns.md#attachments-files--offline-add--rename--remove-confirm-on-save).

Rows are drag-sortable via **native HTML5 drag & drop** (no extra dependency). Order travels by **array
position**: the server assigns `SortOrder = index` over the incoming collection on every parent save
(`SetSortOrder()`, wired by `HasAttachments` — its input DTO has no sort field). The client sorts by the
server-sent `sortOrder` on load and mirrors the array index back into it after every change, so a re-map
(a fresh array from a save's answer or the host's `toEntity` lift) re-sorts to the same order instead of reverting a drag.
The first file is the owner's primary one (a product's main picture): drag it to the top, and the parent's save
stores that order.

**Replace** swaps a row's file and keeps its place in the list. On a stored row the new file is staged like an added
one and, on the parent's save, `PUT` to `{api}/{id}/files/{linkId}` (the link id, never `attachmentId`); the row takes
the new file's name, still editable before the save, and the owner's `PUT` that follows applies it — a file's content
type follows its name. On a row that is not saved yet it simply takes the place of the staged file. Until a save is
attempted, discarding the form's changes undoes a replace. A save uploads the files before the owner's `PUT`, so when
the API refuses that `PUT` (a validation error on an owner field), the stored file is already replaced and discarding
the form does not restore it — the same holds for an added file, which is stored before that `PUT` too.

**Two views of the same rows.** `Overview` (below) is a list: the tool for a few ordered pictures, with
drag-to-reorder. `FileManager` shows the files as **folders** — a file's folder is part of its name
(`contracts/2026/nda.pdf`) — with create, rename and move of folders and upload into one; its source and rules are in
[entities.filemanager.template.md](entities.filemanager.template.md). Both bind `v-model="item.attachments"`, stage the
same way and are saved by the same helpers, so a host picks one by its tag in the form tab.

> **Shared slice — no per-entity tokens.** Unlike an entity slice, this is copied verbatim (one folder per
> app). You do not customize its files; you customize which entities _use_ it (the 3-line host wiring below).
> The one exception is an extra field on the link (a featured flag or a caption, on the API's derived link DTO): add
> it to `data/Entity.ts` and edit it through the overview's `extra` slot, which renders beside each row with
> `{ row, readonly, change }`; call `change()` after an edit so the owner's form sees it. For a featured image alone,
> prefer the first position, which needs no change.

## `attachments/Entity.ts`

```ts
import { EntityBase } from "@regira/modules/vue/entities"

// The file itself; `_file` is the raw Blob, staged in memory until the parent is saved.
export class Attachment extends EntityBase {
    id = 0
    fileName?: string
    contentType?: string
    length?: number
    _file?: Blob & { name?: string }

    override get $id() {
        return this.id || "new"
    }
    override get $title() {
        return this.fileName
    }

    static create(v?: object) {
        return Object.assign(new Attachment(), v || {})
    }
}

export const Entity = Attachment
export default Attachment
```

## `data/Entity.ts`

```ts
import { EntityBase } from "@regira/modules/vue/entities"
import Attachment from "../attachments/Entity"

// The owned join row on the parent (`parent.attachments`).
export class EntityAttachment extends EntityBase {
    id = 0
    objectId?: number
    attachmentId?: number
    uri?: string
    sortOrder = 0 // list position — mirrored from the array index client-side (keeps re-maps stable); the server derives SortOrder from the array order on save (its input DTO has no sort field, so the serialized value is informational)
    newFileName?: string // edited name for an existing file — applied on flush
    newBytes?: string // base64 file content, for a host that sends its files in the owner's own save (entities.patterns → Files in the creating request)
    attachment?: Attachment
    _deleted = false // marked-delete (undoable) — the host service leaves a marked row out of the save

    override get $id() {
        return this.id || "new"
    }
    override get $title() {
        return this.fileName
    }
    get fileName() {
        return this.attachment?.fileName
    }
    set fileName(v) {
        ;(this.attachment ??= new Attachment()).fileName = v
    }

    static create(v?: object): EntityAttachment {
        const a = (v as EntityAttachment)?.attachment
        if (a && !(a instanceof Attachment)) (v as EntityAttachment).attachment = Attachment.create(a)
        const item = Object.assign(new EntityAttachment(), v || {})
        if (item.id > 0 && item.fileName && !item.newFileName) item.newFileName = item.fileName
        return item
    }
}

export const Entity = EntityAttachment
export default EntityAttachment
```

## `data/functions.ts`

`update:modelValue` always emits the view's own array, mutated in place: an upload after a move pushes into the array emitted before. The view keeps a copy of the array it is given and watches for another one, so a host that adds rows itself assigns a new array (`rows.value = [...rows.value, ...added]`); a `push` can go unseen. The view orders a new array by `sortOrder`, so give each added row the next one (`const next = Math.max(-1, ...rows.value.map((x) => x.sortOrder ?? 0)) + 1`, then `x.sortOrder = next + i`) and a negative `id` no other row has, as the view does for a picked file. A host that derives state from it watches it deeply (`{ deep: true }`; a shallow `watch` sees only the first emit) and compares arrays with `toRaw`, since the emitted array is a reactive proxy. The file manager shares this contract.

```ts
import { ref, watch } from "vue"
import { browse, fileToBlob, saveAs } from "@regira/modules/utilities/file-utility"
import { enqueue } from "@regira/modules/utilities/promise-utility"
import { useAxios } from "@regira/modules/vue/http"
import Entity from "./Entity"
import Attachment from "../attachments/Entity"

// Stage a picked/dropped file: keep the Blob in memory + an object URL for instant preview/download (revoked when the
// rows are re-mapped without it, see useEntityAttachments).
export function createEntity(file: Blob & { name?: string }): Entity {
    const item = new Entity()
    item.attachment = Object.assign(new Attachment(), { _file: file, fileName: file.name, contentType: file.type, length: file.size })
    item.uri = URL.createObjectURL(file)
    return item
}

export function useEntityAttachments({
    props,
    emit,
}: {
    props: { modelValue?: Array<Entity>; readonly?: boolean }
    emit: (e: "update:modelValue", v: Array<Entity>) => void
}) {
    // Map incoming JSON rows to instances ONCE and own the array; emitting it up shares the refs, so in-place
    // edits (rename, _deleted, reorder) persist without re-mapping. Re-map only when the host swaps in a new record.
    // The ARRAY ORDER is the wire contract (the server assigns SortOrder from position on every parent
    // save) — but the client mirrors the index into sortOrder after every change, because re-maps sort by
    // it: when the host loads a record again (after a save, say), stale values would visually revert a drag.
    const renumber = (v: Array<Entity>) => v.forEach((x, i) => (x.sortOrder = i))
    const toItems = (v: Array<Entity>) => {
        const mapped = v.map((x) => Entity.create(x)).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        renumber(mapped)
        return mapped
    }
    const items = ref<Array<Entity>>(toItems(props.modelValue ?? []))
    watch(
        () => props.modelValue,
        (v) => {
            if (v && v !== items.value) {
                // an object URL holds its file in memory until revoked: release the staged previews the new rows no longer show
                const kept = new Set(v.map((x) => x.uri))
                for (const x of items.value) if (x.uri?.startsWith("blob:") && !kept.has(x.uri)) URL.revokeObjectURL(x.uri)
                items.value = toItems(v)
            }
        }
    )
    // always the same array, mutated in place: a host watching it needs { deep: true }
    const sync = () => emit("update:modelValue", items.value)

    function handleBrowse(files: Array<Blob>) {
        // defense-in-depth: every current caller is already readonly-gated (drop zone v-if, handleDrop
        // guard), but this is the only mutation entry point — it guards itself so no future caller can
        // mutate a view-only form
        if (props.readonly) return
        const minId = Math.min(0, ...items.value.map((x) => x.id))
        files.forEach((f, i) => {
            const e = createEntity(f)
            e.id = minId - 1 - i // negative temp ids, like any new owned row
            items.value.push(e)
        })
        renumber(items.value)
        sync()
    }
    async function triggerBrowse(opts: { multiple?: boolean; accept?: string } = {}) {
        handleBrowse(await browse(opts))
    }

    // Replace a row's file in place: the row keeps its id and position. A stored row (id > 0) keeps its staged file
    // until the parent's save PUTs it to {api}/{id}/files/{linkId}; its name follows the new file (newFileName, applied
    // by the owner's PUT) and stays editable until then. A Blob without a name keeps the row's current one.
    function handleReplace(row: Entity, file: Blob & { name?: string }) {
        if (props.readonly) return // defense-in-depth, like handleBrowse
        if (row.uri?.startsWith("blob:")) URL.revokeObjectURL(row.uri) // the preview of a file replaced before it was saved
        const fileName = file.name || (row.id > 0 ? row.newFileName || row.fileName : row.fileName)
        Object.assign((row.attachment ??= new Attachment()), { _file: file, fileName, contentType: file.type, length: file.size })
        if (row.id > 0) row.newFileName = fileName
        row.uri = URL.createObjectURL(file)
        sync()
    }
    async function triggerReplace(row: Entity, opts: { accept?: string } = {}) {
        const [file] = await browse({ ...opts, multiple: false })
        if (file) handleReplace(row, file)
    }

    // Drag-to-reorder — native HTML5 drag & drop, no dependency. The handle records the source index on
    // dragstart; dropping on a row moves the source there (the new array order is what the parent save
    // sends — the server derives SortOrder from it). Rows preventDefault unconditionally — an unhandled
    // OS file drop would NAVIGATE to the file and unload the SPA (discarding unsaved form edits) — and
    // route external file drops through the same add path as the FileDropZone; dragend clears the index
    // so a cancelled drag (Esc, released outside a row) cannot leak into the next drop.
    const dragIndex = ref<number>()
    function handleDragStart(index: number, e: DragEvent) {
        dragIndex.value = index
        e.dataTransfer?.setData("text/plain", String(index)) // Firefox refuses to start a drag without data
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"
    }
    function handleDragEnd() {
        dragIndex.value = undefined
    }
    function handleDrop(index: number, e: DragEvent) {
        if (props.readonly) return // defense-in-depth — the drag handle is hidden, but guard the mutation path too
        const from = dragIndex.value
        dragIndex.value = undefined
        if (from == null) {
            // external drop (e.g. files from the OS) — add them like the drop zone would
            const files = Array.from(e.dataTransfer?.files ?? [])
            if (files.length) handleBrowse(files)
            return
        }
        if (from === index) return
        items.value.splice(index, 0, ...items.value.splice(from, 1))
        renumber(items.value)
        sync()
    }

    return { items, sync, triggerBrowse, handleBrowse, triggerReplace, handleReplace, handleDragStart, handleDragEnd, handleDrop }
}

// Insert needs the parent's id before it can POST files → save the record first, then upload.
export async function insertWithAttachments<T extends { id: number; attachments?: Array<Entity> }>(
    api: string,
    item: T,
    insert: () => Promise<T | undefined>,
    update: (saved: T) => Promise<T | undefined>
): Promise<T | undefined> {
    const attachments = item.attachments
    if (!attachments?.length) return await insert()
    delete item.attachments // the insert must POST without attachments; restored below so a failed save never loses the staged files
    try {
        const saved = await insert()
        if (saved == null) return undefined // insert failed — nothing to attach files to
        saved.attachments = attachments
        await saveAll(api, saved)
        attachments.forEach((x) => delete x.attachment?._file) // uploaded: drop the staged file (its preview URL goes on the next re-map)
        // the file upload carries no order — the follow-up parent update sends the array in display order
        // and the server assigns SortOrder from position (saveAll assigned the ids, so the Related() sync
        // updates instead of re-inserting); it also states each new file's name (saveAll set newFileName).
        // It only conveys order and names, so it must never invalidate the completed insert: a "failed"
        // insert would make the user resubmit and create a duplicate record.
        try {
            return (await update(saved)) ?? saved
        } catch (ex) {
            console.warn("attachment order and names could not be persisted — saving the record again will retry it", { ex })
            return saved
        }
    } finally {
        item.attachments = attachments // the caller's live entity keeps its rows on every failure path
    }
}
export async function updateWithAttachments<T extends { id: number; attachments?: Array<Entity> }>(
    api: string,
    item: T,
    update: () => Promise<T | undefined>
): Promise<T | undefined> {
    await saveAll(api, item)
    item.attachments?.forEach((x) => delete x.attachment?._file) // uploaded: drop the staged file, like insert
    return await update()
}
async function saveAll(api: string, item: { id: number; attachments?: Array<Entity> }) {
    const pending = (item.attachments ?? []).filter((x) => x.attachment?._file != null && !x._deleted)
    await enqueue(
        pending.map((x) => async () => {
            // re-wrap under the edited name so the uploaded file carries it (a stored row edits newFileName)
            const name = x.id > 0 ? x.newFileName || x.fileName : x.fileName
            if (name && name !== x.attachment!._file!.name) x.attachment!._file = await fileToBlob(x.attachment!._file as File, name)
            // a stored row replaces its file (PUT on the link id); a new one is added — field name "file"; baseURL-relative
            const {
                data: { item: saved },
            } =
                x.id > 0
                    ? await useAxios().upload(`${api}/${item.id}/files/${x.id}`, [x.attachment!._file!], { method: "PUT" })
                    : await useAxios().upload(`${api}/${item.id}/files`, [x.attachment!._file!])
            Object.assign(x, { id: saved.id, objectId: saved.objectId, attachmentId: saved.attachmentId })
            // the owner's PUT that follows states the name again — a folder in it (`contracts/nda.pdf`) then does not
            // depend on the browser sending a "/" in a multipart file name untouched
            if (name) x.newFileName = name
        })
    )
}
// Saves under the row's current name (a stored row's edited newFileName), without its folder: a browser turns the "/"
// of a path into "_" in a download's name.
export async function download(item: Entity) {
    const name = (item.id > 0 ? item.newFileName || item.fileName : item.fileName)?.split(/[\\/]/).pop()
    await saveAs(item.attachment?._file ?? (await useAxios().getFile(item.uri!)), name)
}
```

## `overview/Overview.vue`

```vue
<template>
    <FormSection :title="$t('files')">
        <!-- drag the handle onto another row to reorder; sortOrder follows the array index.
             rows also accept OS file drops (added like the drop zone) — never let the browser navigate -->
        <div
            v-for="(row, i) in items"
            :key="row.$id"
            class="d-flex align-items-center gap-2 mb-2"
            @dragover.prevent
            @drop.prevent="handleDrop(i, $event)"
        >
            <span
                v-if="!readonly"
                class="text-body-secondary"
                style="cursor: grab"
                draggable="true"
                @dragstart="handleDragStart(i, $event)"
                @dragend="handleDragEnd"
            >
                <Icon name="move" />
            </span>
            <ListItem
                v-model="items[i]!"
                :class="{ 'is-deleted': row._deleted }"
                class="flex-grow-1"
                :readonly="readonly"
                @change="sync"
                @replace="triggerReplace(row)"
            />
            <!-- an extra field on the link (a featured flag, a caption): edit row.x, then call change() -->
            <slot name="extra" :row="row" :readonly="readonly" :change="sync" />
        </div>
        <FileDropZone v-if="!readonly" @drop-files="handleBrowse" @click="triggerBrowse()">
            <template #default="{ isDropping }">
                <div class="text-center text-info p-4 my-2 border rounded" :class="{ 'border-info bg-body-tertiary': isDropping }">
                    {{ $t("addNewFile(s)") }}
                </div>
            </template>
        </FileDropZone>
        <Debug :modelValue="items" />
    </FormSection>
</template>

<script setup lang="ts">
import { FileDropZone, FormSection, Icon } from "@regira/modules/vue/ui"
import { Debug } from "@regira/modules/vue/debug"
import { useEntityAttachments } from "../data/functions"
import type Entity from "../data/Entity"
import ListItem from "./ListItem.vue"

const emit = defineEmits<{ (e: "update:modelValue", v: Array<Entity>): void }>()
const props = withDefaults(defineProps<{ modelValue?: Array<Entity>; readonly?: boolean }>(), { modelValue: () => [] })
defineSlots<{ extra?(props: { row: Entity; readonly?: boolean; change: () => void }): any }>()

const { items, sync, triggerBrowse, handleBrowse, triggerReplace, handleDragStart, handleDragEnd, handleDrop } = useEntityAttachments({ props, emit })
</script>
```

## `overview/ListItem.vue`

```vue
<template>
    <div class="input-group">
        <a :href="item.uri" class="btn btn-outline-info" :aria-label="$t('download')" @click.prevent="handleDownload"><Icon name="download" /></a>
        <!-- an existing file edits newFileName; a staged file edits fileName directly -->
        <input
            v-if="item.id > 0"
            v-model.lazy="item.newFileName"
            :placeholder="item.fileName"
            :readonly="readonly"
            maxlength="256"
            class="form-control"
            @change="emit('change')"
        />
        <input v-else v-model.lazy="item.fileName" :readonly="readonly" maxlength="256" class="form-control" @change="emit('change')" />
        <span class="input-group-text">{{ formatFileSize(item.attachment?.length ?? 0) }}</span>
        <!-- swaps the file, keeping the row's place; staged until the parent's save -->
        <button
            v-if="!readonly && !item._deleted"
            type="button"
            class="btn btn-outline-secondary"
            :aria-label="$t('replaceFile')"
            @click="emit('replace')"
        >
            <Icon name="upload" />
        </button>
        <button v-if="!readonly" type="button" class="btn btn-outline-danger" :aria-label="$t('delete')" @click="toggleRemove">
            <Icon name="delete" />
        </button>
    </div>
</template>

<script setup lang="ts">
import { formatFileSize } from "@regira/modules/utilities/file-utility"
import { Icon } from "@regira/modules/vue/ui"
import type Entity from "../data/Entity"
import { download } from "../data/functions"

const emit = defineEmits<{ (e: "change"): void; (e: "replace"): void }>()
defineProps<{ readonly?: boolean }>()
const item = defineModel<Entity>({ required: true })

function toggleRemove() {
    item.value._deleted = !item.value._deleted // undoable
    emit("change")
}
async function handleDownload() {
    await download(item.value)
}
</script>
```

## `index.ts`

```ts
export { default as Entity } from "./data/Entity"
export * from "./data/functions"
export { default as Overview } from "./overview/Overview.vue"
export { default as ListItem } from "./overview/ListItem.vue"
export { default as FileManager } from "./explorer/FileManager.vue" // the folder view: entities.filemanager.template.md
export { default as Attachment } from "./attachments/Entity"
```

## Wire it into an owning entity

Four edits in the owner's slice: the join field, the service overrides, the `toEntity` lift of `attachments` into
`EntityAttachment` (the row's `fileName` is a getter, so a plain row from the API reads `undefined`), and the form tab.

⚠️ **`setup.ts` needs nothing.** The helpers upload through `useAxios()`, so the service keeps its plain
`AxiosInstance` constructor and the default registration stands. A method of your own that moves the bytes
itself — posting a file with `upload`, fetching one with `getFile` — needs `AxiosWithFilesInstance`:
call **`useAxios()`** inside the method to reach them. Typing the constructor parameter does not help:
`EntityServiceBase` declares `protected axios: AxiosInstance`, so `this.axios` stays narrow in the subclass
whatever you pass it. The slice exports no single-file save helper — an `addAttachment(itemId, file)` of
your own posts with ``useAxios().upload(`${this.config.api}/${itemId}/files`, [file])`` and maps the
response's `data.item` with `Entity.create` (the call `saveAll` makes).

The helper signatures (they live in **your** scaffolded slice, not in `@regira/modules`):

```ts
// entity-attachments/data/functions.ts
export async function insertWithAttachments<T extends { id: number; attachments?: Array<Entity> }>(
    api: string,
    item: T,
    insert: () => Promise<T | undefined>,
    update: (saved: T) => Promise<T | undefined>
): Promise<T | undefined>
export async function updateWithAttachments<T extends { id: number; attachments?: Array<Entity> }>(
    api: string,
    item: T,
    update: () => Promise<T | undefined>
): Promise<T | undefined>
```

```ts
// data/Entity.ts — the join field (import the model aliased)
import type { Entity as EntityAttachment } from "../../entity-attachments"
attachments?: Array<EntityAttachment>
```

```ts
// data/EntityService.ts — flush files on save; lift the rows. Marked rows stay out of the save (deleted by omission)
import EntityAttachment from "../../entity-attachments/data/Entity"
import { insertWithAttachments, updateWithAttachments } from "../../entity-attachments/data/functions"
override async insert(item: Owner): Promise<Owner | undefined> {
    return await insertWithAttachments(this.config.api, item, () => super.insert(item), (saved) => super.update(saved))
}
override async update(item: Owner): Promise<Owner | undefined> {
    return await updateWithAttachments(this.config.api, item, () => super.update(item))
}
override toEntity(item: object): Owner {
    const e = item instanceof Owner ? item : Object.assign(this.createInstance(Owner as new () => Owner), item || {})
    if (e.attachments?.some((r) => !(r instanceof EntityAttachment))) e.attachments = e.attachments.map((r) => EntityAttachment.create(r))
    return e
}
```

```vue
<!-- details/Form.vue — attachments get their own tab -->
<template #files><EntityAttachments v-model="item.attachments" :readonly="readonly" /></template>
<!-- import { Overview as EntityAttachments } from "../../entity-attachments" -->

<!-- or the same rows as folders (entities.filemanager.template.md) -->
<template #files><FileManager v-model="item.attachments" :readonly="readonly" /></template>
<!-- import { FileManager } from "../../entity-attachments" -->
```

An extra field on the link goes in the `extra` slot, beside each row:

```vue
<EntityAttachments v-model="item.attachments" :readonly="readonly">
    <template #extra="{ row, readonly, change }">
        <label class="form-check mb-0 text-nowrap">
            <input v-model="row.isFeatured" type="checkbox" class="form-check-input" :disabled="readonly" @change="change()" />
            {{ $t("featured") }}
        </label>
    </template>
</EntityAttachments>
```

> **Back-end:** register the owner's attachments (`WithAttachments` + `HasAttachments<>`), and give the owner's input
> DTO `ICollection<EntityAttachmentInputDto>? Attachments`: the slice sends renames, order and removals in the owner's
> `PUT`, and a replaced file to the link's `PUT {objectId}/files/{id}` before it. Order the attachments include by sort order — `x.Attachments!.OrderBy(a => a.SortOrder)` — so the list loads in the
> saved order (`HasAttachments` assigns `SortOrder` from the incoming array position on every parent
> save). Expose the download **anonymously** if
> `<img src>` tags render thumbnails (a guarded download 401s — the tag sends no `Authorization` header).
> See `Regira.Entities` → _Public (anonymous) attachment downloads_. A file that must stay private loads through
> `getFile` instead (entities.patterns → _Show a stored file behind the guard_).
