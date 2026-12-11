import { createElement, type ComponentType } from "react"
import { generatePath, Navigate, Outlet, type RouteObject } from "react-router"
import type { IConfig } from "../core/entities/abstractions/IConfig"
import { routeAllows as recordsAllow, type RouteAccess } from "../core/auth/route-allows"
import type { AuthView } from "./regira"

/**
 * What a route's `handle` carries: the name the Vue `createRoutes()` gives the same page (`${key}Overview`, …), and
 * who may see it. A mark of a route stands for its children until one of them says otherwise, as Vue's route meta does.
 * The guard calls `policy` with the whole `AuthView`, so a role check is a policy too:
 * `handle: { policy: (auth: AuthView) => auth.hasRole("Administrator") }`.
 */
export type RouteHandle<S = AuthView> = RouteAccess<S> & {
    name?: string
}
/** what `routeAllows` needs of the auth it checks a route's `permissions` against; an `AuthView` has it */
export type AuthCheck = { hasPermission(permission: string): boolean }

/** a matched route, as `useMatches()` holds it (`id`, `handle`) or a data router's state (`route.id`, `route.handle`) */
export type Match = { id?: string; handle?: unknown; route?: { id?: string; handle?: unknown } }

const handleOf = (match: Match) => (match.handle ?? match.route?.handle) as RouteHandle<any> | undefined

/** the page a set of matches shows: the deepest one's name, else its route id */
export function pageOf(matches: Array<Match>): string | undefined {
    for (let index = matches.length - 1; index >= 0; index--) {
        const name = handleOf(matches[index]!)?.name
        if (name) return name
    }
    const deepest = matches[matches.length - 1]
    return deepest?.id ?? deepest?.route?.id
}

/** the matches' route marks merged, root first, so a child's mark wins: whether the page is open to anonymous visitors */
export const isAnonymous = (matches: Array<Match>) => !!Object.assign({}, ...matches.map(handleOf)).allowAnonymous

/**
 * Whether `auth` passes every `policy` and `permissions` on the matched routes, root first — the check the route guard
 * runs for a signed-in user. A page marked `allowAnonymous` always passes. Use it to hide what the guard would refuse,
 * such as a navigation entry: `routeAllows(matchRoutes(routes, "/approvals") ?? [], auth)`.
 */
export function routeAllows<S extends AuthCheck>(matches: Array<Match>, auth: S): boolean {
    return recordsAllow(matches.map(handleOf) as Array<RouteAccess<S> | undefined>, auth)
}

/** every named route in `routes` with its full path pattern, `/things/:id/edit`: the names in the routes' own `handle` */
export function routeNames(routes: Array<RouteObject>, parent = ""): Map<string, string> {
    const names = new Map<string, string>()
    for (const route of routes) {
        const path = route.path == null ? parent : route.path.startsWith("/") ? route.path : `${parent.replace(/\/$/, "")}/${route.path}`
        const name = (route.handle as RouteHandle | undefined)?.name
        if (name) names.set(name, path || "/")
        if (route.children) for (const [child, childPath] of routeNames(route.children, path)) names.set(child, childPath)
    }
    return names
}

export type NamedRoute = {
    name: string
    params?: Record<string, string | number | undefined>
    /** the query string: an object (an array value → a repeated key, as the overview reads it), or text with or without its `?` */
    search?: string | Record<string, unknown>
    hash?: string
}

/** the URL of a named route in `routes`; throws for a name no route has */
export function pathByName(routes: Array<RouteObject>, { name, params = {}, search, hash }: NamedRoute): string {
    const pattern = routeNames(routes).get(name)
    if (pattern == null) {
        throw new Error(`No route is named "${name}": give its route \`handle: { name: "${name}" }\``)
    }
    const values = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, value == null ? undefined : String(value)]))
    const path = generatePath(pattern, values as Record<string, string>)
    const query =
        search == null
            ? ""
            : typeof search === "string"
              ? search.replace(/^\?/, "")
              : new URLSearchParams(
                    Object.entries(search).flatMap(([k, v]) =>
                        [v]
                            .flat()
                            .filter((x) => x != null)
                            .map((x) => [k, String(x)])
                    )
                ).toString()
    return `${path}${query ? `?${query}` : ""}${hash ? `#${hash.replace(/^#/, "")}` : ""}`
}

/**
 * The pages of a slice: with a `Form`, the overview and the details routes; without one, the overview alone, for an
 * entity edited in a modal from its overview, which then takes no `Details` or `Fiche` either.
 */
export type EntityRouteComponents =
    | {
          Overview: ComponentType
          /** the page around the fiche and the form, rendering an `<Outlet />`; an `<Outlet />` alone when left out */
          Details?: ComponentType
          /** the read-only summary on `…/:id/details`; no such route when left out */
          Fiche?: ComponentType
          Form: ComponentType
      }
    | { Overview: ComponentType; Details?: never; Fiche?: never; Form?: never }

/**
 * An entity slice's routes, named as the Vue `createRoutes()` names them: `${key}Overview` on `/${routePrefix}`, and
 * `${key}Details` on `/${routePrefix}/:id` with `${key}Fiche` (`details`) and `${key}Form` (`edit`) below it; `:id`
 * alone goes to the form. Without a `Form`, the overview route alone: the slice is edited in a modal. `access` marks
 * the routes, for the route guard.
 */
export function entityRoutes(
    config: Pick<IConfig, "key" | "routePrefix">,
    components: EntityRouteComponents,
    access: RouteAccess<any> = {}
): Array<RouteObject> {
    const { key, routePrefix } = config
    const { Overview, Details, Fiche, Form } = components
    const overview: RouteObject = { path: `/${routePrefix}`, element: createElement(Overview), handle: { ...access, name: `${key}Overview` } }
    if (!Form) return [overview]
    const children: Array<RouteObject> = [{ index: true, element: createElement(Navigate, { to: "edit", replace: true }) }]
    if (Fiche) children.push({ path: "details", element: createElement(Fiche), handle: { name: `${key}Fiche` } })
    children.push({ path: "edit", element: createElement(Form), handle: { name: `${key}Form` } })
    return [
        overview,
        { path: `/${routePrefix}/:id`, element: createElement(Details ?? Outlet), handle: { ...access, name: `${key}Details` }, children },
    ]
}

/** the router's history as far as the app has seen it: the entry before the current one, which React Router keeps nowhere */
export type BackTrail = { back(): string | undefined; stop(): void }

type TrailRouter = {
    state: { location: { pathname: string; search: string; hash: string; key: string }; historyAction: string }
    subscribe(listener: (state: TrailRouter["state"]) => void): () => void
}

/**
 * Follows `router`'s navigations to know the entry before the current one, as Vue Router's `history.state.back`
 * holds it: a push adds an entry, a replace swaps the current one, and a pop (back, forward) moves to an entry
 * already seen. A pop to an entry it never saw — after a reload, say — starts the trail over, with no back entry: a
 * pop does not say how far it went, so where that entry sits among the known ones cannot be told.
 */
export function trackBack(router: TrailRouter): BackTrail {
    const entryOf = ({ pathname, search, hash, key }: TrailRouter["state"]["location"]) => ({ key, url: pathname + search + hash })
    let entries = [entryOf(router.state.location)]
    let index = 0
    const stop = router.subscribe(({ location, historyAction }) => {
        if (location.key === entries[index]!.key) return
        const entry = entryOf(location)
        if (historyAction === "PUSH") {
            entries = [...entries.slice(0, index + 1), entry]
            index = entries.length - 1
        } else if (historyAction === "REPLACE") {
            entries = entries.map((e, i) => (i === index ? entry : e))
        } else {
            index = entries.findIndex((e) => e.key === entry.key)
            if (index === -1) [entries, index] = [[entry], 0]
        }
    })
    return { back: () => entries[index - 1]?.url, stop }
}
