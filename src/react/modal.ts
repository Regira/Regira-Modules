import { useEffect, useMemo, useState } from "react"
import type { FeedbackError } from "../core/feedback/errors"
import type { FeedbackSink } from "../core/feedback/feedback"
import type { IEntity } from "../core/entities/abstractions/IEntity"
import type { IEntityService, SaveResult } from "../core/entities/abstractions/IEntityService"
import {
    createModalForm,
    createOwnedModal,
    type ModalForm,
    type ModalFormEvent,
    type ModalItemDefaults,
    type OwnedModal,
    type OwnedModalEvent,
} from "../core/entities/form/modal"
import { useController, useLatest } from "./box"
import { toEmit } from "./events"
import { useRegira } from "./provider"

/** whether the component is mounted: an answer that settles after it unmounted calls no callback, as Vue drops its emits */
function useMounted(): { current: boolean } {
    const [mounted] = useState(() => ({ current: false }))
    useEffect(() => {
        mounted.current = true
        return () => void (mounted.current = false)
    }, [mounted])
    return mounted
}
/** `toEmit`, dropping what arrives once the component unmounted */
function mountedEmit(latest: { current: object }, mounted: { current: boolean }) {
    const emit = toEmit(latest)
    return (event: string, ...args: Array<unknown>) => void (mounted.current && emit(event, ...args))
}

export type ModalFormIn<T extends IEntity> = {
    service: IEntityService<T>
    /**
     * the item `open` opens, read when it runs from the latest committed render; none opens a new one. A handler that
     * picks the item and opens it in one go passes it to `open(item)` instead.
     */
    value?: T
    /** values a new item starts with, or a function that finishes the item `open` fetched */
    itemDefaults?: ModalItemDefaults<T>
    closeOnSave?: boolean
    closeOnCancel?: boolean
    closeOnDelete?: boolean
    /** where a failed fetch is reported; the app's feedback when left out */
    feedback?: FeedbackSink
    /** the item it opened, and a setter that replaces it */
    onOpen?(item: T, setItem: (newItem: T) => void): void
    onClose?(item: T | undefined): void
    onSave?(result: SaveResult<T>): void
    /** the saved item: the owner's new `value` */
    onChange?(item: T | undefined): void
    onRemove?(item: T): void
    onCancel?(arg: { canceled: T; original?: T }): void
}
export type ModalFormOut<T extends IEntity> = {
    /**
     * the item the modal shows. `undefined` until it first opens, which its type does not say: read it only while
     * `isOpen`, and render the form then
     */
    item: T
    isOpen: boolean
    setItem(newItem: T): void
    /**
     * edits the item in place — `update((item) => (item.title = value))` — and re-renders; never copy it with a spread.
     * Does nothing before the first open, when there is no item.
     */
    update(change: (item: T) => void): void
    /**
     * opens `item`, or `value` when none is given; a saved item (one with an id) is fetched again, archived included,
     * so a list row is enough, and none starts a new item with the defaults. Call it from a handler
     * (`() => modal.open(row)`), not as one:
     * `onClick={modal.open}` would open the click event.
     */
    open: (item?: T) => Promise<void>
    close(): void
    handleSave(result: SaveResult<T>): void
    handleRemove(): void
    handleCancel(e: { canceled: T; original?: T }): void
    controller: ModalForm<T>
}

/**
 * A modal over one item, hosting a form: `open` starts a new item with the defaults when there is no `value`, or fetches
 * the saved one again (archived included); a failed fetch goes to the feedback and the modal stays closed. The
 * `closeOn…` flags are read when the form answers. Its events are the callback props. Needs a `RegiraProvider`.
 */
export function useModalForm<T extends IEntity>(input: ModalFormIn<T>): ModalFormOut<T> {
    const regira = useRegira()
    const latest = useLatest(input)
    const mounted = useMounted()

    const [modal, version] = useController((box) => {
        // the feedback of the latest render, else the app's: the controller keeps this one sink
        const sink = () => latest.current.feedback ?? regira.feedback
        return createModalForm<T>({
            box,
            service: input.service,
            model: () => latest.current.value,
            itemDefaults: () => latest.current.itemDefaults,
            closeOnSave: () => latest.current.closeOnSave,
            closeOnCancel: () => latest.current.closeOnCancel,
            closeOnDelete: () => latest.current.closeOnDelete,
            emit: mountedEmit(latest, mounted) as (...event: ModalFormEvent<T>) => void,
            feedback: {
                pending: (msg: string) => sink().pending(msg),
                success: (msg: string) => sink().success(msg),
                fail: (msg: string, errors?: FeedbackError) => sink().fail(msg, errors),
                reset: () => sink().reset(),
            },
        })
    })
    // one identity across renders, as every action has
    const [open] = useState(() => (item?: T) => modal.open(item))

    return useMemo(
        () => ({
            item: modal.item.value,
            isOpen: modal.isOpen.value,
            setItem: modal.setItem,
            update(change: (item: T) => void) {
                if (modal.item.value == null) return
                change(modal.item.value)
                modal.item.value = modal.item.value
            },
            open,
            close: modal.close,
            handleSave: modal.handleSave,
            handleRemove: modal.handleRemove,
            handleCancel: modal.handleCancel,
            controller: modal,
        }),
        [modal, version, open]
    )
}

export type OwnedModalIn<T extends IEntity & { id: number }> = {
    /** the item as the owner holds it, read when the modal opens */
    value?: T
    itemDefaults?: Record<string, unknown>
    /** the edited item, handed back on submit: the owner's new `value` */
    onChange?(item: T | undefined): void
    /** `isNew` when the item's `id` is 0 */
    onSave?(result: SaveResult<T>): void
    onCancel?(): void
}
export type OwnedModalOut<T extends IEntity & { id: number }> = {
    item: T
    isOpen: boolean
    setItem(value: T): void
    /** edits the item in place — `update((item) => (item.title = value))` — and re-renders; never copy it with a spread */
    update(change: (item: T) => void): void
    handleOpen(): void
    handleCancel(): void
    handleSubmit(): void
    controller: OwnedModal<T>
}

/**
 * A modal over an item its owner keeps, such as a row of an owned collection: `handleOpen` builds a fresh `Entity` from
 * `value` with a copy of `itemDefaults` over it, and `handleSubmit` hands the edited item back. Nothing goes to a server.
 */
export function useOwnedModal<T extends IEntity & { id: number }>(Entity: { new (): T }, input: OwnedModalIn<T>): OwnedModalOut<T> {
    const latest = useLatest(input)
    const mounted = useMounted()

    const [modal, version] = useController((box) =>
        createOwnedModal<T>({
            box,
            Entity,
            modelValue: () => latest.current.value,
            itemDefaults: () => latest.current.itemDefaults,
            emit: mountedEmit(latest, mounted) as (...event: OwnedModalEvent<T>) => void,
        })
    )

    return useMemo(
        () => ({
            item: modal.item.value,
            isOpen: modal.isOpen.value,
            setItem: (value: T) => void (modal.item.value = value),
            update(change: (item: T) => void) {
                change(modal.item.value)
                modal.item.value = modal.item.value
            },
            handleOpen: modal.handleOpen,
            handleCancel: modal.handleCancel,
            handleSubmit: modal.handleSubmit,
            controller: modal,
        }),
        [modal, version]
    )
}
