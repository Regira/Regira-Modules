import { useMemo, useState } from "react"
import type { ISearchObject } from "../core/entities/abstractions/ISearchObject"
import type { DefaultSearchObject } from "../core/entities/abstractions/SearchObjectBase"
import { createFilter, isFilterActive, type Filter, type FilterEvent } from "../core/entities/filter/filter"
import { useLatest } from "./box"

export type FilterIn<SO extends ISearchObject = ISearchObject> = {
    /** the search object the filter edits, as its owner holds it: a search view's `searchObject` */
    searchObject: SO
    /** the search object's class: its keys are the ones that make a filter active; `DefaultSearchObject` when left out */
    Constructor?: new () => SO
    /** a shallow copy of the search object (`handleUpdate`), or one with every key `undefined` (`handleReset`): the owner's new `searchObject` */
    onChange?(searchObject: SO): void
    /** after `onChange`, or on its own from `handleFilter`: run the search */
    onFilter?(searchObject: SO): void
    /** `handleToggle`: show or hide the advanced filter */
    onToggleAdv?(): void
}
export type FilterOut = {
    /** whether a key the search object's class declares holds a value, for this render's `searchObject` */
    filterIsActive: boolean
    handleToggle(): void
    handleFilter(): void
    handleUpdate(): void
    handleReset(): void
    controller: Filter
}

// the hook's callback for each event the controller sends
const callbacks = { "update:modelValue": "onChange", filter: "onFilter", "toggle-adv": "onToggleAdv" } as const

/**
 * A filter over its owner's search object: whether it filters, and the events that hand the owner a new search object
 * and run the search. Its events are the callback props; the handlers read the latest committed render's search object.
 */
export function useFilter<SO extends ISearchObject = DefaultSearchObject>(input: FilterIn<SO>): FilterOut {
    const latest = useLatest(input)
    const [filter] = useState(() =>
        createFilter<SO>({
            searchObject: () => latest.current.searchObject,
            emit(...[event, ...args]: FilterEvent<SO>) {
                const callback = latest.current[callbacks[event]] as ((...args: unknown[]) => void) | undefined
                callback?.(...args)
            },
            Constructor: input.Constructor,
        })
    )
    // what the first render was given is what the controller keeps, the class too
    const [Constructor] = useState(() => input.Constructor)

    const filterIsActive = isFilterActive(input.searchObject, Constructor)
    return useMemo(
        () => ({
            filterIsActive,
            handleToggle: filter.handleToggle,
            handleFilter: filter.handleFilter,
            handleUpdate: filter.handleUpdate,
            handleReset: filter.handleReset,
            controller: filter,
        }),
        [filter, filterIsActive]
    )
}
