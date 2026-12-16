import { describe, test, expect } from "vitest"
import { readFileSync } from "fs"
import { resolve } from "path"

// @regira/modules/theme.css: compiled from src/core/ui/theme by the build. It must stay overridable from an app's
// theme.scss, which loads after it — so no `!important` beyond the one that beats Bootstrap's own on a phone modal —
// and every token it reads must be one it defines, or the rule silently falls back to nothing.

const root = resolve(import.meta.dirname, "../..")
const { compile } = await import("sass-embedded")
const css = compile(resolve(root, "src/core/ui/theme/theme.scss"), { style: "expanded" }).css

describe("theme.css", () => {
    test("is exported as @regira/modules/theme.css, from the build's output", () => {
        const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"))
        expect(pkg.exports["./theme.css"]).toBe("./dist/theme.css")
    })

    test("restyles without !important, except a phone modal's full height", () => {
        const important = css.split("\n").filter((line) => line.includes("!important"))
        expect(important).toEqual([expect.stringContaining("min-height: 100% !important")])
    })

    test("reads only the --rg-* tokens it defines", () => {
        const defined = new Set([...css.matchAll(/(--rg-[\w-]+)\s*:/g)].map((m) => m[1]))
        const read = new Set([...css.matchAll(/var\((--rg-[\w-]+)\)/g)].map((m) => m[1]))
        expect([...read].filter((token) => !defined.has(token))).toEqual([])
    })

    test("stands alone: carries the structure style.css gives the same classes", () => {
        // a React app may load theme.css without style.css
        const rule = (selector) => css.match(new RegExp(`(^|\\n)${selector.replace(/[.*]/g, "\\$&")} \\{([^}]*)\\}`))?.[2] ?? ""
        expect(rule(".rg-chip")).toMatch(/display: inline-flex/)
        expect(rule(".rg-chip")).toMatch(/border: /)
        expect(rule(".rg-chip__title")).toMatch(/text-overflow: ellipsis/)
        expect(css).toMatch(/\.entity-list__header,\n\.entity-list__row \{\n\s*border-bottom/)
        expect(rule(".rg-autocomplete__footer")).toMatch(/position: sticky/)
    })

    test("keeps a multi-value field's lead button: the keyboard's way to create a row", () => {
        // the suggestion footer's Create is out of Tab's reach, so the field's own new-row button must stay visible
        expect(css).not.toMatch(/\.rg-field__lead \{\s*display: none/)
    })

    test("outranks Bootstrap's input-group corner and margin rules instead of losing to them", () => {
        // Bootstrap squares an input-group child's inner corners at (0,6,0) and pulls it left at (0,7,0)
        expect(css).toContain(".rg-field.input-group:not(.has-validation) > .btn.rg-field__lead:not(:last-child)")
        expect(css).toContain(".rg-field.input-group > .rg-field__actions:not(:first-child)")
    })

    test("is plain CSS: no framework-scoped selectors", () => {
        expect(css).not.toMatch(/\[data-v-|:deep\(|::v-deep/)
    })
})
