import { describe, test, expect, beforeAll, afterAll } from "vitest"
import { execFileSync } from "child_process"
import {
    existsSync,
    lstatSync,
    mkdtempSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    symlinkSync,
    unlinkSync,
    writeFileSync,
} from "fs"
import { tmpdir } from "os"
import { dirname, join, resolve } from "path"
import { fileURLToPath } from "url"

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..")
const scaffold = join(repoRoot, "_template", "scaffold.mjs")

let cwd
beforeAll(() => (cwd = mkdtempSync(join(tmpdir(), "regira-scaffold-"))))
afterAll(() => rmSync(cwd, { recursive: true, force: true }))

/** run scaffold.mjs in an isolated app root; returns its stdout */
function run(...args) {
    return execFileSync(process.execPath, [scaffold, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
}
function app(...segments) {
    return join(cwd, ...segments)
}
function isDir(...segments) {
    try {
        return statSync(app(...segments)).isDirectory()
    } catch {
        return false
    }
}
/** every file under a directory, recursively */
function walk(dir, out = []) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const abs = join(dir, entry.name)
        entry.isDirectory() ? walk(abs, out) : out.push(abs)
    }
    return out
}
/** the "@/..." specifiers of REAL import statements (the templates also mention some in comments) */
function aliasImports(dir) {
    const specs = new Set()
    for (const file of walk(dir)) {
        for (const line of readFileSync(file, "utf8").split("\n")) {
            if (/^\s*(\/\/|\*|<!--)/.test(line)) continue // commented worked-example imports
            for (const m of line.matchAll(/\bfrom\s*["'](@\/[^"']+)["']/g)) specs.add(m[1])
        }
    }
    return [...specs]
}

/** run scaffold.mjs expecting a non-zero exit; returns its stderr */
function runFailing(...args) {
    try {
        execFileSync(process.execPath, [scaffold, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    } catch (ex) {
        return `${ex.stdout || ""}${ex.stderr || ""}`
    }
    throw new Error(`expected scaffold.mjs ${args.join(" ")} to fail`)
}

describe("scaffold.mjs entity name", () => {
    test("rejects a non-PascalCase entity name", () => {
        // The name becomes a class; --rel and --owns already enforce this, while the root argument was
        // accepted verbatim and emitted `export class product extends EntityBase`.
        const err = runFailing("product", "--no-auth")

        expect(err).toContain("must be PascalCase")
        expect(err).toContain("Product")
    })

    test("warns when the entity name shadows a DOM global", () => {
        // A model class named Location shadows window.Location inside every module importing the barrel:
        // new Location() reaches the DOM constructor and throws "Illegal constructor".
        const out = run("Location", "--no-auth")

        expect(out).toContain("DOM global")
        expect(out).toContain("LocationItem")
    })

    test("a normal entity name produces no collision warning", () => {
        const out = run("Invoice", "--no-auth")

        expect(out).not.toContain("DOM global")
    })

    test("warns when an --owns or --rel class shadows a DOM global", () => {
        // The child/relation classes land in the same barrel, so they shadow the global just as effectively —
        // and the warning has to precede generation, or acting on it costs a scaffold-and-delete cycle.
        const owns = run("Diary", "--owns", "Event", "--no-auth")
        expect(owns).toContain("DOM global")
        expect(owns.indexOf("DOM global")).toBeLessThan(owns.indexOf("✓ Scaffolded"))

        const rel = run("Venue", "--rel", "Location", "--no-auth")
        expect(rel).toContain("DOM global")
        expect(rel.indexOf("DOM global")).toBeLessThan(rel.indexOf("✓ Scaffolded"))
    })
})

describe("scaffold.mjs derived paths", () => {
    test("a slice folder is kebab-cased, from the derived plural", () => {
        run("ShoppingList", "--no-auth")

        expect(isDir("src", "entities", "shopping-lists")).toBe(true)
    })

    test("an owned sub-slice folder is kebab-cased too — not flattened to one lowercase word", () => {
        // regression: childFolder was lowerFirst(pluralize(child.toLowerCase())) — the only derived path in
        // the file that skipped kebab(), emitting assets/assetassignments beside a correct shopping-lists
        const out = run("Asset", "--owns", "AssetAssignment", "--no-auth")

        expect(isDir("src", "entities", "assets", "asset-assignments")).toBe(true)
        expect(isDir("src", "entities", "assets", "assetassignments")).toBe(false)
        expect(out).toContain("../asset-assignments") // the wiring hints point at the folder that exists
        expect(out).not.toContain("assetassignments")
    })

    test("an owned name that already ends in a plural s keeps it as the folder name", () => {
        // regression: pluralize appended "es" to every trailing s, so PartyContactDetails made party-contact-detailses
        run("Party", "--owns", "PartyContactDetails", "--no-auth")

        expect(isDir("src", "entities", "parties", "party-contact-details")).toBe(true)
        expect(isDir("src", "entities", "parties", "party-contact-detailses")).toBe(false)
    })

    test("a top-level name ending in s keeps the back end's plural for its folder and API path", () => {
        // MapEntityEndpoints routes Alias at /aliases (EntityEndpointRegistry.Pluralize): a slice calling /alias gets a 404
        run("Alias", "--no-auth")

        expect(isDir("src", "entities", "aliases")).toBe(true)
        expect(readFileSync(app("src", "entities", "aliases", "config", "config.ts"), "utf8")).toContain('const api = "/aliases"')
    })

    test("--as renaming the owned collection is offered BEFORE the folder is created", () => {
        // acting on the hint means re-running with --as; once the sub-slice folder exists that needs
        // --overwrite-slice, so the hint has to come first to be actionable
        const out = run("Order", "--owns", "OrderLine", "--no-auth")

        expect(out.indexOf("--as <fieldName>")).toBeGreaterThan(-1)
        expect(out.indexOf("--as <fieldName>")).toBeLessThan(out.indexOf("✓ Owned collection OrderLine"))
    })

    test("i18n keys are camelCase and follow --plural / --singular", () => {
        run("ShoppingList", "--plural", "baskets", "--no-auth")
        run("Human", "--plural", "folks", "--singular", "contact-person", "--no-auth")
        run("InterventionType", "--no-auth")
        const config = (folder) => readFileSync(app("src", "entities", folder, "config", "config.ts"), "utf8")

        expect(config("baskets")).toContain('overviewTitle: "baskets"')
        expect(config("baskets")).toContain('detailsTitle: "shoppingList"')
        expect(config("folks")).toContain('overviewTitle: "folks"')
        expect(config("folks")).toContain('detailsTitle: "contactPerson"')
        expect(config("folks")).toContain('description: "contactPerson.description"')
        expect(config("intervention-types")).toContain('overviewTitle: "interventionTypes"')
        expect(config("intervention-types")).toContain('detailsTitle: "interventionType"')
    })

    test("names the chrome translation keys an older shell's translations.json lacks", () => {
        // A shell scaffolded before the slice chrome translated its buttons has none of these keys, and $t renders a
        // missing key raw — the new slice's buttons would read "save" / "delete".
        const appRoot = mkdtempSync(join(tmpdir(), "regira-scaffold-keys-"))
        try {
            mkdirSync(join(appRoot, "public", "data"), { recursive: true })
            writeFileSync(join(appRoot, "public", "data", "translations.json"), JSON.stringify({ deleteItem: { en: "Delete" }, cancel: { en: "Cancel" } }))
            const runIn = (...args) => execFileSync(process.execPath, [scaffold, ...args], { cwd: appRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })

            const stale = runIn("Invoice", "--no-auth")
            expect(stale).toContain('"save", "delete", "restore"')
            expect(stale).not.toContain('"cancel"')
            expect(stale).toContain("no {title} placeholder")

            writeFileSync(
                join(appRoot, "public", "data", "translations.json"),
                JSON.stringify({
                    save: 1,
                    cancel: 1,
                    delete: 1,
                    restore: 1,
                    deleteItem: { en: "Delete {title}?" },
                    edit: 1,
                    clear: 1,
                    filter: 1,
                    search: 1,
                    select: 1,
                    remove: 1,
                    download: 1,
                    selected: 1,
                    createItem: 1,
                    browseAll: 1,
                })
            )
            const current = runIn("Receipt", "--no-auth")
            expect(current).not.toContain("translations.json has no")
            expect(current).not.toContain("no {title} placeholder")
        } finally {
            rmSync(appRoot, { recursive: true, force: true })
        }
    })

    test("--as after --owns overrides the JSON key without moving the folder", () => {
        run("Invoice", "--owns", "InvoiceRow", "--as", "lines", "--no-auth")

        expect(isDir("src", "entities", "invoices", "invoice-rows")).toBe(true)
        expect(readFileSync(app("src", "entities", "invoices", "invoice-rows", "Entity.ts"), "utf8")).toContain("invoiceId")
    })

    test("refuses an owned child whose folder is one of the slice's own, and writes nothing", () => {
        // --owns Detail → details/, the slice's own details folder: Entity.ts imported a folder with no barrel, and
        // the --overwrite-slice the run then suggested removed Details.vue and Form.vue
        const err = runFailing("Receipt", "--owns", "Detail", "--no-auth")

        expect(err).toContain('"details/"')
        expect(err).toContain("--as")
        expect(isDir("src", "entities", "receipts")).toBe(false)
    })

    test("leaves an existing slice's own folder alone when the owned child's folder matches it", () => {
        run("Voucher", "--no-auth")
        const err = runFailing("Voucher", "--owns", "Detail", "--overwrite-slice", "--no-auth")

        expect(err).toContain('"details/"')
        expect(readdirSync(app("src", "entities", "vouchers", "details"))).toContain("Details.vue")
    })
})

describe("scaffold.mjs --rel", () => {
    test("imports the folder the related slice ACTUALLY lives in, honouring its --plural", () => {
        // regression: the folder was re-derived as kebab(pluralize(Rel)), so `Person --plural people`
        // produced imports from a nonexistent @/entities/persons that vue-tsc rejects
        run("Person", "--plural", "people", "--no-auth")
        run("Task", "--rel", "Person", "--no-auth")

        const imports = aliasImports(app("src", "entities", "tasks"))
        expect(imports).toContain("@/entities/people")
        expect(imports).not.toContain("@/entities/persons")
    })

    test("every emitted @/ import resolves to a directory the runs actually created", () => {
        for (const spec of aliasImports(app("src", "entities"))) {
            const rel = spec.replace(/^@\//, "").split("/")
            expect(isDir("src", ...rel), `${spec} does not exist`).toBe(true)
        }
    })

    test("falls back to the derived plural for a relation that is not scaffolded yet, and says so", () => {
        const out = run("Ticket", "--rel", "Vehicle", "--no-auth")

        expect(aliasImports(app("src", "entities", "tickets"))).toContain("@/entities/vehicles")
        expect(out).toContain("which does not exist yet")
    })

    test("the relation button renders only when the relation is set", () => {
        // bound to nothing, FormModalButton is a "create new" button — an optional FK put one on every row
        run("Expense", "--rel", "Project", "--no-auth")
        const listItem = readFileSync(app("src", "entities", "expenses", "overview", "ListItem.vue"), "utf8")

        expect(listItem).toContain('<ProjectButton v-if="item.project" :model-value="getProject(item.project)" />')
    })

    // the fields scaffold.mjs adds sit with `id`, above the placeholder `title` and its TODO block, so removing that
    // block leaves them in place
    test("puts the fields it adds to the model above the placeholder title", () => {
        run("Parcel", "--attachments", "--rel", "Courier", "--owns", "ParcelLine", "--no-auth")
        const model = readFileSync(app("src", "entities", "parcels", "data", "Entity.ts"), "utf8")
        const title = model.indexOf('title = ""')

        expect(title).toBeGreaterThan(-1)
        for (const field of [
            "courierId?: number",
            "courier?: Courier",
            "parcelLines?: Array<ParcelLine>",
            "attachments?: Array<EntityAttachment>",
        ]) {
            expect(model.indexOf(field), field).toBeGreaterThan(model.indexOf("id: number = 0"))
            expect(model.indexOf(field), field).toBeLessThan(title)
        }
    })

    // the row's fileName is a getter, so a plain row from the API reads undefined until toEntity lifts it
    test("--attachments lifts the owner's attachment rows in toEntity", () => {
        run("Binder", "--attachments", "--no-auth")
        const service = readFileSync(app("src", "entities", "binders", "data", "EntityService.ts"), "utf8")

        expect(service).toContain('import EntityAttachment from "../../entity-attachments/data/Entity"')
        expect(service).toContain("e.attachments = e.attachments.map((r) => EntityAttachment.create(r))")
    })

    test("--dir is honoured by the lookup as well as by the output", () => {
        run("Country", "--plural", "countries", "--no-auth", "--dir", "src/modules")
        run("City", "--rel", "Country", "--no-auth", "--dir", "src/modules")

        expect(isDir("src", "modules", "cities")).toBe(true)
        expect(aliasImports(app("src", "modules", "cities"))).toContain("@/modules/countries")
    })

    test("--dir takes an absolute path under src/ too", () => {
        run("Province", "--rel", "Country", "--no-auth", "--dir", app("src", "modules"))

        expect(aliasImports(app("src", "modules", "provinces"))).toContain("@/modules/countries")
    })

    test("--dir outside src/, or src/ itself, is refused before anything is written", () => {
        // the slice imports its siblings through @/, which is src/: a folder elsewhere has no alias to resolve
        expect(runFailing("Region", "--no-auth", "--dir", "lib/entities")).toContain("is not a folder under src/")
        expect(runFailing("Region", "--no-auth", "--dir", "src")).toContain("is not a folder under src/")
        expect(runFailing("Region", "--no-auth", "--dir", "src/../lib")).toContain("is not a folder under src/")

        expect(isDir("lib")).toBe(false)
        expect(isDir("src", "regions")).toBe(false)
    })

    test("--no-filter leaves that relation's advanced filter out, and keeps its column and model fields", () => {
        // an API whose SearchObject cannot filter on a relation ignores the parameter and answers every row
        run("Desk", "--no-auth")
        run("Shift", "--no-auth")
        const out = run("Rota", "--rel", "Desk", "--no-filter", "--rel", "Shift", "--as", "slot", "--no-auth")
        const slice = (...segments) => readFileSync(app("src", "entities", "rotas", ...segments), "utf8")

        expect(slice("overview", "ListItem.vue")).toContain('<DeskButton v-if="item.desk"')
        expect(slice("data", "Entity.ts")).toContain("deskId?: number")
        expect(slice("filter", "SearchObject.ts")).not.toContain("deskId")
        expect(slice("filter", "FilterAdv.vue")).not.toContain("Desk")
        // the relation without the flag keeps its filter
        expect(slice("filter", "SearchObject.ts")).toContain("slotId?: number // filter on Shift")
        expect(slice("filter", "FilterAdv.vue")).toContain('v-model:idValue="searchObject.slotId as number"')
        expect(out).toContain("No filter for Desk (--no-filter)")
        expect(out).toContain("Filter for Shift: searchObject.slotId")
    })

    test("--no-filter on every relation leaves the filter files as a run without --rel writes them", () => {
        run("Booth", "--no-auth")
        run("Lectern", "--rel", "Desk", "--as", "counter", "--no-filter", "--no-auth")
        const filter = (folder, file) => readFileSync(app("src", "entities", folder, "filter", file), "utf8")

        expect(filter("lecterns", "FilterAdv.vue")).toBe(filter("booths", "FilterAdv.vue"))
        expect(filter("lecterns", "SearchObject.ts")).toBe(filter("booths", "SearchObject.ts"))
        expect(readFileSync(app("src", "entities", "lecterns", "data", "Entity.ts"), "utf8")).toContain("counterId?: number")
    })

    test("--no-filter must come directly after a --rel, or after its --as", () => {
        expect(runFailing("Stall", "--no-filter", "--rel", "Desk", "--no-auth")).toContain("directly after the --rel")
        expect(runFailing("Stall", "--owns", "StallLine", "--no-filter", "--no-auth")).toContain("directly after the --rel")
        expect(runFailing("Stall", "--rel", "Desk", "--no-filter", "--no-filter", "--no-auth")).toContain("directly after the --rel")
        expect(isDir("src", "entities", "stalls")).toBe(false)
    })

    test("--always-visible gives that relation's column no hiding class, and the others keep their position's breakpoint", () => {
        // a relation that identifies the row (the employee an allocation is for) must not disappear on a phone
        run("Nurse", "--no-auth")
        run("Ward", "--no-auth")
        run("Allocation", "--rel", "Nurse", "--always-visible", "--rel", "Ward", "--no-auth")
        const view = (file) => readFileSync(app("src", "entities", "allocations", "overview", file), "utf8")

        expect(view("ListItem.vue")).toContain('<div class="col text-truncate">\n            <NurseButton v-if="item.nurse"')
        expect(view("List.vue")).toContain('<div class="col">{{ $t("nurse") }}</div>')
        expect(view("ListItem.vue")).toContain('<div class="col d-none d-lg-block text-truncate">\n            <WardButton')
        expect(view("List.vue")).toContain('<div class="col d-none d-lg-block">{{ $t("ward") }}</div>')
    })

    test("--always-visible chains with --as and --no-filter, and must come directly after a --rel", () => {
        run("Assignment", "--rel", "Nurse", "--as", "assignedTo", "--no-filter", "--always-visible", "--no-auth")
        const listItem = readFileSync(app("src", "entities", "assignments", "overview", "ListItem.vue"), "utf8")
        expect(listItem).toContain('<div class="col text-truncate">\n            <NurseButton v-if="item.assignedTo"')
        // the other order: the modifier first, then --as and --no-filter
        run("Duty", "--rel", "Nurse", "--always-visible", "--as", "assignedTo", "--no-filter", "--no-auth")
        const duty = (...segments) => readFileSync(app("src", "entities", "duties", ...segments), "utf8")
        expect(duty("overview", "ListItem.vue")).toContain('<div class="col text-truncate">\n            <NurseButton v-if="item.assignedTo"')
        expect(duty("filter", "FilterAdv.vue")).not.toContain("Nurse")

        expect(runFailing("Kiosk", "--always-visible", "--rel", "Nurse", "--no-auth")).toContain("directly after the --rel")
        expect(runFailing("Kiosk", "--owns", "KioskLine", "--always-visible", "--no-auth")).toContain("directly after the --rel")
        expect(runFailing("Kiosk", "--rel", "Nurse", "--always-visible", "--always-visible", "--no-auth")).toContain("directly after the --rel")
        expect(isDir("src", "entities", "kiosks")).toBe(false)
    })
})

describe("scaffold.mjs stdout", () => {
    test("the includes hint matches the includes the run actually wrote", () => {
        // regression: the CLI must never promise an includes value it did not write. It used to advertise
        // baseQueryParams.includes "<Rel>" while writing ["All"]; a --rel run now writes NO includes at all
        // (a to-one shown on every row belongs in the API's unconditional e.Includes), so the hint has to
        // point at the back-end instead of at a client flag.
        const out = run("Booking", "--rel", "Person", "--no-auth")
        const config = readFileSync(app("src", "entities", "bookings", "config", "config.ts"), "utf8")

        expect(config).toContain("baseQueryParams: {}")
        expect(config).not.toContain('includes: ["All"]')
        expect(out).toContain("baseQueryParams is left {}")
        expect(out).toContain("e.Includes")
        expect(out).not.toContain('includes ["All"]')
        expect(out).not.toContain('includes "Person"')
    })

    test("says the relation's form control is not written, with the line to add", () => {
        // the list, filter and model are wired for a --rel, the form is not; without a word the run reads as done
        const out = run("Booking2", "--rel", "Venue2", "--as", "hall", "--no-auth")
        const line = out.split("\n").find((l) => l.includes("Form for Venue2"))

        expect(line).toContain("NOT written")
        expect(line).toContain('<Venue2InputSelector v-model="item.hall" v-model:idValue="item.hallId"')
        expect(line).toContain("details/Form.vue")
    })

    test("the eager-load hint names the navigation, which --as renames, not the related class", () => {
        run("Clerk", "--no-auth")
        const out = run("Errand", "--rel", "Clerk", "--as", "assignedTo", "--no-auth")
        const hint = out.split("\n").find((l) => l.includes("Relation column for Clerk"))

        expect(hint).toContain("q.Include(x => x.AssignedTo)")
        expect(hint).not.toContain("x.Clerk)")
        // the one to-one the API gates instead
        expect(hint).toContain("unless, on a complex entity, a save's answer must leave it out")
    })

    test("still warns that an includes member the API's NAMED [Flags] enum does not declare 400s", () => {
        // the ["All"] default is gone, but a consumer who adds includes by hand still needs the 400 rule
        const out = run("Reservation", "--rel", "Person", "--no-auth")

        expect(out).toContain("NAMED [Flags]")
        expect(out).toContain("400s")
    })

    test("config.ts sets only the URLs that differ from api", () => {
        // every other *Url defaults to api; a restated saveUrl invites the edit that makes updates 404
        run("Widgetry", "--no-auth")
        const config = readFileSync(app("src", "entities", "widgetries", "config", "config.ts"), "utf8")

        expect(config).toContain('searchUrl: api + "/search"')
        expect(config).not.toMatch(/(save|details|list|delete)Url:/)
    })

    test("Form.vue's comments hold no literal closing tag, which regex-based edits mistake for markup", () => {
        run("Doodad", "--no-auth")
        const form = readFileSync(app("src", "entities", "doodads", "details", "Form.vue"), "utf8")

        for (const comment of form.match(/<!--[\s\S]*?-->/g) ?? []) {
            expect(comment, comment).not.toMatch(/<\/[A-Za-z]/)
        }
    })

    test("FilterAdv's reset button passes IconButton only the props it declares", () => {
        // an undeclared prop falls through to the DOM as an attribute: showText="true" on a <button>
        run("Gadget", "--no-auth")
        const filter = readFileSync(app("src", "entities", "gadgets", "filter", "FilterAdv.vue"), "utf8")

        expect(filter).toContain('<IconButton icon="clear"')
        expect(filter).not.toMatch(/showText|show-text/)
    })

    test("lists the (c) files to customize, all of which exist", () => {
        const out = run("Supplier", "--no-auth")

        const listed = out
            .split("\n")
            .filter((l) => l.trim().startsWith("· src"))
            .map((l) => l.trim().slice(2).trim())
        expect(listed.length).toBe(8)
        for (const f of listed) {
            expect(statSync(join(cwd, f)).isFile(), `${f} was listed but not generated`).toBe(true)
        }
    })

    test("--help prints the reference without writing anything", () => {
        const before = readdirSync(cwd)
        const out = run("--help")

        expect(out).toContain("Usage:")
        expect(out).toContain("--overwrite-slice")
        // --as renames the JSON key only: the sub-slice folder stays the kebab-cased class plural
        expect(out).toContain("order-lines/")
        expect(readdirSync(cwd)).toEqual(before)
    })
})

describe("scaffold.mjs owned collections", () => {
    test("writes no prepareItem override: the service leaves the rows marked _deleted out of a save by itself", () => {
        run("PurchaseOrder", "--owns", "PurchaseOrderLine", "--owns", "PurchaseOrderNote", "--as", "notes", "--no-auth")
        run("Colour", "--no-auth")
        for (const folder of ["purchase-orders", "colours"]) {
            const service = readFileSync(app("src", "entities", folder, "data", "EntityService.ts"), "utf8")

            expect(service).not.toContain("prepareItem")
            expect(service).not.toContain("_deleted")
            expect(service).not.toContain("TODO")
        }
    })

    test("the owned editor's CSS class is kebab-case, like every other class in the templates", () => {
        run("Menu", "--owns", "MenuItem", "--no-auth")
        const overview = readFileSync(app("src", "entities", "menus", "menu-items", "Overview.vue"), "utf8")

        expect(overview).toContain('class="menu-items-editor"')
        expect(overview).not.toContain("menuItems-editor")
        expect(overview).toContain('v-model="item.menuItems"') // the BINDING stays the camelCase JSON key
    })

    test("the add row's Enter adds the row without submitting the parent form", () => {
        // The editor renders inside the parent Form.vue's <form>, whose FormButtonsRow carries a submit button, so the
        // browser submits that form on the Enter keydown. A keyup handler runs after it: the parent saved without the
        // row. Only a keydown handler with .prevent stops the implicit submission.
        run("Basket", "--owns", "BasketLine", "--no-auth")
        const overview = readFileSync(app("src", "entities", "baskets", "basket-lines", "Overview.vue"), "utf8")
        const addRow = overview.slice(overview.indexOf('<div v-if="newItem'))
        const inputs = addRow.match(/<input\b[^>]*>/g) ?? []

        expect(inputs.length).toBeGreaterThan(0)
        for (const input of inputs) expect(input).toContain('@keydown.enter.prevent="handleSave({ saved: newItem, isNew: true })"')
        expect(overview).not.toContain("@keyup.enter")
    })

    // the owned editor binds the field, so the parent model declares it — as --rel declares its own
    test("declares each owned field on the parent model it scaffolds", () => {
        const out = run("Workshop", "--owns", "WorkshopLine", "--owns", "WorkshopTag", "--as", "tags", "--picker", "Tag", "--no-auth")
        const model = readFileSync(app("src", "entities", "workshops", "data", "Entity.ts"), "utf8")

        expect(model).toContain('import type { Entity as WorkshopLine } from "../workshop-lines"')
        expect(model).toContain('import type { Entity as WorkshopTag } from "../workshop-tags"')
        expect(model).toContain("    workshopLines?: Array<WorkshopLine>")
        expect(model).toContain("    tags?: Array<WorkshopTag>")
        expect(out).toMatch(/✓ .*Entity\.ts\s+field\s+tags\?: Array<WorkshopTag>/)
    })

    test("leaves an existing parent's model alone and prints the field to add", () => {
        run("Vendor", "--no-auth")
        const before = readFileSync(app("src", "entities", "vendors", "data", "Entity.ts"), "utf8")
        const out = run("Vendor", "--owns", "VendorLine", "--no-auth")

        expect(readFileSync(app("src", "entities", "vendors", "data", "Entity.ts"), "utf8")).toBe(before)
        expect(out).toMatch(/1\. .*Entity\.ts\s+field\s+vendorLines\?: Array<VendorLine>/)
    })

    test("--picker emits chips over a plain join row, not the scalar editable table", () => {
        // A pure join has nothing to type into, and InputSelectorInline constrains rows to
        // `{ _deleted?, id? }` — giving it the EntityBase row class is what makes add({...}) fail to compile.
        run("Article", "--owns", "ArticleCategory", "--as", "categories", "--picker", "Category", "--no-auth")
        const dir = ["src", "entities", "articles", "article-categories"]
        const entity = readFileSync(app(...dir, "Entity.ts"), "utf8")
        const overview = readFileSync(app(...dir, "Overview.vue"), "utf8")

        expect(entity).toContain("export interface ArticleCategory")
        expect(entity).toContain("categoryId: number")
        expect(entity).not.toContain("extends EntityBase")
        expect(overview).toContain("InputSelectorInline")
        expect(overview).toContain("add({ categoryId: x.id!, category: x })")
        expect(overview).not.toContain("useOwnedCollection")
    })

    test("--picker names the OTHER side of the join", () => {
        expect(() => run("Article", "--owns", "ArticleCategory", "--picker", "ArticleCategory", "--no-auth")).toThrow(/repeats the --owns class/)
        expect(() => run("Article", "--rel", "Category", "--picker", "Category", "--no-auth")).toThrow(/directly after the --owns/)
    })

    test("--picker naming the slice itself is refused and points to the hand-written recipe", () => {
        // the join row's picked FK would be memberId, the parent FK's own name, and the chips would import the
        // slice's own barrel
        const err = runFailing("Member", "--owns", "MemberFriend", "--as", "friends", "--picker", "Member", "--no-auth")

        expect(err).toContain("names the Member slice itself")
        expect(err).toContain("Shapes --owns does not scaffold")
        expect(isDir("src", "entities", "members")).toBe(false)
    })

    test("--fk overrides the child's FK to the parent", () => {
        // The default FK derives from the parent CLASS name, but the wire key follows the C# PROPERTY —
        // a `QCreditRequest` child whose FK property is `RequestId` needs requestId, not qCreditRequestId.
        run("CreditRequest", "--owns", "CreditRequestItem", "--as", "items", "--fk", "requestId", "--no-auth")
        const entity = readFileSync(app("src", "entities", "credit-requests", "credit-request-items", "Entity.ts"), "utf8")

        expect(entity).toContain("requestId?: number")
        expect(entity).not.toContain("creditRequestId")
    })

    test("without --fk the FK defaults to the parent class name, and the run says so", () => {
        const out = run("WorkOrder", "--owns", "WorkOrderStep", "--no-auth")
        const entity = readFileSync(app("src", "entities", "work-orders", "work-order-steps", "Entity.ts"), "utf8")

        expect(entity).toContain("workOrderId?: number")
        expect(out).toContain('defaulting its FK to the parent to "workOrderId"')
    })

    test("a --picker join gets no FK hint — the flag it would suggest is rejected for pure joins", () => {
        // The join row carries only the two FKs, so there is no parent FK to rename; acting on the hint
        // hard-errors with "--fk does not apply to … --picker".
        const out = run("Article", "--owns", "ArticleTag", "--as", "tags", "--picker", "Tag", "--no-auth")

        expect(out).not.toContain("defaulting its FK to the parent")
        expect(() => run("Post", "--owns", "PostTag", "--as", "tags", "--picker", "Tag", "--fk", "postId", "--no-auth")).toThrow(
            /--fk does not apply/
        )
    })

    test("--fk validates its value and placement", () => {
        expect(() => run("Ledger", "--owns", "LedgerLine", "--fk", "request", "--no-auth")).toThrow(/ending in "Id"/)
        expect(() => run("Ledger", "--rel", "Account", "--fk", "accountId", "--no-auth")).toThrow(/directly after the --owns/)
    })

    test("--fk on a --picker join is rejected", () => {
        // The join template carries no parent FK on the client (Related() sets it server-side), so an
        // accepted-but-ignored --fk would read as a successful rename.
        expect(() => run("Order", "--owns", "OrderTag", "--as", "tags", "--picker", "Tag", "--fk", "orderId", "--no-auth")).toThrow(
            /--fk does not apply/
        )
    })
})

describe("scaffold.mjs --no-auth", () => {
    // 40+ calls pass --no-auth for convenience but nothing asserted on what stripping produced, so a marker
    // that stopped matching would go unnoticed — the hook removed while the comment describing it stayed.
    test("leaves no trace of the auth hook in an entity slice", () => {
        run("Kiosk", "--no-auth")

        for (const file of ["overview/Overview.vue", "details/Details.vue", "selecting/SelectorDropdown.vue"]) {
            const src = readFileSync(app("src", "entities", "kiosks", ...file.split("/")), "utf8")
            expect(src, `${file} mentions auth`).not.toMatch(/auth/i)
            expect(src, `${file} kept the marker comment`).not.toMatch(/no-auth app:/i)
            expect(src, `${file} kept the hook's comment block`).not.toMatch(/token arrives/i)
        }
        const selectorSearch = readFileSync(app("src", "entities", "kiosks", "selecting", "SelectorSearch.vue"), "utf8")
        expect(selectorSearch, "SelectorSearch's comment ends mid-sentence").toMatch(/\.\nonMounted\(searchHandler\)/)
    })

    test("keeps SelectorDropdown loading on mount without the hook", () => {
        run("Beacon", "--no-auth")

        const src = readFileSync(app("src", "entities", "beacons", "selecting", "SelectorDropdown.vue"), "utf8")
        expect(src).toContain("onMounted(load)")
        expect(src).not.toContain("onAuthenticated")
    })

    test("drops `load` from Details' useDetails destructure — it exists only to feed the hook", () => {
        run("Terminal", "--no-auth")

        const details = readFileSync(app("src", "entities", "terminals", "details", "Details.vue"), "utf8")
        expect(details).toContain("useDetails(service)")
        expect(details).not.toMatch(/\bload\b/)
    })

    test("without --no-auth the hook and its comment both survive", () => {
        run("Terminus")

        const overview = readFileSync(app("src", "entities", "terminuses", "overview", "Overview.vue"), "utf8")
        expect(overview).toContain("onAuthenticated(")
        expect(overview).toMatch(/no-auth app:/i) // the marker the stripper keys on
    })
})

describe("scaffold.mjs --overwrite-slice", () => {
    // The clean replace used to wipe the whole slice folder before re-emitting the template. An owned
    // sub-slice lives INSIDE that folder and is only re-emitted when the run repeats its --owns, so
    // re-running the flag without it silently destroyed the hand-authored child files and exited 0.
    test("keeps a nested owned sub-slice the run does not regenerate", () => {
        run("Purchase", "--owns", "PurchaseLine", "--no-auth")
        const childEntity = app("src", "entities", "purchases", "purchase-lines", "Entity.ts")
        writeFileSync(childEntity, "// hand-authored\n")

        const out = run("Purchase", "--overwrite-slice", "--no-auth") // note: no --owns

        expect(readFileSync(childEntity, "utf8")).toContain("hand-authored")
        expect(out).toContain("purchase-lines") // and it names what it kept rather than silently keeping it
    })

    test("repeating the --owns does replace the sub-slice", () => {
        run("Delivery", "--owns", "DeliveryLine", "--no-auth")
        const childEntity = app("src", "entities", "deliveries", "delivery-lines", "Entity.ts")
        writeFileSync(childEntity, "// hand-authored\n")

        run("Delivery", "--owns", "DeliveryLine", "--overwrite-slice", "--no-auth")

        expect(readFileSync(childEntity, "utf8")).not.toContain("hand-authored")
    })

    test("still replaces the slice's own (c) files", () => {
        run("Shipment", "--no-auth")
        const form = app("src", "entities", "shipments", "details", "Form.vue")
        writeFileSync(form, "<!-- hand-authored -->\n")

        run("Shipment", "--overwrite-slice", "--no-auth")

        expect(readFileSync(form, "utf8")).not.toContain("hand-authored")
    })

    test("a hand-added folder is reported for review, not as a sub-slice to re-pass --owns for", () => {
        // The scoped delete keeps every entry the template does not emit, folders included — but only an
        // owned sub-slice can be replaced by repeating its --owns. Offering that advice for a components/
        // or __tests__/ folder points the reader at a run that would scaffold something unrelated.
        run("Consignment", "--owns", "ConsignmentLine", "--no-auth")
        mkdirSync(app("src", "entities", "consignments", "components"), { recursive: true })
        writeFileSync(app("src", "entities", "consignments", "components", "Badge.vue"), "<!-- mine -->\n")
        writeFileSync(app("src", "entities", "consignments", "notes.md"), "mine\n")

        const out = run("Consignment", "--overwrite-slice", "--no-auth")
        const subSliceLine = out.split("\n").find((l) => l.includes("Kept nested sub-slice"))
        const reviewLine = out.split("\n").find((l) => l.includes("Also kept"))

        expect(subSliceLine).toContain("consignment-lines")
        expect(subSliceLine).not.toContain("components")
        expect(reviewLine).toContain("components")
        expect(reviewLine).toContain("notes.md")
        expect(isDir("src", "entities", "consignments", "components")).toBe(true) // kept, not deleted
    })
})

describe("scaffold.mjs self-referencing --rel", () => {
    test("a --rel naming the scaffolded entity is skipped with a hand-wiring hint", () => {
        // The generated relation blocks import from the related slice's BARREL — for a self-relation
        // (Employee → manager) that is the slice's own barrel, a self-import cycle through store.ts.
        const out = run("Employee", "--rel", "Employee", "--no-auth")

        expect(out).toContain("references the Employee slice itself — skipped")
        const listItem = readFileSync(app("src", "entities", "employees", "overview", "ListItem.vue"), "utf8")
        expect(listItem).not.toContain('from "@/entities/employees"')
    })
})

describe("scaffold.mjs --shell config.json", () => {
    // --shell writes into the app ROOT, so every run gets its own
    const roots = []
    afterAll(() => roots.forEach((dir) => rmSync(dir, { recursive: true, force: true })))
    function shell(...args) {
        const root = mkdtempSync(join(tmpdir(), "regira-shell-"))
        roots.push(root)
        execFileSync(process.execPath, [scaffold, "--shell", ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
        return (...segments) => readFileSync(join(root, ...segments), "utf8")
    }
    function shellConfig(...args) {
        return shell(...args)("public", "config.json")
    }

    // _template/app-shell is generated from entities.shell.template.md: an edit made only in the generated file is lost
    // on the next build, so pin what the navigation ships in both variants
    test("the navigation hides an entry the route guard would refuse, and a --no-auth shell shows every entry", () => {
        const nav = ["src", "components", "entity-navigation", "functions.ts"]
        const withAuth = shell()(...nav)
        const noAuth = shell("--no-auth")(...nav)

        expect(withAuth).toContain("routeAllows(router.resolve({ name }), authStore)")
        expect(withAuth).not.toContain("=> true")
        expect(noAuth).toContain("const hasAccess = (_config: IConfig) => true")
        expect(noAuth).not.toMatch(/auth|router/i)
    })

    test("the header hides the menu and the search while nobody is signed in, and a --no-auth shell always shows them", () => {
        const header = ["src", "components", "layout", "TheHeader.vue"]
        const withAuth = shell()(...header)
        const noAuth = shell("--no-auth")(...header)

        expect(withAuth).toContain('<NavBar v-if="!$auth.enabled || $auth.isAuthenticated" @select="closeMenu" />')
        expect(withAuth).toContain('<NavSearch v-if="!$auth.enabled || $auth.isAuthenticated" @search="closeMenu" />')
        expect(withAuth.match(/<Nav(Bar|Search)\b/g)).toHaveLength(2)
        expect(withAuth).not.toMatch(/@(no)?auth:/)
        expect(noAuth).toContain('<NavBar @select="closeMenu" />')
        expect(noAuth).toContain('<NavSearch @search="closeMenu" />')
        expect(noAuth.match(/<Nav(Bar|Search)\b/g)).toHaveLength(2)
        expect(noAuth).not.toContain("$auth")
        expect(noAuth).not.toMatch(/@(no)?auth:/)
    })

    test("--no-auth drops the auth-only keys — no marker can live in JSON, so the file is edited by key", () => {
        const raw = shellConfig("--no-auth")
        const config = JSON.parse(raw)

        expect(config).not.toHaveProperty("loginUrl")
        expect(config).not.toHaveProperty("clientApp")
        expect(config.api).toBeTruthy() // everything else survives
        expect(config.navigation).toBeTruthy()
    })

    test("the surviving keys keep their hand-written formatting — the file is not re-stringified", () => {
        const raw = shellConfig("--no-auth")

        expect(raw).toContain('"title": { "en"') // still inline, not reflowed onto three lines
        expect(raw).toContain('    "isDebug"') // still 4-space indented
    })

    test("an auth app keeps clientApp, and signs in at the API's own auth endpoint", () => {
        // a loginUrl overrides login()'s default "auth" under the axios base — the placeholder one sent every sign-in
        // to a host that does not exist
        const config = JSON.parse(shellConfig())

        expect(config.clientApp).toBeTruthy()
        expect(config).not.toHaveProperty("loginUrl")
    })

    test("an auth shell says clientApp must be the API's JWT audience", () => {
        const root = mkdtempSync(join(tmpdir(), "regira-shell-"))
        roots.push(root)
        const out = execFileSync(process.execPath, [scaffold, "--shell"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })

        expect(out).toMatch(/clientApp[^\n]*JWT audience/)
    })

    test("the API is called on the SPA's own origin, through a Vite proxy for /api", () => {
        // one of the two shapes the URL contract allows: an absolute origin without the "api" prefix fits neither
        const read = shell("--no-auth")

        expect(JSON.parse(read("public", "config.json")).api).toBe("/api")
        expect(read("vite.config.ts")).toMatch(/proxy:\s*\{\s*"\/api":\s*\{\s*target:\s*"https:\/\/localhost:\d+"[^}]*xfwd:\s*true/)
    })

    test("--no-auth drops the auth UI's texts and its #loginModal host", () => {
        const authTexts = ["signIn", "signOut", "account", "resetPassword", "recoveryMailSent", "username", "password", "signInFailed", "passwordsDontMatch"]
        const read = shell("--no-auth")
        const translations = JSON.parse(read("public", "data", "translations.json"))

        for (const key of authTexts) expect(translations, key).not.toHaveProperty(key)
        expect(translations).toHaveProperty("save") // the slices' chrome stays
        expect(read("index.html")).not.toContain("loginModal")
        expect(read("index.html")).toContain('id="modals"')
        expect(read("index.html")).not.toContain("@auth")
    })

    test("the account screens translate their forms with keys the shell's translations.json holds", () => {
        const read = shell()
        const translations = JSON.parse(read("public", "data", "translations.json"))
        const screens = [read("src", "App.vue"), read("src", "views", "AccountView.vue"), read("src", "views", "ResetPasswordView.vue")]
        const keys = new Set(screens.flatMap((source) => [...source.matchAll(/\$t\(["']([^"']+)["']/g)].map((m) => m[1])))

        expect(keys).toContain("signInFailed") // the forms' labels, not only the headings
        expect([...keys].filter((key) => !(key in translations))).toEqual([])
    })

    test("--no-auth leaves out the sign-in page, its /401 route and the role names nothing reads", () => {
        const read = shell("--no-auth")
        const exists = (...segments) => {
            try {
                read(...segments)
                return true
            } catch {
                return false
            }
        }

        expect(exists("src", "infrastructure", "permissions.ts")).toBe(false)
        expect(exists("src", "views", "Unauthorized.vue")).toBe(false)
        expect(read("src", "router", "routes.ts")).not.toMatch(/Unauthorized|\/401/)
        expect(read("src", "router", "routes.ts")).toContain('"/403"') // the other error pages stay
    })

    test("the shell installs loadingPlugin without an image, so loading shows the built-in spinner", () => {
        // an img replaces the spinner: the 1×1 transparent placeholder made every loading state blank
        const main = shell()("src", "main.ts")

        expect(main).toMatch(/app\.use\(loadingPlugin\)/)
        expect(main).not.toMatch(/data:image|loadingImg/)
    })

    test("the shell ships a favicon and links it, so a page load requests no missing icon", () => {
        const read = shell("--no-auth")

        expect(read("public", "favicon.svg")).toContain("<svg")
        expect(read("index.html")).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />')
    })

    test("a --no-auth shell remembers the chosen language too", () => {
        // the language persistence lived in the auth-only user-plugin, so a --no-auth app forgot it on every reload
        const read = shell("--no-auth")
        const main = read("src", "main.ts")

        expect(read("src", "infrastructure", "lang-plugin.ts")).toContain('localStorage.setItem("lang", code)')
        expect(main).toContain('import { plugin as langStoragePlugin } from "@/infrastructure/lang-plugin"')
        expect(main).toMatch(/app\.use\(langPlugin, [^\n]*\)\n\s*app\.use\(langStoragePlugin\)/)
        expect(main).not.toContain("user-plugin")
    })

    test("a --no-auth routes.ts says nothing about sign-in", () => {
        expect(shell("--no-auth")("src", "router", "routes.ts")).not.toMatch(/login|auth-on/i)
    })

    test("an auth app keeps its sign-in page, /401 route and role names", () => {
        const read = shell()

        expect(read("src", "infrastructure", "permissions.ts")).toContain("Roles")
        expect(read("src", "views", "Unauthorized.vue")).toContain("401")
        expect(read("src", "router", "routes.ts")).toContain('"/401"')
    })

    test("an auth app keeps the auth texts and the #loginModal host", () => {
        const read = shell()

        expect(JSON.parse(read("public", "data", "translations.json"))).toHaveProperty("signIn")
        expect(read("index.html")).toContain('<div id="loginModal"')
        expect(read("index.html")).not.toContain("@auth")
    })
})

describe("scaffold.mjs guards", () => {
    test("refuses to silently regenerate an existing slice", () => {
        run("Widget", "--no-auth")

        expect(() => run("Widget", "--no-auth")).toThrow(/already exists/)
    })

    test("rejects a misplaced --as", () => {
        expect(() => run("Thing", "--as", "stuff", "--no-auth")).toThrow(/must come directly after/)
    })

    test("rejects an --as that names the FK instead of the navigation property", () => {
        expect(() => run("Thing", "--rel", "Employee", "--as", "assignedToEmployeeId", "--no-auth")).toThrow(/not its FK/)
    })

    test("catches a Git-Bash-expanded --api path", () => {
        mkdirSync(app("ignored"), { recursive: true })
        expect(() => run("Thing", "--api", "/C:/Program Files/Git/products", "--no-auth")).toThrow(/expanded the leading slash/)
    })

    test("refuses a non-PascalCase --owns child before the parent is written", () => {
        // the parent would import a child slice that is never scaffolded, and vue-tsc fails on it (TS2307)
        expect(runFailing("Waybill", "--owns", "waybillLine", "--no-auth")).toContain("--owns requires a PascalCase child class name")
        expect(isDir("src", "entities", "waybills")).toBe(false)
    })

    test("refuses a --plural that is not a kebab-case folder name before anything is written", () => {
        // --plural becomes a folder under --dir: a path writes outside it, and a following flag is not a name
        expect(runFailing("Coupon", "--plural", "../../lib/coupons", "--no-auth")).toContain("--plural requires a kebab-case folder name")
        expect(runFailing("Coupon", "--plural", "--no-auth")).toContain("--plural requires a kebab-case folder name")
        expect(isDir("lib")).toBe(false)
        expect(isDir("src", "entities", "coupons")).toBe(false)
    })

    test("refuses an upper-case --plural", () => {
        // the folder and route prefix would be pEOPLE: only the first letter is lowered
        expect(runFailing("Person", "--plural", "PEOPLE", "--no-auth")).toContain("--plural requires a kebab-case folder name")
        expect(runFailing("Person", "--plural", "People", "--no-auth")).toContain("--plural requires a kebab-case folder name")
    })

    test("refuses a value flag without its value before anything is written", () => {
        // the next flag was read as the value: `--api --no-auth` emitted const api = "/--no-auth", and every request 404s
        expect(runFailing("Rebate", "--api", "--no-auth")).toContain("--api requires a value, but is followed by --no-auth")
        expect(runFailing("Rebate", "--no-auth", "--singular")).toContain("--singular requires a value.")
        expect(runFailing("--ui", "--dir", "src/components/ui")).toContain("--ui requires a value, but is followed by --dir")
        expect(isDir("src", "entities", "rebates")).toBe(false)
    })
})

describe("scaffold.mjs --modal", () => {
    test("sets isComplex false and keeps the advanced-filter toggle on, which isComplex would otherwise hide", () => {
        const out = run("Dossier", "--modal", "--no-auth")
        const config = readFileSync(app("src", "entities", "dossiers", "config", "config.ts"), "utf8")
        const filter = readFileSync(app("src", "entities", "dossiers", "filter", "Filter.vue"), "utf8")

        expect(config).toMatch(/^\s*isComplex: false,/m)
        expect(config).not.toMatch(/isComplex: true/)
        expect(filter).toMatch(/<FilterInline v-model="searchObject" :show-toggle-adv="true"/)
        expect(out).toContain("Modal slice")
    })

    test("without --modal the slice is a page entity and the toggle follows isComplex", () => {
        run("Quire", "--no-auth")

        expect(readFileSync(app("src", "entities", "quires", "config", "config.ts"), "utf8")).toMatch(/^\s*isComplex: true,/m)
        expect(readFileSync(app("src", "entities", "quires", "filter", "Filter.vue"), "utf8")).not.toContain("show-toggle-adv")
    })

    test("is refused on an existing slice it would leave untouched", () => {
        run("Coffer", "--no-auth")

        expect(runFailing("Coffer", "--modal", "--owns", "CofferLine", "--no-auth")).toContain("--modal rewrites the slice's own")
        expect(isDir("src", "entities", "coffers", "coffer-lines")).toBe(false)
    })
})

describe("scaffold.mjs --data-only", () => {
    test("writes the data layer and a plugin without routes, and nothing else", () => {
        const out = run("Hamper", "--data-only", "--no-auth")
        const root = app("src", "entities", "hampers")

        expect(readdirSync(root).sort()).toEqual(["config", "data", "index.ts", "setup.ts"])
        const setup = readFileSync(join(root, "setup.ts"), "utf8")
        expect(setup).not.toMatch(/createRoutes|RouteRecordRaw|DetailsSummary|routes\.push/)
        expect(setup).toContain("install(app: App<Element>) {")
        expect(setup).toContain("$configs[Entity.name] = config")
        const barrel = readFileSync(join(root, "index.ts"), "utf8")
        expect(barrel).not.toMatch(/\.\/(filter|selecting|details|overview)\//)
        expect(barrel).toContain('export { default as useEntityStore } from "./data/store"')
        expect(barrel).toContain('export { default as plugin } from "./setup"')
        // only the two (c) files it emits are listed, and the navigation warning names the missing route
        const listed = out.split("\n").filter((l) => l.trim().startsWith("· src"))
        expect(listed).toHaveLength(2)
        expect(out).toContain("HamperOverview route it does not have")
    })

    test("refuses the flags that write into views, before anything is written", () => {
        for (const flags of [["--rel", "Hamper"], ["--owns", "TillLine"], ["--attachments"], ["--modal"]]) {
            expect(runFailing("Till", "--data-only", ...flags, "--no-auth")).toContain("--data-only scaffolds no views")
        }
        expect(isDir("src", "entities", "tills")).toBe(false)
    })
})

describe("scaffold.mjs plugin registration", () => {
    // every case writes its own src/entities/index.ts, so each gets its own app root
    const roots = []
    afterAll(() => roots.forEach((dir) => rmSync(dir, { recursive: true, force: true })))
    function appRoot({ shell = false, aggregator } = {}) {
        const root = mkdtempSync(join(tmpdir(), "regira-register-"))
        roots.push(root)
        const scaffoldHere = (...args) =>
            execFileSync(process.execPath, [scaffold, ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
        if (shell) scaffoldHere("--shell", "--no-auth")
        const index = join(root, "src", "entities", "index.ts")
        if (aggregator !== undefined) {
            mkdirSync(dirname(index), { recursive: true })
            writeFileSync(index, aggregator)
        }
        return { run: scaffoldHere, index, read: () => readFileSync(index, "utf8") }
    }
    const handBack = /Then register its plugin in src[\\/]entities[\\/]index\.ts/

    test("registers a generated slice in the shell's aggregator: the import and the end of the plugins array", () => {
        const { run, read } = appRoot({ shell: true })

        const out = run("ShoppingList", "--no-auth")
        run("Cart", "--data-only", "--no-auth")
        run("Department", "--modal", "--no-auth")

        expect(out).toMatch(/Registered its plugin in src[\\/]entities[\\/]index\.ts \(shoppingListPlugin/)
        expect(out).not.toMatch(handBack)
        const index = read()
        expect(index).toContain('import { plugin as shoppingListPlugin } from "./shopping-lists"\n')
        expect(index).toContain('import { plugin as cartPlugin } from "./carts"\n')
        expect(index).toContain('import { plugin as departmentPlugin } from "./departments"\n')
        expect(index).toMatch(/^export const plugins: any\[\] = \[shoppingListPlugin, cartPlugin, departmentPlugin\]$/m)
        // the imports follow the file's own, above the commented worked example
        expect(index.indexOf("shoppingListPlugin }")).toBeGreaterThan(index.indexOf('from "vue-router"'))
        expect(index.indexOf("departmentPlugin }")).toBeLessThan(index.indexOf("//   import { plugin as productPlugin }"))
    })

    test("is idempotent: a run that finds the plugin listed leaves the file unchanged", () => {
        const { run, read } = appRoot({ shell: true })
        run("Product", "--no-auth")
        const once = read()

        const out = run("Product", "--overwrite-slice", "--no-auth")

        expect(read()).toBe(once)
        expect(out).toContain("already registers its plugin (productPlugin) — left as-is")
        // one real import: the shell's commented worked example names productPlugin too, and does not count as one
        expect(once.match(/^import \{ plugin as productPlugin \}/gm)).toHaveLength(1)
        expect(once).toMatch(/^export const plugins: any\[\] = \[productPlugin\]$/m)
    })

    test("follows a multi-line array, its trailing commas, CRLF line endings and single quotes", () => {
        const { run, read } = appRoot({
            aggregator:
                "import type { App } from 'vue'\r\n" +
                "import { plugin as categoryPlugin } from './categories'\r\n" +
                "\r\n" +
                "export const plugins = [\r\n" +
                "    // order matters\r\n" +
                "    categoryPlugin,\r\n" +
                "]\r\n",
        })

        run("Product", "--no-auth")

        expect(read()).toBe(
            "import type { App } from 'vue'\r\n" +
                "import { plugin as categoryPlugin } from './categories'\r\n" +
                "import { plugin as productPlugin } from './products'\r\n" +
                "\r\n" +
                "export const plugins = [\r\n" +
                "    // order matters\r\n" +
                "    categoryPlugin,\r\n" +
                "    productPlugin,\r\n" +
                "]\r\n"
        )
    })

    test("names the slice's own binding when another slice's import comes first", () => {
        const aggregator =
            'import { plugin as categoryPlugin } from "./categories"\nimport { plugin as productPlugin } from "./products"\nexport const plugins = [categoryPlugin, productPlugin]\n'
        const { run, read } = appRoot({ aggregator })

        const out = run("Product", "--no-auth")

        expect(out).toContain("already registers its plugin (productPlugin) — left as-is")
        expect(read()).toBe(aggregator)
    })

    test("never puts the import inside a block comment", () => {
        const { run, read } = appRoot({
            aggregator: 'import type { App } from "vue"\n/*\nimport { plugin as oldPlugin } from "./old"\n*/\nexport const plugins = []\n',
        })

        run("Product", "--no-auth")

        expect(read()).toBe(
            'import type { App } from "vue"\nimport { plugin as productPlugin } from "./products"\n/*\nimport { plugin as oldPlugin } from "./old"\n*/\nexport const plugins = [productPlugin]\n'
        )
    })

    test("keeps a byte-order mark at the start of the file", () => {
        const { run, read } = appRoot({ aggregator: '﻿import type { App } from "vue"\nexport const plugins = []\n' })

        run("Product", "--no-auth")

        expect(read()).toBe('﻿import type { App } from "vue"\nimport { plugin as productPlugin } from "./products"\nexport const plugins = [productPlugin]\n')
    })

    test("writes into the --dir folder's aggregator", () => {
        const root = appRoot({ aggregator: "export const plugins = []\n" })
        const modules = join(dirname(dirname(root.index)), "modules", "index.ts")
        mkdirSync(dirname(modules), { recursive: true })
        writeFileSync(modules, "export const plugins = []\n")

        root.run("Product", "--dir", "src/modules", "--no-auth")

        expect(readFileSync(modules, "utf8")).toBe('import { plugin as productPlugin } from "./products"\nexport const plugins = [productPlugin]\n')
        expect(root.read()).toBe("export const plugins = []\n")
    })

    test("falls back to the printed step, and leaves the file as it is, when it cannot register", () => {
        const cases = {
            // no aggregator yet
            missing: undefined,
            // no plugins array
            noArray: "export default { install() {} }\n",
            // only a commented-out one
            commented: "// export const plugins = [productPlugin]\nexport default {}\n",
            // two declarations
            twice: "export const plugins = []\nconst plugins = []\n",
            // an array built some other way
            computed: "export const plugins = [...base, [nested]]\n",
            // the last entry carries a comment a comma would land behind
            trailingComment: "export const plugins = [\n    categoryPlugin // first\n]\n",
            // imported from the slice but not listed
            unlisted: 'import { plugin as productPlugin } from "./products"\nexport const plugins = []\n',
            // the same without semicolons, behind another slice's import that IS listed: the import lookup must not
            // run on from the first import and read its binding
            unlistedAfterAnother:
                'import { plugin as categoryPlugin } from "./categories"\nimport { plugin as productPlugin } from "./products"\nexport const plugins = [categoryPlugin]\n',
            // the identifier is taken
            taken: 'import productPlugin from "./other"\nexport const plugins = [productPlugin]\n',
        }
        for (const [label, aggregator] of Object.entries(cases)) {
            const { run, index, read } = appRoot({ aggregator })

            const out = run("Product", "--no-auth")

            expect(out, label).toMatch(handBack)
            expect(out, label).not.toContain("Registered its plugin")
            if (aggregator === undefined) expect(existsSync(index), label).toBe(false)
            else expect(read(), label).toBe(aggregator)
        }
    })
})

describe("scaffold.mjs output type-checks", () => {
    // vue-tsc over a scaffolded app, which reads @regira/modules through its exports map as an install does: the
    // built dist/, so the test skips until `npm run build` has run
    const built = existsSync(join(repoRoot, "dist", "vue", "entities", "index.d.ts"))
    let root
    afterAll(() => {
        if (!root) return
        // the app's node_modules entries link into this repository: unlink them before the folder is removed
        const unlinkAll = (dir) => {
            if (!existsSync(dir)) return
            for (const entry of readdirSync(dir)) {
                const abs = join(dir, entry)
                if (lstatSync(abs).isSymbolicLink()) unlinkSync(abs)
                else if (entry === "@regira") unlinkAll(abs)
            }
        }
        unlinkAll(join(root, "node_modules"))
        rmSync(root, { recursive: true, force: true })
    })

    test.skipIf(!built)(
        "slices type-check: a number and a string key, --modal, --data-only, --rel with and without --no-filter, --attachments, config.canWrite and liftDates",
        () => {
            // the slice is key-generic: `id: string = ""` (a Guid or code key) compiles as the default `id: number = 0` does
            root = mkdtempSync(join(tmpdir(), "regira-typecheck-"))
            const scaffoldHere = (...args) =>
                execFileSync(process.execPath, [scaffold, ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
            scaffoldHere("--shell", "--no-auth")
            scaffoldHere("Note", "--no-auth")
            scaffoldHere("Tag", "--no-auth")
            scaffoldHere("Memo", "--modal", "--no-auth")
            scaffoldHere("Basket", "--data-only", "--no-auth")
            // one relation filtered and one not, and a slice whose only relation is not: its FilterAdv.vue stays as shipped
            scaffoldHere("Book", "--rel", "Note", "--no-filter", "--rel", "Memo", "--no-auth")
            scaffoldHere("Shelf", "--rel", "Note", "--no-filter", "--no-auth")
            // the shared attachments slice, wired into an owner (add, rename, replace, remove, reorder)
            scaffoldHere("Folder", "--attachments", "--no-auth")
            const model = join(root, "src", "entities", "tags", "data", "Entity.ts")
            writeFileSync(model, readFileSync(model, "utf8").replace(/^(\s*)id: number = 0\b/m, '$1id: string = ""'))
            expect(readFileSync(model, "utf8")).toMatch(/^\s*id: string = ""/m)

            // a config that gates writes, and a toEntity that lifts a date field the model types as Date
            const edit = (path, change) => writeFileSync(path, change(readFileSync(path, "utf8")))
            const note = (...segments) => join(root, "src", "entities", "notes", ...segments)
            edit(note("config", "config.ts"), (s) => s.replace(/^(\s*)isComplex: true,/m, "$1canWrite: () => false,\n$1isComplex: true,"))
            edit(note("data", "Entity.ts"), (s) => s.replace(/^(\s*)lastModified\?: Date$/m, "$1lastModified?: Date\n$1dueOn?: Date"))
            edit(note("data", "EntityService.ts"), (s) =>
                s
                    .replace("import { EntityServiceBase, type IConfig }", "import { EntityServiceBase, liftDates, type IConfig }")
                    .replace(
                        "Object.assign(this.createInstance(Entity as new () => Entity), item || {})",
                        'liftDates(Object.assign(this.createInstance(Entity as new () => Entity), item || {}), "dueOn")'
                    )
            )
            expect(readFileSync(note("config", "config.ts"), "utf8")).toContain("canWrite: () => false,")
            expect(readFileSync(note("data", "Entity.ts"), "utf8")).toContain("dueOn?: Date")
            expect(readFileSync(note("data", "EntityService.ts"), "utf8")).toContain('item || {}), "dueOn")')
            // liftDates takes only the fields a model types as Date: a DateOnly string is a type error
            writeFileSync(
                join(root, "src", "lift-dates-check.ts"),
                'import { liftDates } from "@regira/modules/vue/entities"\n' +
                    'export const row = liftDates({ dueOn: undefined as Date | undefined, day: "2026-10-21" }, "dueOn")\n' +
                    '// @ts-expect-error "day" is a string field\n' +
                    'liftDates(row, "day")\n'
            )
            // InputSelector's two shapes: a handler typed for one row, and an array with `multiple`
            writeFileSync(
                join(root, "src", "input-selector-check.vue"),
                "<template>\n" +
                    '    <NoteSelector :model-value="one" @update:model-value="onOne" @select="onOne" />\n' +
                    '    <NoteSelector multiple v-model="several" v-model:idsValue="ids" @select="onOne" />\n' +
                    "</template>\n" +
                    '<script setup lang="ts">\n' +
                    'import { ref } from "vue"\n' +
                    'import type Note from "./entities/notes/data/Entity"\n' +
                    'import NoteSelector from "./entities/notes/selecting/InputSelector.vue"\n' +
                    "const one = ref<Note>()\n" +
                    "const several = ref<Array<Note>>([])\n" +
                    "const ids = ref<Array<number | string>>([])\n" +
                    "const onOne = (e?: Note) => (one.value = e)\n" +
                    "</script>\n"
            )

            // the repository's packages, and @regira/modules itself, linked in as an install would place them
            const modules = join(root, "node_modules")
            mkdirSync(modules)
            for (const entry of readdirSync(join(repoRoot, "node_modules"))) {
                if (!entry.startsWith(".")) symlinkSync(join(repoRoot, "node_modules", entry), join(modules, entry), "junction")
            }
            mkdirSync(join(modules, "@regira"))
            symlinkSync(repoRoot, join(modules, "@regira", "modules"), "junction")

            let errors = ""
            try {
                execFileSync(process.execPath, [join(repoRoot, "node_modules", "vue-tsc", "bin", "vue-tsc.js"), "-p", "tsconfig.app.json"], {
                    cwd: root,
                    encoding: "utf8",
                    stdio: ["ignore", "pipe", "pipe"],
                })
            } catch (ex) {
                errors = `${ex.stdout || ""}${ex.stderr || ""}` || String(ex)
            }
            expect(errors).toBe("")
        },
        120_000
    )
})
