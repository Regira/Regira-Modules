// Compiled, not run, by route-handle.test.js: what a route handle accepts as a policy, and what entityRoutes takes.
import type { ComponentType } from "react"
import type { RouteObject } from "react-router"
import { entityRoutes, routeAllows, type AuthCheck, type AuthView, type RouteHandle } from "../../src/react"

// a handle typed with no argument takes a policy over the whole AuthView, readiness included
export const admin: RouteHandle = { name: "Admin", policy: (auth: AuthView) => auth.ready && auth.hasRole("Administrator") }
export const routes: Array<RouteObject> = [{ path: "/admin", handle: admin }]

// a policy over the narrow check still fits: it asks for less than the guard passes
export const approver: RouteHandle = { policy: (auth: AuthCheck) => auth.hasPermission("approve") }

// a handle narrowed to AuthCheck cannot take a policy that reads more than it
// @ts-expect-error hasRole is not part of AuthCheck
export const narrow: RouteHandle<AuthCheck> = { policy: (auth: AuthView) => auth.hasRole("Administrator") }

export const allowed = (auth: AuthView) => routeAllows([{ id: "admin", handle: admin }], auth)

declare const Page: ComponentType
const config = { key: "Product", routePrefix: "products" }
export const editedInPages = entityRoutes(config, { Overview: Page, Details: Page, Fiche: Page, Form: Page })
export const editedInAModal = entityRoutes(config, { Overview: Page })
// a fiche or a details page needs the details routes, which only a Form brings
// @ts-expect-error Fiche without a Form
export const ficheWithoutForm = entityRoutes(config, { Overview: Page, Fiche: Page })
