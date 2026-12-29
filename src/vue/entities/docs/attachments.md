# Attachments

Uploading and downloading files attached to an entity — a front-end concern layered on top of the basic
CRUD slice.

## The shape

Attachments are themselves a small entity (`entity-attachments`), referenced as a child collection on the
host model. The host carries an optional array; soft-deleted rows are dropped before save:

```ts
import type { Entity as EntityAttachment } from "../../entity-attachments"

class Vehicle extends EntityBase {
    attachments?: Array<EntityAttachment>
    // …
}
```

A file is a `Blob`; an attachment wraps one. The `entity-attachments` module exports the helpers that turn
files into savable attachments and round-trip them with the host (`createEntity`, `useEntityAttachments`,
`insertWithAttachments`, `updateWithAttachments`, `download`) plus two views of the same rows — the reusable `Overview`
list (imported as `EntityAttachments`) and the `FileManager` (folders) — and the model `Entity` (imported as
`EntityAttachment`).

## The attachment service

A host that owns files uses the **"with attachments" service variant**: it overrides `insert` / `update`
to round-trip files alongside the record. `setup.ts` needs nothing — the helpers upload through
`useAxios()`, so the service keeps its plain `AxiosInstance` constructor and the default registration
stands. The shape:

```ts
export class EntityService extends EntityServiceBase<Entity> {
    constructor(axios: AxiosInstance, config: IConfig) {
        super(axios, config)
    }

    override insert(item) {
        // the follow-up update callback sends the attachments in display order — the server assigns SortOrder from array position
        return insertWithAttachments(
            this.config.api,
            item,
            () => super.insert(item),
            (saved) => super.update(saved)
        )
    }
    override update(item) {
        return updateWithAttachments(this.config.api, item, () => super.update(item))
    }
    // rows from the API are plain objects and a row's fileName is a getter, so lift them (guarded: toEntity runs in computeds)
    override toEntity(item: object): Entity {
        const e = item instanceof Entity ? item : Object.assign(this.createInstance(Entity as new () => Entity), item || {})
        if (e.attachments?.some((r) => !(r instanceof EntityAttachment))) e.attachments = e.attachments.map((r) => EntityAttachment.create(r))
        return e
    }
}
```

A method that moves the bytes itself — posting a file with `upload`, fetching one with `getFile` — needs the
file-aware `AxiosWithFilesInstance` from [`vue/http`](../../http/README.md). (Endpoints that only read or write
JSON, like the advanced example's `getAttachments(so?)`, do not: `this.axios.get` is enough.)
Call `useAxios()` inside the method to reach them: `EntityServiceBase` declares `protected axios:
AxiosInstance`, so `this.axios` stays narrow in the subclass whatever the constructor takes. The slice has
no single-file save helper, so an endpoint that adds one file posts it directly and maps the response:

```ts
async addAttachment(itemId: number, file: Blob): Promise<EntityAttachment> {
    const {
        data: { item },
    } = await useAxios().upload(`${this.config.api}/${itemId}/files`, [file]) // field name "file"
    return EntityAttachment.create(item)
}
```

Attachments marked `_deleted` (and other owned rows) need no override: the base `insert` / `update` leave them
out of the payload, at every depth, so the API deletes them by omission — see
[services.md](services.md#entityservicebase-t) for `prepareItem` / `processItem`.

## Upload / download UI — file fields

In the form, a dedicated **files tab** binds the host's `attachments` array to the shared
`EntityAttachments` overview (imported from `entity-attachments`):

```html
<EntityAttachments v-model="item.attachments" :readonly="readonly" />
```

That component owns the add/rename/replace/remove/preview interactions; you do not hand-roll the file `<input>`.
Wire it into a tab alongside the main form. An extra field on the link (a featured flag, a caption) goes in its
`extra` slot, rendered beside each row with `{ row, readonly, change }`: bind the field on `row` and call `change()`
after an edit, so the host's form sees it.

Both views — this list and the `FileManager` below — emit their own array as `update:modelValue`, mutated in place:
an upload after a move pushes into the array emitted before. A host that derives state from it watches it deeply
(`{ deep: true }`; a shallow `watch` sees only the first emit) and compares arrays with `toRaw`, since the emitted
array is a reactive proxy.

A view keeps a copy of the array it is given and watches for another one, so a host that adds rows itself assigns a new
array (`rows.value = [...rows.value, ...added]`); a `push` can go unseen. The view orders a new array by `sortOrder`, so
give each added row the next one, past the highest there is
(`const next = Math.max(-1, ...rows.value.map((x) => x.sortOrder ?? 0)) + 1`, then `x.sortOrder = next + i`),
and a negative `id` no other row has.

Replacing a file keeps the row's place in the list. The new file is staged like an added one and goes out on the
host's save: a stored row `PUT`s it to `{api}/{id}/files/{linkId}`, then the host's own `PUT` applies the row's
name, which follows the new file until the user edits it. The file goes out before the host's `PUT`, so when the API
refuses that `PUT` the file is already stored, as an added file would be, and discarding the form does not restore the
old one. When the API refuses the file's own upload, nothing is stored and the host's `PUT` is not sent.

### Files in folders

The slice also exports `FileManager`, which shows the same rows as folders: browse, create, rename and move folders,
move and rename files, upload into a folder (drop on the pane or on a folder row), delete and restore. Swap the tag
in the files tab — it binds the same array and is saved by the same overrides:

```html
<FileManager v-model="item.attachments" :readonly="readonly" />
```

A file's folder is part of its name: the API stores `contracts/2026/nda.pdf` as the file name, and a new name
re-files it without touching the stored bytes. The folders are derived from those paths, so there is no folder record
and no API change. Two consequences: a folder created in the form and still empty at the save is not stored, and a
move or a folder rename is a name change on every row it touches, sent by the host's `PUT` like any rename. Paths stay
unique (a collision becomes `nda (2).pdf`), names compare without regard to case, and a change that would make a path
longer than 256 characters — the API's limit, folders included — is refused. The file manager never reorders the rows,
so keep the list view where the order matters (a product's main picture first).

The view uses the library's class contract (`rg-surface`, `entity-list__row`, `rg-avatar`, `is-deleted`), so it takes
the look of `@regira/modules/theme.css` when the app loads it. Its icons — `folder`, `folderOpen`, `folderNew`, the
file types, `restore` — are registered in both icon sets.

## Download URLs

Downloads go through the file-aware axios from `vue/http`, not a bare `<a href>`: `AxiosWithFilesInstance`
exposes `getFile(url, method?, filename?, type?)` (returns a `Blob`) and `upload(url, files, options?)`.
Resolve the instance with `useAxios()` and build the URL from `config.api` (e.g. `{api}/{id}/files`).
The bearer token goes to the API's own origin only: a `uri` on another one is fetched without it, unless the auth option
`tokenOrigins` lists that origin ([Auth](../../auth/README.md)).

## When you need it

Only complex entities that own files. The simple/standard slices have none of the above — no file fields
and the default `insert`/`update`. Reach
for the attachments variant only when the entity actually carries files, and keep everything else identical
to those slices.

## Overview

1. [Abstractions](abstractions.md)
2. [Services](services.md)
3. [Config](config.md)
4. [Views](views.md)
5. [Built-in features](built-in-features.md)
6. [Attachments](attachments.md)
7. [Checklist](checklist.md)
