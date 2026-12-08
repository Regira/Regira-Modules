import type { ISearchObject } from "../abstractions/ISearchObject"
import { DefaultSearchObject } from "../abstractions/SearchObjectBase"

/** the events a filter sends */
export type FilterEvent<SO extends ISearchObject = ISearchObject> = ["update:modelValue", SO] | ["filter", SO] | ["toggle-adv"]

export type FilterInput<SO extends ISearchObject = ISearchObject> = {
    /** the search object the filter edits, as its owner holds it now */
    searchObject(): SO
    emit(...event: FilterEvent<SO>): void
    /** the search object's class: its keys are the ones that make a filter active; `DefaultSearchObject` when left out */
    Constructor?: new () => SO
}
export type Filter = {
    /** whether a key the search object's class declares holds a value */
    filterIsActive(): boolean
    /** asks for the advanced filter: emits `toggle-adv` */
    handleToggle(): void
    /** emits `filter` with the search object */
    handleFilter(): void
    /** emits `update:modelValue` with a shallow copy of the search object, then `filter` */
    handleUpdate(): void
    /** emits `update:modelValue` with every key of the search object set to `undefined`, then `filter` */
    handleReset(): void
}

/**
 * Whether `searchObject` filters: a key that a new `Constructor` (or `DefaultSearchObject`) has holds a value other
 * than `null`, `undefined` or an empty array. A key the class does not declare does not count.
 */
export function isFilterActive<SO extends ISearchObject>(searchObject: SO | undefined, Constructor?: new () => SO): boolean {
    const defaultItem = Constructor ? new Constructor() : new DefaultSearchObject()
    const defaultKeys = Object.keys(defaultItem)
    const activeKeys = Object.entries(searchObject || {})
        .filter(([, value]) => value != null && !(Array.isArray(value) && !value.length))
        .map(([key]) => key)
    return defaultKeys.some((dk) => activeKeys.some((ak) => dk == ak))
}

export function createFilter<SO extends ISearchObject = DefaultSearchObject>({ searchObject, emit, Constructor }: FilterInput<SO>): Filter {
    const handleFilter = () => emit("filter", searchObject())

    return {
        filterIsActive: () => isFilterActive(searchObject(), Constructor),
        handleToggle: () => emit("toggle-adv"),
        handleFilter,
        handleUpdate() {
            emit("update:modelValue", { ...searchObject() })
            handleFilter()
        },
        handleReset() {
            const cleared = Object.fromEntries(Object.keys({ ...searchObject() }).map((key) => [key, undefined])) as SO
            emit("update:modelValue", cleared)
            handleFilter()
        },
    }
}
