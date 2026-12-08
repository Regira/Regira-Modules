// The naming rules an entity's details page reads its routes by: `${key}Overview`, `${key}Form` and `${key}Fiche`, as
// the Vue `createRoutes()` and the React `entityRoutes()` name them. Pure functions over names and paths, so each
// framework layer applies them to its own router.

/** the page is a form: its route name contains "Form" */
export const isFormName = (name?: string): boolean => !!name?.includes("Form")

/** the page is a fiche, the read-only summary: its route name contains "Fiche" */
export const isFicheName = (name?: string): boolean => !!name?.includes("Fiche")

/** the overview route of the page named `name`: its first "Form" or "Fiche" made "Overview" */
export const overviewNameOf = (name?: string): string | undefined => name?.replace(/Form|Fiche/, "Overview")

/** the fiche route of the page named `name`: its first "Form" made "Fiche" (a fiche's own name stays) */
export const ficheNameOf = (name?: string): string | undefined => name?.replace("Form", "Fiche")

/** a route as the rules see it: its path (pattern) and its name */
export type NamedPath = { path: string; name?: string | symbol | null }

/**
 * Whether `url` is an overview page: a route whose name contains "Overview" has its path, the query string aside.
 * `matches(pattern, path)` compares a route's path with the URL's; the default compares them as text.
 */
export function isOverviewPath(
    url: string | undefined,
    routes: Iterable<NamedPath>,
    matches: (pattern: string, path: string) => boolean = (pattern, path) => pattern == path
): boolean {
    if (!url) return false
    const queryStart = url.indexOf("?")
    const path = queryStart > -1 ? url.substring(0, queryStart) : url
    for (const route of routes) {
        if (route.name?.toString().includes("Overview") && matches(route.path, path)) return true
    }
    return false
}
