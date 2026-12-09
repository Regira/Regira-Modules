import { resolve } from "path"
import ts from "typescript"

// RouteHandle's policy type is a compile-time matter: the fixture is type-checked here, and a line it marks
// @ts-expect-error fails the check when it compiles after all.
describe("route types", () => {
    it("RouteHandle takes a policy over the whole AuthView; entityRoutes takes a Fiche only with a Form", () => {
        const file = resolve(import.meta.dirname, "route-handle.types.ts")
        const program = ts.createProgram([file], {
            strict: true,
            noEmit: true,
            skipLibCheck: true,
            target: ts.ScriptTarget.ES2020,
            module: ts.ModuleKind.ESNext,
            moduleResolution: ts.ModuleResolutionKind.Bundler,
            lib: ["lib.es2020.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
            resolveJsonModule: true,
            isolatedModules: true,
        })
        const errors = ts
            .getPreEmitDiagnostics(program)
            .map((d) => `${d.file?.fileName ?? ""}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`)
        expect(errors).toEqual([])
    }, 60_000)
})
