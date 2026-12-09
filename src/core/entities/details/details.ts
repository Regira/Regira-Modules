import type { Box, BoxFactory } from "../../box"
import { createFeedback, type FeedbackSink, type FeedbackState } from "../../feedback/feedback"
import { feedbackText } from "../../feedback/errors"
import { feedbackTexts } from "../feedback-texts"
import type { IEntity } from "../abstractions/IEntity"
import type { IEntityService } from "../abstractions/IEntityService"
import { ArchivedFilter } from "../abstractions/ISearchObject"

export type DetailsInput<T extends IEntity, F extends FeedbackSink = FeedbackState> = {
    box: BoxFactory
    service: IEntityService<T>
    /** the route's id; `"new"` for an entity yet to be created */
    routeId(): string
    /** where the controller reports; a feedback of its own when left out */
    feedback?: F
    /** whether the view is still there; once it is not, an answer that arrives is dropped. Always, when left out */
    active?(): boolean
}
export type Details<T extends IEntity, F extends FeedbackSink = FeedbackState> = {
    item: Box<T | undefined>
    /** a request is in flight */
    isLoading: Box<boolean>
    /**
     * the latest load has finished, succeeded or failed; false again while the next one runs. Not fetched yet =
     * !isLoaded; not found = isLoaded && !item
     */
    isLoaded: Box<boolean>
    feedback: F
    /** the route's id is `"new"` */
    isNew(): boolean
    /** loads the route's item, or a new one; the view calls it on mount and when the route moves to another id */
    load(): Promise<void>
}

/** what the details view needs of a route to know it moved: which page it is, and the id on it */
export type DetailsRoute = { name?: unknown; id?: unknown }

/** a navigation that loads again: the same page with another id — not from `new`, whose form became the saved item */
export function isOtherItem(next: DetailsRoute, previous: DetailsRoute): boolean {
    return next.name === previous.name && previous.id != "new" && next.id !== previous.id
}

export function createDetails<T extends IEntity, F extends FeedbackSink = FeedbackState>({
    box,
    service,
    routeId,
    feedback: sink,
    active = () => true,
}: DetailsInput<T, F>): Details<T, F> {
    const item = box<T | undefined>(undefined)
    const isLoading = box(false)
    const isLoaded = box(false)
    const feedback = sink ?? (createFeedback({ box }) as FeedbackSink as F)
    const isNew = () => routeId() === "new"

    // Only the newest load may write — the same rule the search and list views follow. The retry described
    // below overlaps the load it retries whenever the first one has not settled yet, and the one that settles
    // LAST would otherwise win: the anonymous attempt's 401 lands after the retry succeeded and paints its
    // banner (`fail()` does not auto-hide) over an item that is already on screen.
    let latestLoadId = 0
    // the id whose item `item` holds: a load of another id starts without the previous item, so a missing item 6 never
    // shows item 5; a reload of the same id keeps it on screen while it runs. A new item saved in place moves the route
    // to its id without a load, so the held item's own `$id` counts as that id too
    let loadedId: string | undefined
    async function load() {
        const loadId = ++latestLoadId
        // a load the view is gone for, like one a newer load replaced, writes nothing and reports nothing
        const current = () => loadId === latestLoadId && active()
        // read before the fetch: by the time it fails the route may be another page's, and the failure names this id
        const id = routeId()
        isLoaded.value = false
        if (id !== loadedId && String(item.value?.$id) !== id) item.value = undefined
        // A load starts from a clean slate: a details page typically fails once while anonymous (deep link,
        // token still being restored) and is retried after login, and without this the retry succeeds behind
        // the previous failure's banner — a correctly loaded page showing an error.
        feedback.reset()
        if (isNew()) {
            try {
                const created = await service.newEntity({})
                if (!current()) return
                item.value = created
                loadedId = id
            } finally {
                // Switching to `new` supersedes an in-flight detail fetch, whose guarded `finally` then
                // leaves the spinner to the load that replaced it — this one. Without clearing it here the
                // flag that fetch raised would never come down, and the spinner would sit on a loaded form.
                if (current()) {
                    isLoading.value = false
                    isLoaded.value = true
                }
            }
            return
        }
        isLoading.value = true
        try {
            // archived-inclusive: the server 404s an archived row, and the form is the only surface that can
            // restore one. Row security (tenant/owner filters) is unaffected — this widens by the archived flag alone.
            const data = await service.details(id, { archived: ArchivedFilter.included })
            if (!current()) return
            item.value = data
            loadedId = id
        } catch (ex: any) {
            // Optional chaining: a network/CORS failure carries no response, and reading through it here
            // throws out of the catch block — replacing the message with an unhandled rejection.
            const status = ex?.response?.status
            // a row that is gone or not this user's is an answer the app expects (a stale link, a deleted row), not a
            // fault: it logs as a warning, and every other failure as an error
            const log = status == 403 || status == 404 ? console.warn : console.error
            log(`Fetching details failed for #${id}`, { id, ex })
            // a superseded load still reports to the console, but its banner would sit over a newer result
            if (current()) {
                // the item is not there, or not this user's: nothing of a previous load stays on screen. A network
                // error or a 500 on a reload keeps the item it holds
                if (status == 403 || status == 404) {
                    item.value = undefined
                    loadedId = undefined
                }
                feedback.fail(
                    feedbackText(feedbackTexts.fetchingItemFailed, { id }),
                    status == 403
                        ? feedbackText(feedbackTexts.notAllowed)
                        : status == 404
                          ? feedbackText(feedbackTexts.notFound)
                          : ex.response?.data || ex.message
                )
            }
        } finally {
            // a superseded load leaves the spinner to the one that replaced it
            if (current()) {
                isLoading.value = false
                isLoaded.value = true
            }
        }
    }

    return { item, isLoading, isLoaded, feedback, isNew, load }
}
