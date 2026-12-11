import { computed, type Ref, type ComputedRef } from "vue"
import type { ISearchObject } from "../../../core/entities/abstractions/ISearchObject"
import type { DefaultSearchObject } from "../../../core/entities/abstractions/SearchObjectBase"
import { createFilter, type FilterEvent } from "../../../core/entities/filter/filter"

export interface FilterEmits<SO extends ISearchObject = ISearchObject> {
    (e: "update:modelValue", args: SO): void
    (e: "filter", args: SO): void
    (e: "toggle-adv"): void
    (e: "close"): void
}
export interface FilterIn<SO extends ISearchObject = ISearchObject> {
    searchObject: Ref<SO>
    emit: FilterEmits<SO>
    Constructor?: new () => SO
}
export interface FilterOut {
    filterIsActive: ComputedRef<boolean | undefined>
    handleToggle(): void
    handleFilter(): void
    handleUpdate(): void
    handleReset(): void
}

export function useFilter<SO extends ISearchObject = DefaultSearchObject>({ searchObject, emit, Constructor }: FilterIn<SO>): FilterOut {
    // the events and what makes a filter active are the core's; the search object is read through the ref when a handler runs
    const filter = createFilter<SO>({
        searchObject: () => searchObject.value,
        emit: (...event: FilterEvent<SO>) => (emit as (...args: unknown[]) => void)(...event),
        Constructor,
    })

    return {
        filterIsActive: computed<boolean | undefined>(filter.filterIsActive),
        handleToggle: filter.handleToggle,
        handleFilter: filter.handleFilter,
        handleUpdate: filter.handleUpdate,
        handleReset: filter.handleReset,
    }
}

export default useFilter
