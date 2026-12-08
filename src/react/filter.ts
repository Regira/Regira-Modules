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
    /**
     * after `onChange`, or on its own from `handleFilter`: run the search. Its argument is the value `handleUpdate(next)`
     * was given, else the search object of the last render — after `handleReset` not yet cleared: search from the view.
     */
    onFilter?(searchObject: SO): void
    /** `handleToggle`: show or hide the advanced filter */
    onToggleAdv?(): void
}
export type FilterOut<SO extends ISearchObject = ISearchObject> = {
    /** whether a key the search object's class declares holds a value, for this render's `searchObject` */
    filterIsActive: boolean
    handleToggle(): void
    handleFilter(): void
    /**
     * calls `onChange` with a shallow copy of `next`, or of the last render's search object, then `onFilter`. Hand it the
     * edited search object when the edit and the update happen in one event: the last render has not seen the edit yet.
     * As an event handler, bind it as `() => filter.handleUpdate()`, so it is not handed the event.
     */
    handleUpdate(next?: SO): void
    handleReset(): void
    controller: Filter
}

// the hook's callback for each event the controller sends
const callbacks = { "update:modelValue": "onChange", filter: "onFilter", "toggle-adv": "onToggleAdv" } as const

/**
 * A filter over its owner's search object: whether it filters, and the events that hand the owner a new search object
 * and run the search. Its events are the callback props; the handlers read the latest committed render's search object.
 */
export function useFilter<SO extends ISearchObject = DefaultSearchObject>(input: FilterIn<SO>): FilterOut<SO> {
    const latest = useLatest(input)
    // what the first render was given is what the controller keeps, the class too
    const [{ filter, Constructor, handleUpdate }] = useState(() => {
        const Constructor = input.Constructor
        const emit = (...[event, ...args]: FilterEvent<SO>) => {
            const callback = latest.current[callbacks[event]] as ((...args: unknown[]) => void) | undefined
            callback?.(...args)
        }
        const filter = createFilter<SO>({ searchObject: () => latest.current.searchObject, emit, Constructor })
        // with `next`, the value the event holds, which the last render has not seen yet
        const handleUpdate = (next?: SO) => {
            if (next === undefined) return filter.handleUpdate()
            emit("update:modelValue", { ...next })
            emit("filter", next)
        }
        return { filter, Constructor, handleUpdate }
    })

    const filterIsActive = isFilterActive(input.searchObject, Constructor)
    return useMemo(
        () => ({
            filterIsActive,
            handleToggle: filter.handleToggle,
            handleFilter: filter.handleFilter,
            handleUpdate,
            handleReset: filter.handleReset,
            controller: filter,
        }),
        [filter, handleUpdate, filterIsActive]
    )
}
