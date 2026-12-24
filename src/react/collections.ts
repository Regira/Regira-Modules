import { useEffect, useMemo, useReducer, useRef } from "react"
import type { IEntity, SaveResult } from "../core/entities/abstractions"
import { createListInput, createListItemInput, createOwnedCollection } from "../core/entities/form/collections"
import { useController, useLatest } from "./box"
import { toEmit } from "./events"

type CollectionIn<T> = {
    /** the owner's collection, as it holds it now; it may be unset */
    value?: Array<T>
    /** hands the owner a new collection: its next `value` */
    onChange?(value: Array<T>): void
    /** receives what the app passed to `handleSort`, unchanged */
    onSort?(e: any): void
}
type CollectionOut<T> = {
    /** never `undefined`: an unset collection reads as an empty one, and stays unset until a row is added */
    items: Array<T>
    setItems(value: Array<T>): void
    /** only hands `e` to `onSort`, and reorders nothing: the app's drag code writes the new order with `setItems` */
    handleSort(e: any): void
    handleSave(result: SaveResult<T>): void
}

/** tells the controller when the owner's `value` moved, so a write it has caught up with is no longer pending */
function useOwnerCatchUp(value: unknown, onModelValueChange: () => void) {
    const last = useRef(value)
    useEffect(() => {
        if (last.current === value) return
        last.current = value
        onModelValueChange()
    }, [value, onModelValueChange])
}

export type OwnedCollectionIn<T> = CollectionIn<T> & {
    /**
     * Mints the add-row. Pass the owning model's named constructor — `createRow: () => OrderLine.create()` — and the
     * row arrives with its class field defaults and getters; without it the row is a bare `{ id: 0 }`.
     */
    createRow?: () => T
}
export type OwnedCollectionOut<T> = CollectionOut<T> & {
    /** the add-row; minted on mount */
    newItem: T | undefined
    resetNewItem(): Promise<void>
}

/**
 * An editor of a collection the owner holds (an order's lines): it hands the owner a new collection through
 * `onChange` rather than editing the one it was given, and never writes an unset collection on its own — a save sends
 * `[]` as "delete every row" and an unset one as "leave the rows alone". Two appends before the owner re-renders keep
 * both rows.
 */
export function useOwnedCollection<T extends IEntity & { id: number }>(input: OwnedCollectionIn<T>): OwnedCollectionOut<T> {
    const latest = useLatest(input)
    const [collection, version] = useController((box) =>
        createOwnedCollection<T>({
            box,
            modelValue: () => latest.current.value,
            update: (value) => latest.current.onChange?.(value),
            emit: toEmit(latest),
            createRow: input.createRow,
        })
    )
    useEffect(() => void collection.mount(), [collection])
    useOwnerCatchUp(input.value, collection.onModelValueChange)

    return useMemo(
        () => ({
            // what `items()` reads, as this render has it
            items: input.value ?? [],
            setItems: collection.setItems,
            newItem: collection.newItem.value,
            resetNewItem: collection.resetNewItem,
            handleSort: collection.handleSort,
            handleSave: collection.handleSave,
        }),
        [collection, version, input.value]
    )
}

export type ListInputOut<T> = CollectionOut<T> & {
    /** the add-row, a bare `{ id: 0 }` */
    newItem: T
}

/** an editor of a list the owner holds, as {@link useOwnedCollection} without a model's add-row */
export function useListInput<T extends IEntity & { id: number }>(input: CollectionIn<T>): ListInputOut<T> {
    const latest = useLatest(input)
    const [list, version] = useController((box) =>
        createListInput<T>({ box, modelValue: () => latest.current.value, update: (value) => latest.current.onChange?.(value), emit: toEmit(latest) })
    )
    useOwnerCatchUp(input.value, list.onModelValueChange)

    return useMemo(
        () => ({
            items: input.value ?? [],
            setItems: list.setItems,
            newItem: list.newItem.value,
            handleSort: list.handleSort,
            handleSave: list.handleSave,
        }),
        [list, version, input.value]
    )
}

export type ListItemInputIn<T> = {
    item: T
    /** the row's save: `{ saved: item, isNew }`, for the list's `handleSave` */
    onSave?(result: SaveResult<T>): void
    /** the row was marked deleted, or not any more */
    onRemove?(item: T): void
}
export type ListItemInputOut<T> = {
    item: T
    handleSave(): void
    /**
     * toggles the row's `_deleted` mark: an owned row is never spliced out. The API knows no `_deleted`: the owner's
     * service leaves the marked rows out of the save, and an absent row is what deletes it
     */
    handleRemove(item: T): void
}

/** one row's editor in a list */
export function useListItemInput<T extends IEntity & { id: number; _deleted: boolean }>(input: ListItemInputIn<T>): ListItemInputOut<T> {
    const latest = useLatest(input)
    // the mark is set on the row in place, which no box sees: the row re-renders itself
    const [marks, rerender] = useReducer((count: number) => count + 1, 0)
    const [row] = useController(() => createListItemInput<T>({ item: () => latest.current.item, emit: toEmit(latest) }))
    return useMemo(
        () => ({
            item: input.item,
            handleSave: row.handleSave,
            handleRemove(item: T) {
                row.handleRemove(item)
                rerender()
            },
        }),
        [row, input.item, marks]
    )
}
