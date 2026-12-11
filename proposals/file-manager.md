# A file manager for entity attachments

As of 2026-12-08. Sources: `Regira-Modules`, branch `wip` at `7744465` (6.7.0, unreleased): `_template/entity-attachments/`, `_template/scaffold.mjs`, `scripts/build-entity-template.mjs`, `src/vue/entities/ai/` and `docs/`, `src/vue/ui`, `src/core/http`, `__tests__/template/`; and the back end, `Regira-Packages` at `2aff410` (release 6.6.3): `src/Common.Entities/Attachments`, `src/Common.Entities/Mapping/Models`, `src/Entities.EFcore/Attachments`, `src/Entities.Web/Attachments`, `src/Entities.Mediator/Handlers/AttachmentHandlers.cs`. Nothing was run against a live API; the two points that need that are listed under *Risks*.

**Status: Phase 1 implemented in 6.7.0, with the recommended option taken for each decision: beside the list, the
path logic in the slice (`data/paths.ts`), empty folders form-only, and a second guide,
`entities.filemanager.template.md`. The view renders the class contract of `theme.css` (`rg-surface`,
`entity-list__row`, `rg-avatar`, `is-deleted`) instead of a scoped style block with `rg-file-manager` classes, so it
mints no class of its own. Step 9, the manual pass against a real API, is still to do. Phases 2 and 3 are not
started.**

## Recommendation

Add a `FileManager` view to the shared `entity-attachments` slice, next to the list that exists. It binds the same `v-model` (`item.attachments`), stages offline in the same way and is saved by the same flush helpers, so a host switches by changing one tag in its form tab.

No API change is needed. A file's folder is already part of its name: the back end stores `folder1/folder2/report.pdf` in `Attachment.FileName`, and writing a different name re-files it. Opening a folder, creating one, moving a file and renaming a folder are therefore all edits of `fileName` / `newFileName` on rows the slice already sends.

| Phase | What | Size | Release |
|---|---|---|---|
| 1 | The basics: browse folders, create, rename, move, delete, upload into a folder | Medium | Minor: 6.7.0 if that is still unreleased, else the next |
| 2 | Refinements, front end only: image previews and a tile grid, multi-select, folder tree, keyboard, sorting, search | Medium | Minor |
| 3 | What needs the back end: server-made thumbnails, stored empty folders, folder download | — | Separate proposal |

This proposal specifies Phase 1 and only names the later ones.

## Where the folder lives

The folder is part of `FileName`. `Identifier` is the storage key and plays no part in the grouping:

| Field | What it holds | Reaches the client |
|---|---|---|
| `Attachment.FileName` | The client's own name, which may be a path. `ToVirtualPath()` normalises it on every write: forward slashes, no leading or trailing separator, empty, `.` and `..` segments dropped. The column is 256 characters (`[MaxLength(256)]`), folders included | Yes: `attachment.fileName` on the link DTO; written through `newFileName` |
| `Attachment.Identifier` | The storage key, `[NotMapped]` on the entity and generated as `{Owner}/Attachments/{ObjectId}/{slug}-{guid}{ext}` by `DefaultFileIdentifierGenerator`. Its doc comment says a client's folder "deliberately does not appear here" | No: neither `AttachmentDto` nor `EntityAttachmentDto` carries it |
| `Attachment.Path`, `Prefix` | Storage internals | No |

So the file manager reads and writes `fileName`, and a move never touches the stored bytes.

## What exists today

| What | Where | Effect on this proposal |
|---|---|---|
| The list view | `overview/Overview.vue`, `overview/ListItem.vue`: one row per file with download, a name input, size, replace and delete; rows drag to reorder | Stays as it is. It is the right view for a few ordered pictures |
| A path is already accepted | The name input takes `contracts/2026/nda.pdf` and the save stores it; the list just shows it as one flat string | The data model needs nothing. Only the view is missing |
| Staging | `useEntityAttachments` in `data/functions.ts`: a new file is a row with a negative id, its `Blob` in `attachment._file` and an object URL in `uri`; a stored row edits `newFileName`; delete toggles `_deleted` | The file manager reuses it unchanged |
| Flush on the parent's save | `insertWithAttachments`, `updateWithAttachments`: `POST {api}/{id}/files` per new file, `PUT {api}/{id}/files/{linkId}` per replaced one, then the owner's `PUT` applies names, order and removals | Reused. One line is added (see *Saving*) |
| Order | Array position is the wire contract: the server assigns `SortOrder` from it on every parent save | The file manager never reorders the array, so a saved order survives |
| Download by name | `GET {objectId}/files/{*fileName}`, which is the `uri` on the DTO. `FindLinkId` takes the first link with that name | Two files with the same path under one owner share a URL. The file manager keeps paths unique |
| Preview of a guarded file | `entities.patterns.md` documents the object-URL snippet for an `<img>` on a secured API | Not used in Phase 1. It is the basis for the image previews of Phase 2 |
| Primitives | `FileDropZone`, `Icon`, `DefaultModal` (`vue/ui`); `useAxios().getFile` / `upload` (`vue/http`); `browse`, `formatFileSize`, `fileToBlob`, `saveAs` (`utilities/file-utility`) | All reused. No new dependency |
| Icons | The Bootstrap map has `folder`, `file`, `pdf`, `docx`, `xlsx`, `zip`, `csv`, `xml`, `move`, `restore`; the Font Awesome map has `file` and `move` but none of the file-type keys, nor `folder`, `list` or `restore`. Neither has an open-folder or a new-folder key | A few keys are added to both maps |
| Where the slice comes from | `_template/entity-attachments/**` is generated by `npm run build` from the code blocks in `ai/entities.attachments.template.md`. `scaffold.mjs --attachments` copies it verbatim into an app | The new files are authored as code blocks in a guide, like the existing ones |
| Tests | `__tests__/template/entity-attachments.test.js` imports the generated `functions.ts` and checks every translated key is seeded by the shell | The new logic is tested the same way |

## Design

### What the user sees

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Files ›  contracts ›  2026                          [+ Folder] [Upload] │
├──────────────────────────────────────────────────────────────────────────┤
│  📁 signed            3 items                                  ⋯        │
│  📁 drafts            empty                                    ⋯        │
│  📄 site-photo.jpg    1.2 MB                        ⬇  ⟳  →  🗑         │
│  📄 nda.pdf           84 kB                         ⬇  ⟳  →  🗑         │
│  📄 offer.docx        31 kB   (not saved yet)       ⬇  ⟳  →  🗑         │
│                                                                          │
│                   drop files here to add them to "2026"                  │
└──────────────────────────────────────────────────────────────────────────┘
```

A file shows the icon of its type where the icon map has one (`pdf`, `docx`, `xlsx`, `zip`, …) and the generic file icon otherwise; an image is a file like any other. Phase 1 has this one layout.

Phase 1 behaviour:

| Action | How | What changes in the data |
|---|---|---|
| Open a folder | Click it; the breadcrumb goes back up | Nothing. The current folder is view state |
| Create a folder | `+ Folder`, type a name | Nothing yet: see *Folders are derived* |
| Upload | Drop on the pane or browse: lands in the current folder. Drop on a folder row: lands in that folder | A staged row whose `fileName` is `{folder}/{name}` |
| Move | Drag a file or folder onto a folder row or a breadcrumb segment. Or the `→` action, which opens a folder picker (the path that works without a mouse and on touch) | The row's path gets a new folder part. A folder move rewrites the prefix of every row below it |
| Rename a file | Inline edit of the last segment only | The row's path gets a new last segment |
| Rename a folder | Inline edit | The prefix of every row below it |
| Delete a file | `🗑`; the row stays, dimmed, with a restore action until the save | `_deleted`, as today |
| Delete a folder | `🗑` with a confirm that states the file count | `_deleted` on every row below it; restoring the folder restores them |
| Replace, download | As in the list | As today |
| Read-only | Browse and download only | — |

### Folders are derived, never stored

The folder tree is computed from the paths of the rows: `contracts/2026/nda.pdf` implies `contracts` and `contracts/2026`. There is no folder record on the client or the server.

Two consequences:

- **An empty folder exists only in the form.** `+ Folder` adds the name to a list the component holds, so the user can create it and then drop files in. A folder still empty at the save is not sent, because there is nothing to send, and is gone after a reload. The UI labels it "empty — not saved until it holds a file". See decision 3.
- **A folder that loses its last file disappears** on the next reload. Within the form it is kept in that same list, so it does not vanish under the user's cursor.

### Path rules

One framework-free file, `data/paths.ts`, holds every rule. It imports nothing from Vue, so it can move into `src/core` later without a rewrite (decision 2).

| Rule | Reason |
|---|---|
| A path is normalised the way `ToVirtualPath()` does it | The client must predict what the server will store, or a moved file shows up elsewhere after the save |
| A folder or file name cannot contain `/` or `\`, and cannot be `.` or `..` | The server drops such segments silently |
| A row's path is `newFileName \|\| fileName` for a stored row and `fileName` for a staged one; writing goes to the same field | The rule `ListItem.vue` and `saveAll` apply today |
| A path is unique among the owner's rows that are not deleted. An upload, move or rename that would collide gets ` (2)`, ` (3)`, … before the extension | Two files with one path share a download URL, and only the first is reachable by it |
| Names compare without regard to case | The server compares with the database's collation, which on SQL Server ignores case by default. `Docs` and `docs` as two folders would merge or not depending on the database |
| A change that makes any path longer than 256 characters is refused with a message | The `FileName` column holds 256, folders included; a folder rename can push a deep file over it, and the save would fail on the database |
| A folder cannot be moved into itself or one of its own subfolders | — |

Functions, all pure: `normalizePath`, `splitPath` (folder, name), `joinPath`, `rowPath` / `setRowPath`, `listFolder(rows, folder, extraFolders)` returning subfolders and files, `allFolders(rows, extraFolders)`, `uniquePath(rows, path, except?)`, `moveRows(rows, toFolder)`, `renameFolder(rows, from, to)`, `validateName(name)`.

### Components

All in the slice, under a new `explorer/` folder:

| File | Role |
|---|---|
| `data/paths.ts` | The rules above |
| `explorer/file-manager.ts` | `useFileManager({ props, emit })`: wraps `useEntityAttachments` for the rows and adds the current folder, the list of extra (empty) folders, the entries of the current folder, and the actions of the table above. Guards every mutation on `readonly`, as `useEntityAttachments` does |
| `explorer/FileManager.vue` | Toolbar, breadcrumb, the pane as a `FileDropZone`. Props: `modelValue`, `readonly`. Keeps the `extra` slot of the list view, with the same `{ row, readonly, change }` |
| `explorer/Entry.vue` | One folder or file: icon, name with inline rename, size, actions; drag source and, for a folder, drop target |
| `explorer/FolderPicker.vue` | The `→` dialog: an indented list of every folder, in `DefaultModal` |

Styling is Bootstrap utility classes, as in the rest of the slice, plus one scoped style block for what Bootstrap has no class for (the drop highlight, the dimmed deleted state). Classes are prefixed `rg-file-manager`.

Host wiring changes by one tag:

```vue
<template #files><FileManager v-model="item.attachments" :readonly="readonly" /></template>
<!-- import { FileManager } from "../../entity-attachments" -->
```

### Saving

Unchanged, with one addition. A new file's folder travels today as the multipart file name (`saveAll` re-wraps the blob under the row's name, and the server reads `IFormFile.FileName` through `ToVirtualPath()`). That relies on the browser sending a `/` in a multipart file name untouched. To not depend on it, `saveAll` also sets `newFileName` to the row's path after each upload, so the owner's `PUT` that always follows states the path again. Where the multipart name arrived intact this is a no-op.

A host that sends files inline (`newBytes` + `newFileName`, *Files in the creating request*) needs nothing: `newFileName` already carries the path.

### What does not change

- The list view, its props and its tests.
- `EntityAttachment`, `Attachment`, the flush helpers' signatures, the four host wiring edits.
- The library's runtime API, apart from the icon keys. Everything else is template source, so the exports snapshot does not move.

## Decisions

Each has a recommendation; work can start once 1 and 2 are settled.

| # | Question | Recommendation |
|---|---|---|
| 1 | Does the file manager replace the list view or sit beside it? | **Beside it.** The list is the better tool for three ordered pictures, and it owns drag-to-reorder. The slice exports both; the scaffolder's hint names both |
| 2 | Does the path logic live in the slice, or in the library (`utilities/file-utility` or `src/core`)? | **In the slice for Phase 1**, isolated in `data/paths.ts`. A library home means public signatures, the exports snapshot and every doc layer of that module for an API that is still settling. Move it once Phase 2 has shaken it out, or when a React view needs it: `@regira/modules/react` has no UI kit or scaffold, so it has no attachments slice to share it with yet |
| 3 | Empty folders: form-only, or stored? | **Form-only.** Storing them needs a folder record on the back end. A placeholder file per folder was considered and left out: it shows up in every other client of the API |
| 4 | Where is the new source documented? | **A second guide, `ai/entities.filemanager.template.md`,** generated into the same slice folder. An agent wiring the plain list then does not load the explorer's source. The alternative is to grow `entities.attachments.template.md` from about 500 lines to roughly twice that |

## Steps

Phase 1, in order. Each step leaves the tests green.

1. `data/paths.ts` and its tests in `__tests__/template/`: normalisation against the cases `ToVirtualPath()` handles, listing, uniqueness, move, folder rename, the length limit.
2. `explorer/file-manager.ts` and its tests: uploads land in the current folder, a move keeps `sortOrder` and array order, a folder delete and restore, read-only ignores every action.
3. `Entry.vue`, `FolderPicker.vue`, `FileManager.vue`.
4. `saveAll`: the `newFileName` line, with a test that the owner's `PUT` carries the path of a newly uploaded file.
5. Icon keys in both maps: an open folder and a new folder in both; `folder`, `restore` and the file-type keys (`pdf`, `docx`, `xlsx`, `zip`, `csv`, `xml`) in the Font Awesome map, so a deleted row can be restored and a file shows its type as it does with Bootstrap; with `ui.signatures.md` and the `ui` README where they list keys.
6. Translations seeded in the shell (`newFolder`, `moveTo`, `rename`, `emptyFolder`, `dropFilesHere`, …); the existing seed test covers them.
7. `build-entity-template.mjs` reads the new guide; `scaffold.mjs` hints name both views; `_template/README.md`.
8. Docs, in final state, per `AGENTS.md` §1: `docs/attachments.md`, the entities `README.md`, `entities.patterns.md` (*Attachments*), `entities.instructions.md`, `entities.card.md`, `module.json`, the new guide, and `AGENTS.md` §2 for the new guide's name. `CHANGELOG.md` and the version (see the phase table).
9. A manual pass in a scaffolded app against a real API: the two checks under *Risks*, plus drag and drop in Chrome and Firefox.

Later phases, named only:

- **Phase 2:** image previews — a thumbnail in place of the icon and a tile grid as a second layout, with a larger preview on click; multi-select with Ctrl and Shift and bulk move or delete; a folder tree beside the pane (the picker's list, reused); keyboard (Enter, F2, Delete, arrows); sorting by name, size and date; search across folders.
- **Image previews, what Phase 2 has to solve:** a staged file previews for free from the object URL already in `row.uri`. A stored file behind a guarded download cannot be an `<img src>`, because the tag sends no `Authorization` header, so it is fetched with `useAxios().getFile` into an object URL, lazily and with a size cap. The API has no thumbnail endpoint, so until Phase 3 a preview downloads the original.
- **Phase 3, back end:** a sized download (`?width=`) so a thumbnail is not the original; folder records for empty folders; a folder as one ZIP (the back end documents the recipe for a whole owner).

## Out of scope

- Browsing files on the server page by page. The file manager works on the `attachments` array the owner already loaded; it suits an owner with up to a few hundred files. Phase 1 has no list virtualisation.
- Files that belong to no entity (a shared drive). Every file here is a link row of one owner.
- Moving a file to another owner.
- Permissions per folder.

## Risks

| Risk | Handling |
|---|---|
| A `/` in a multipart file name may not survive every browser | The `newFileName` line in *Saving* makes the owner's `PUT` authoritative. Step 9 checks the upload alone as well |
| Existing data with two files on one path | Both are shown (rows are keyed by id, not path) and both download by id through the staged or stored `uri`; nothing is renamed until the user touches one |
| Case rules differ between the client and a case-sensitive database | The client only ever merges names that differ by case; on a case-sensitive database two such folders, created outside this UI, show as one. Step 9 notes which collation was tested |
| A folder rename or move touches many rows, and the save is one owner `PUT` | That is the existing contract: every row goes in that `PUT` already. Nothing new is sent per row |
| The save uploads files before the owner's `PUT`, so a refused `PUT` leaves uploaded files in their old folder | Same as today for a rename. The rows keep their staged paths, so saving again applies them |
| An app that already scaffolded the slice does not get the new files from an npm update | The slice is a copy by design. `scaffold.mjs --attachments --force` rewrites it, including a `data/Entity.ts` the app extended; the changelog entry says so and lists the new files so they can be copied by hand |
| The slice roughly doubles in size | Decision 4 keeps the two views in separate guides; a host that only uses the list never imports `explorer/` |
