import type { Box, BoxFactory } from "../../box"
import type { FeedbackSink, FeedbackState } from "../../feedback/feedback"
import type { IEntity, IEntityService, IPagingInfo, ISearchObject, SaveResult } from "../abstractions"

export const DEFAULT_DEBOUNCE = 250

export type OverviewCoreInput<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackState> = {
    box: BoxFactory
    service: IEntityService<T>
    /** the initial search object; the controller keeps it in the `searchObject` box, which the view writes */
    searchObject: SO
    defaultPageSize?: number
    /** where the controller reports; a feedback of its own when left out */
    feedback?: F
    /** whether the view is still there; once it is not, a late answer leaves the spinner and `feedback` alone. Always, when left out */
    active?(): boolean
}
export type OverviewCore<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackState> = {
    searchObject: Box<SO>
    pagingInfo: Box<IPagingInfo>
    items: Box<Array<T> | undefined>
    itemsCount: Box<number | undefined>

    isLoading: Box<boolean>
    feedback: F

    /** saves on the server only (`undefined` when it failed): pass the result to `handleSave` to show it */
    applySave(item: T): Promise<SaveResult<T> | undefined>
    /** deletes on the server only, `false` when refused: `if (await applyRemove(item)) handleRemove(item)` */
    applyRemove(item: T): Promise<boolean>
    /** puts a saved row in `items`: replaces it by `$id`, or appends a new one and raises `itemsCount` */
    handleSave({ saved, isNew }: SaveResult<T>): void
    handleRemove(item: T): void
    resetPage(): void
}
/** the "newest wins" gate the views built on the core share with it; not part of a view's output */
export type OverviewCoreInternals = {
    claimWrite(): () => boolean
}

export type ListViewInput<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackState> = OverviewCoreInput<
    T,
    SO,
    F
> & {
    debounceDelay?: number
}
export type ListView<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackState> = OverviewCore<T, SO, F> & {
    listHandler(): Promise<void>
    debouncedListHandler(): Promise<void>
}

export type SearchViewInput<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackState> = ListViewInput<
    T,
    SO,
    F
> & {
    append?: boolean
}
export type SearchView<T extends IEntity, SO extends ISearchObject = ISearchObject, F extends FeedbackSink = FeedbackState> = OverviewCore<
    T,
    SO,
    F
> & {
    /**
     * with `append`: without `resetPaging` it fetches every page on screen again, one request per page, so a refresh
     * keeps the list's length and place; `searchHandler(true)` starts the list over at one page, as a changed filter needs
     */
    searchHandler(resetPaging?: boolean): Promise<void>
    debouncedSearchHandler(resetPaging?: boolean): Promise<void>
    /** `append` only: adds the server's next page below the rows on screen */
    loadMore(): Promise<void>
    /** `append` only: the server has rows past the pages fetched so far */
    hasMore(): boolean
}
