import { useEffect, useMemo, useRef } from "react"
import { useMatches } from "react-router"
import type { FeedbackSink, FeedbackState } from "../core/feedback/feedback"
import type { IEntity } from "../core/entities/abstractions/IEntity"
import type { IEntityService } from "../core/entities/abstractions/IEntityService"
import { createDetails, isOtherItem, type Details, type DetailsRoute } from "../core/entities/details/details"
import { useController, useLatest } from "./box"
import { feedbackView, type FeedbackView } from "./feedback"
import { pageOf } from "./route"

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

    isLoading: boolean
    feedback: F
    load(): Promise<void>
    controller: Details<T, FeedbackSink>
}

/**
 * The item of the route's `:id`, or a new one on `…/new`: loaded on mount, and again when the route moves to another
 * id on the same page — not from `new`, whose form became the saved item. Needs React Router's data router.
 */
export function useDetails<T extends IEntity, F extends FeedbackSink = FeedbackView>(service: IEntityService<T>, feedback?: F): DetailsOut<T, F> {
    const matches = useMatches()
    const page = pageOf(matches)
    const routeId = String(matches[matches.length - 1]?.params.id ?? "")
    const route = useLatest({ routeId, feedback })
    const [details, version] = useController((box) =>
        createDetails<T, FeedbackSink>({ box, service, routeId: () => route.current.routeId, feedback: feedback as FeedbackSink | undefined })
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
            isForm: !!page?.includes("Form"),
            isFiche: !!page?.includes("Fiche"),
            isLoading: details.isLoading.value,
            feedback: (feedback ?? feedbackView(details.feedback as FeedbackState)) as F,
            load: details.load,
            controller: details,
        }),
        [details, version, routeId, page, feedback]
    )
}
