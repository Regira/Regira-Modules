import { createElement, type ComponentType } from "react"
import { generatePath, Navigate, Outlet, type RouteObject } from "react-router"
import type { IConfig } from "../core/entities/abstractions/IConfig"
import { routeAllows as recordsAllow, type RouteAccess } from "../core/auth/route-allows"

/**
 * What a route's `handle` carries: the name the Vue `createRoutes()` gives the same page (`${key}Overview`, …), and
 * who may see it. A mark of a route stands for its children until one of them says otherwise, as Vue's route meta does.
 */
export type RouteHandle<S = AuthCheck> = RouteAccess<S> & {
    name?: string
}
/** what a route's `policy` and `permissions` are checked against: the auth state */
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

/** every named route in `routes` with its full path pattern, `/things/:id/edit` */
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

/** whether a route in `routes` loads part of itself with `lazy`, which may bring its `handle`, and so its name */
export function hasLazyRoutes(routes: Array<RouteObject>): boolean {
    return routes.some((route) => route.lazy != null || (route.children != null && hasLazyRoutes(route.children)))
}

export type NamedRoute = {
    name: string
    params?: Record<string, string | number | undefined>
    /** the query string: an object, or text with or without its `?` */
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
                    Object.entries(search)
                        .filter(([, v]) => v != null)
                        .map(([k, v]) => [k, String(v)])
                ).toString()
    return `${path}${query ? `?${query}` : ""}${hash ? `#${hash.replace(/^#/, "")}` : ""}`
}

export type EntityRouteComponents = {
    Overview: ComponentType
    /** the page around the fiche and the form, rendering an `<Outlet />`; an `<Outlet />` alone when left out */
    Details?: ComponentType
    /** the read-only summary on `…/:id/details`; no such route when left out */
    Fiche?: ComponentType
    Form: ComponentType
}

/**
 * An entity slice's routes, named as the Vue `createRoutes()` names them: `${key}Overview` on `/${routePrefix}`, and
 * `${key}Details` on `/${routePrefix}/:id` with `${key}Fiche` (`details`) and `${key}Form` (`edit`) below it; `:id`
 * alone goes to the form. `access` marks both routes, for the route guard.
 */
export function entityRoutes(
    config: Pick<IConfig, "key" | "routePrefix">,
    components: EntityRouteComponents,
    access: RouteAccess<any> = {}
): Array<RouteObject> {
    const { key, routePrefix } = config
    const { Overview, Details, Fiche, Form } = components
    const children: Array<RouteObject> = [{ index: true, element: createElement(Navigate, { to: "edit", replace: true }) }]
    if (Fiche) children.push({ path: "details", element: createElement(Fiche), handle: { name: `${key}Fiche` } })
    children.push({ path: "edit", element: createElement(Form), handle: { name: `${key}Form` } })
    return [
        { path: `/${routePrefix}`, element: createElement(Overview), handle: { ...access, name: `${key}Overview` } },
        { path: `/${routePrefix}/:id`, element: createElement(Details ?? Outlet), handle: { ...access, name: `${key}Details` }, children },
    ]
}
