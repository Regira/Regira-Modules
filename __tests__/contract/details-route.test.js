import { describe, test, expect, afterEach } from "vitest"
import { createApp, h as vh, nextTick } from "vue"
import { createRouter, createMemoryHistory } from "vue-router"
import { createElement as h } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { createMemoryRouter, matchPath } from "react-router"
import { RouterProvider } from "react-router/dom"
import { ficheNameOf, isFicheName, isFormName, isOverviewPath, overviewNameOf } from "../../src/core/entities/details/route-names"
import { useDetails } from "../../src/vue/entities/details"
import { createRegira } from "../../src/react/regira"
import { RegiraProvider } from "../../src/react/provider"
import { useDetailsRoute } from "../../src/react/details"
import { runOn } from "./drivers"
import { flush } from "./react-driver"

// A details page reads its routes by their names — `${key}Overview`, `${key}Form`, `${key}Fiche` — to tell the form
// from the fiche, whether the entity has a fiche, and where the overview is. The rules are the core's; each layer
// applies them to its own router. The way back through the entry the app came from is each router's own: Vue's
// `history.state.back` (`__tests__/vue`), the regira's trail on React (`__tests__/react`).

describe("the naming rules", () => {
    test("a form's and a fiche's name", () => {
        expect([isFormName("ThingForm"), isFicheName("ThingForm")]).toEqual([true, false])
        expect([isFormName("ThingFiche"), isFicheName("ThingFiche")]).toEqual([false, true])
        expect([isFormName(undefined), isFicheName(undefined)]).toEqual([false, false])
    })

    test("the overview and the fiche named like a page", () => {
        expect(overviewNameOf("ThingForm")).toBe("ThingOverview")
        expect(overviewNameOf("ThingFiche")).toBe("ThingOverview")
        expect(ficheNameOf("ThingForm")).toBe("ThingFiche")
        expect(ficheNameOf("ThingFiche")).toBe("ThingFiche")
        expect([overviewNameOf(undefined), ficheNameOf(undefined)]).toEqual([undefined, undefined])
    })

    test("only the first Form or Fiche is replaced", () => {
        expect(overviewNameOf("FormFieldForm")).toBe("OverviewFieldForm")
        expect(ficheNameOf("FormFieldForm")).toBe("FicheFieldForm")
    })

    describe("isOverviewPath", () => {
        const routes = [
            { path: "/things", name: "ThingOverview" },
            { path: "/things/:id/edit", name: "ThingForm" },
            { path: "/brands/:brandId/models", name: "ModelOverview" },
        ]

        test("a path an overview route has, its query string aside", () => {
            expect(isOverviewPath("/things", routes)).toBe(true)
            expect(isOverviewPath("/things?q=x&page=2", routes)).toBe(true)
        })

        test("a path another route has, no path, or a path no route has, is not", () => {
            expect(isOverviewPath("/things/:id/edit", routes)).toBe(false)
            expect(isOverviewPath(undefined, routes)).toBe(false)
            expect(isOverviewPath("", routes)).toBe(false)
            expect(isOverviewPath("/other", routes)).toBe(false)
        })

        test("compares paths as text by default, and as a matcher says when given one", () => {
            expect(isOverviewPath("/brands/3/models", routes)).toBe(false)
            expect(isOverviewPath("/brands/3/models?q=x", routes, (pattern, path) => matchPath(pattern, path) != null)).toBe(true)
        })
    })
})

const Blank = () => null
const blank = { render: () => null }
const withFiche = [
    { path: "/things", name: "ThingOverview" },
    { path: "/things/:id/details", name: "ThingFiche" },
    { path: "/things/:id/edit", name: "ThingForm" },
]
const withoutFiche = withFiche.filter((route) => route.name !== "ThingFiche")
const noOverview = withFiche.filter((route) => route.name !== "ThingOverview")

let mounted
afterEach(() => {
    mounted?.()
    mounted = undefined
})

/** the page on `path` among `routes`, as each layer reads it: `{ isForm, isFiche, hasFiche, overview }` */
const pages = {
    core({ routes, path }) {
        const { name } = routes.find((route) => matchPath(route.path, path))
        const overview = routes.find((route) => route.name == overviewNameOf(name))
        return {
            isForm: isFormName(name),
            isFiche: isFicheName(name),
            hasFiche: routes.some((route) => route.name == ficheNameOf(name)),
            overview: overview?.path,
        }
    },
    async vue({ routes, path }) {
        const router = createRouter({ history: createMemoryHistory(), routes: routes.map((route) => ({ ...route, component: blank })) })
        await router.push(path)
        let details
        const service = { details: async () => ({ id: 7 }), newEntity: async () => ({ id: 0 }) }
        const app = createApp({ setup: () => ((details = useDetails(service)), () => vh("div")) })
        app.use(router)
        app.mount(document.createElement("div"))
        await router.isReady()
        await nextTick()
        mounted = () => app.unmount()
        const { overviewUrl } = details
        return {
            isForm: details.isForm.value,
            isFiche: details.isFiche.value,
            hasFiche: details.hasFiche.value,
            overview: typeof overviewUrl === "string" ? overviewUrl : overviewUrl?.path,
        }
    },
    async react({ routes, path }) {
        let state
        const Probe = () => ((state = useDetailsRoute()), null)
        const router = createMemoryRouter(
            routes.map(({ path, name }) => ({ path, Component: Probe, handle: { name } })),
            { initialEntries: [path] }
        )
        const regira = createRegira({ router })
        const root = createRoot(document.createElement("div"))
        flushSync(() => root.render(h(RegiraProvider, { regira }, h(RouterProvider, { router }))))
        await flush()
        mounted = () => (root.unmount(), regira.dispose())
        const { isForm, isFiche, hasFiche, overviewPath } = state
        return { isForm, isFiche, hasFiche, overview: overviewPath }
    },
}

runOn(["core", "vue", "react"], "details route", (driver) => {
    const page = (input) => pages[driver.name](input)

    test("on the form, with a fiche", async () => {
        expect(await page({ routes: withFiche, path: "/things/7/edit" })).toEqual({
            isForm: true,
            isFiche: false,
            hasFiche: true,
            overview: "/things",
        })
    })

    test("on the fiche", async () => {
        expect(await page({ routes: withFiche, path: "/things/7/details" })).toEqual({
            isForm: false,
            isFiche: true,
            hasFiche: true,
            overview: "/things",
        })
    })

    test("on the form, without a fiche", async () => {
        expect(await page({ routes: withoutFiche, path: "/things/7/edit" })).toMatchObject({ isForm: true, hasFiche: false })
    })

    test("no overview route named like the page: no overview", async () => {
        expect((await page({ routes: noOverview, path: "/things/7/edit" })).overview).toBeUndefined()
    })
})
