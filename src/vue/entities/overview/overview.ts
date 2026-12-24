import type { IPagingInfo, IEntity, IConfig, ISearchObject, IEntityService, SaveResult } from "../../../core/entities/abstractions"
import type { FeedbackOut } from "../../ui/feedback"
import type { ComputedRef, Ref } from "vue"

export { DEFAULT_DEBOUNCE } from "../../../core/entities/overview/types"

export interface OverviewEmits<T extends IEntity, SO extends ISearchObject = ISearchObject> {
    "update:modelValue": [Array<T>]
    "update:searchObject": [SO]
    "update:pagingInfo": [IPagingInfo]
    save: [SaveResult<T>]
    remove: [T]
    "request-save": [T]
    "request-remove": [T]
}

export interface OverviewProps<T extends IEntity> {
    modelValue: Array<T>
    config: IConfig
    title: string
    service: IEntityService<T>
}

export type OverviewCoreIn<T extends IEntity, SO extends ISearchObject = ISearchObject> = {
    service: IEntityService<T>
    /**
     * A plain INSTANCE (`new SearchObject()`), not a ref — the composable wraps it and hands back `Ref<SO>`.
     * A ref is rejected (TS2559) only when the type arguments are written out; left to inference, `SO` binds
     * to the ref itself and the mistake type-checks.
     */
    searchObject: SO
    defaultPageSize?: number
}
export type OverviewCoreOut<T extends IEntity, SO extends ISearchObject = ISearchObject> = {
    /** The ref the view mutates — filters bind to this, not to the instance passed in. */
    searchObject: Ref<SO>
    pagingInfo: Ref<IPagingInfo>
    items: Ref<Array<T> | undefined>
    itemsCount: Ref<number | undefined>

    isLoading: Ref<boolean>
    feedback: FeedbackOut

    applySave(item: T): Promise<SaveResult<T> | undefined>
    /** `false` when the server refused the delete (a validator's 400 with its error map, 409, 403, …) — guard `handleRemove` on it, or a failed delete still drops the row from the list. */
    applyRemove(item: T): Promise<boolean>
    handleSave({ saved, isNew }: SaveResult<T>): void
    handleRemove(item: T): void
    resetPage(): void
}

/**
 * The "newest wins" gate the core shares with the composables built on it — internal, not part of a
 * composable's output. `claimWrite()` takes the turn and returns the predicate that says whether it is
 * still the newest; everything that writes the SHARED state (`isLoading`, `feedback`, `items`) checks it
 * before writing, so a slower earlier call cannot clear a spinner or paint a banner a newer one owns.
 * A caller's own result is never gated: `applySave`/`applyRemove` still return what the server said.
 */
export type OverviewCoreInternals = {
    claimWrite(): () => boolean
}

export interface IListViewIn<T extends IEntity, SO extends ISearchObject = ISearchObject> extends OverviewCoreIn<T, SO> {
    debounceDelay?: number
}
export interface IListViewOut<T extends IEntity, SO extends ISearchObject = ISearchObject> extends OverviewCoreOut<T, SO> {
    /** ⚠️ Nothing fetches on mount — see `ISearchViewOut.searchHandler`. */
    listHandler(): Promise<void>
    debouncedListHandler(): Promise<void>
}

export interface ISearchViewIn<T extends IEntity, SO extends ISearchObject = ISearchObject> extends IListViewIn<T, SO> {
    /**
     * A list that grows instead of turning pages: `loadMore()` adds the server's next page below the rows on
     * screen, and a search without `resetPaging` fetches every page on screen again, one request per page, so a
     * refresh keeps the list's length and the reader's place. `pagingInfo.page` is not used. Off by default.
     */
    append?: boolean
}

export interface ISearchViewOut<T extends IEntity, SO extends ISearchObject = ISearchObject> extends OverviewCoreOut<T, SO> {
    /**
     * ⚠️ **Nothing here fetches on mount.** `useRouteOverview`, a separate composable, runs the first search, in a
     * hand-written view too; a view without it runs its own, never both — `onAuthenticated(() => searchHandler(true))`,
     * which also handles views mounting before a stored token is validated. Without the auth plugin (a `--no-auth`
     * app) it is `onMounted(() => searchHandler(true))`.
     */
    searchHandler(resetPaging?: boolean): Promise<void>
    debouncedSearchHandler(resetPaging?: boolean): Promise<void>
    /**
     * `append` only: adds the server's next page below the rows on screen. It fetches the last page again first, so
     * rows that moved up because a row left the server's result (up to a page of them) are not skipped, and drops
     * the rows already on screen. Does nothing while a search runs; a call while one loads joins it.
     */
    loadMore(): Promise<void>
    /** `append` only: the server has rows past the pages fetched so far. Always `false` without `append`. */
    hasMore: ComputedRef<boolean>
}
