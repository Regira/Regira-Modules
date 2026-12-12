import { useEffect, useMemo, useRef, useState } from "react"
import { matchPath, useMatches } from "react-router"
import type { FeedbackSink, FeedbackState } from "../core/feedback/feedback"
import type { IEntity } from "../core/entities/abstractions/IEntity"
import type { IEntityService } from "../core/entities/abstractions/IEntityService"
import { createDetails, isOtherItem, type Details, type DetailsRoute } from "../core/entities/details/details"
import { useActive, useController, useLatest } from "./box"
import { feedbackView, type FeedbackView } from "./feedback"
import { ficheNameOf, isFicheName, isFormName, isOverviewPath, overviewNameOf } from "../core/entities/details/route-names"
import { pageOf, pathByName, routeNames } from "./route"
import { useRegira } from "./provider"
import { backOf } from "./regira"

export type DetailsOut<T extends IEntity, F extends FeedbackSink = FeedbackView> = {
    item: T | undefined
    setItem(value: T | undefined): void
    /** edits the item in place — `update((item) => (item.title = value))` — and re-renders what shows it */
    update(change: (item: T) => void): void
    /** the route's `:id`; `"new"` for an entity yet to be created */
    routeId: string
    isNew: boolean
    /** the page's route name: `${key}Form`, `${key}Fiche` */
    page: string | undefined
    isForm: boolean
    isFiche: boolean

    /** a request is in flight */
    isLoading: boolean
    /** the latest load has finished, succeeded or failed. Not fetched yet = !isLoaded; not found = isLoaded && !item */
    isLoaded: boolean
    feedback: F
    load(): Promise<void>
    controller: Details<T, FeedbackSink>
}

/**
 * The item of the route's `:id`, or a new one on `…/new`: loaded on mount, and again when the route moves to another
 * id on the same page — not from `new`, whose form became the saved item. It loads archived rows too, so an archived
 * item opens and can be restored. Needs React Router's data router.
 */
export function useDetails<T extends IEntity, F extends FeedbackSink = FeedbackView>(service: IEntityService<T>, feedback?: F): DetailsOut<T, F> {
    const matches = useMatches()
    const page = pageOf(matches)
    const routeId = String(matches[matches.length - 1]?.params.id ?? "")
    const route = useLatest({ routeId, feedback })
    const active = useActive()
    const [details, version] = useController((box) =>
        createDetails<T, FeedbackSink>({ box, service, routeId: () => route.current.routeId, feedback: feedback as FeedbackSink | undefined, active })
    )

    // the route this effect saw last: a ref survives StrictMode's second run of the effect, so a mount loads once
    const previous = useRef<DetailsRoute>(undefined)
    useEffect(() => {
        const current = { name: page, id: routeId }
        const last = previous.current
        previous.current = current
        if (last == null || isOtherItem(current, last)) void details.load()
    }, [details, page, routeId])

    return useMemo(
        () => ({
            item: details.item.value,
            setItem: (value: T | undefined) => void (details.item.value = value),
            update(change: (item: T) => void) {
                const item = details.item.value
                if (item == null) return
                change(item)
                details.item.value = item
            },
            routeId,
            // what `isNew()` reads, as this render has it
            isNew: routeId === "new",
            page,
            isForm: isFormName(page),
            isFiche: isFicheName(page),
            isLoading: details.isLoading.value,
            isLoaded: details.isLoaded.value,
            feedback: (feedback ?? feedbackView(details.feedback as FeedbackState)) as F,
            load: details.load,
            controller: details,
        }),
        [details, version, routeId, page, feedback]
    )
}

export type DetailsRouteOut = {
    /** the page's route name: `${key}Form`, `${key}Fiche` */
    page: string | undefined
    /** the page is a form: its route name contains "Form" */
    isForm: boolean
    /** the page is a fiche: its route name contains "Fiche" */
    isFiche: boolean
    /** the router has a fiche for this entity: a route named like the page with "Form" made "Fiche" */
    hasFiche: boolean
    /**
     * Where a "back to the list" link goes: the entry the app came from when that is an overview page — its query
     * string kept, so the list shows as it was left — and else the overview route named like the page with
     * "Form" / "Fiche" made "Overview", its params filled from the page's. `undefined` when the router has no such route,
     * and on a page that is neither a form nor a fiche.
     */
    overviewPath: string | undefined
}

/**
 * What a details page reads of its route: whether it is the form or the fiche, whether a fiche exists, and the way
 * back to the overview. The names are the routes' `handle.name`s, as `entityRoutes` gives them; needs a
 * `RegiraProvider` whose regira has the router. The entry the app came from is the one before the current entry when
 * the page mounted, as far as the regira's router has seen; after a reload it does not know it, and the overview
 * route is the way back.
 */
export function useDetailsRoute(): DetailsRouteOut {
    const regira = useRegira()
    const { router } = regira
    if (!router) throw new Error("useDetailsRoute reads the routes of the regira's router: createRegira({ router }) was given none")
    const matches = useMatches()
    const page = pageOf(matches)
    const params = matches[matches.length - 1]?.params ?? {}
    // read once, on mount, as Vue's useDetails reads the back entry in setup: moving to another item keeps the way back
    const [back] = useState(() => backOf(regira)?.back())
    const paramsKey = JSON.stringify(params)

    return useMemo(() => {
        const names = routeNames(router.routes)
        const ficheName = ficheNameOf(page)
        const routes = [...names].map(([name, path]) => ({ name, path }))
        const isOverview = isOverviewPath(back, routes, (pattern, path) => matchPath(pattern, path) != null)
        return {
            page,
            isForm: isFormName(page),
            isFiche: isFicheName(page),
            hasFiche: ficheName != null && names.has(ficheName),
            overviewPath: isOverview ? back : defaultOverview(),
        }
        function defaultOverview() {
            // only a form or a fiche has an overview named like it: the page around them (`${key}Details`, which
            // `/:id` shows for one render before it goes on to the form) would name itself
            if (!isFormName(page) && !isFicheName(page)) return undefined
            const name = overviewNameOf(page)
            if (name == null || !names.has(name)) return undefined
            try {
                return pathByName(router!.routes, { name, params })
            } catch {
                // a param the overview needs that the page lacks
                return undefined
            }
        }
        // the params by value: the matches are new objects on every navigation
    }, [router, page, back, paramsKey])
}
