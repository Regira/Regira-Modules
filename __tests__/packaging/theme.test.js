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

    test("is plain CSS: no framework-scoped selectors", () => {
        expect(css).not.toMatch(/\[data-v-|:deep\(|::v-deep/)
    })
})
