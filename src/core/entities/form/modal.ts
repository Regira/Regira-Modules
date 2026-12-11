import type { Box, BoxFactory } from "../../box"
import { deepCopy } from "../../../utilities/object-utility"
import type { FeedbackSink } from "../../feedback/feedback"
import { feedbackText } from "../../feedback/errors"
import { feedbackTexts } from "../feedback-texts"
import { ArchivedFilter } from "../abstractions/ISearchObject"
import { isNewEntity, type IEntity } from "../abstractions/IEntity"
import type { IEntityService, SaveResult } from "../abstractions/IEntityService"

/** what `itemDefaults` may be: values a new item starts with, or a function that finishes the item `open` fetched */
export type ModalItemDefaults<T extends IEntity> = Record<string, unknown> | object | ((item: T) => Promise<T>)

/** the events a modal form sends, in the order it sends them */
export type ModalFormEvent<T extends IEntity> =
    | ["open", T, (newItem: T) => void]
    | ["close", T | undefined]
    | ["update:modelValue", T | undefined]
    | ["save", SaveResult<T>]
    | ["remove", T]
    | ["cancel", { canceled: T; original?: T }]

export type ModalFormInput<T extends IEntity> = {
    box: BoxFactory
    service: IEntityService<T>
    /** the item the modal opens, as its owner holds it when `open` runs; none opens a new one */
    model(): T | undefined
    itemDefaults(): ModalItemDefaults<T> | undefined
    closeOnSave(): boolean | undefined
    closeOnCancel(): boolean | undefined
    closeOnDelete(): boolean | undefined
    emit(...event: ModalFormEvent<T>): void
    /** where a failed fetch is reported */
    feedback: FeedbackSink
}
export type ModalForm<T extends IEntity> = {
    item: Box<T>
    isOpen: Box<boolean>
    /**
     * a new item with the defaults when there is no model; a saved one fetched again, archived included. `model` opens
     * that item in place of the owner's.
     */
    open(model?: T): Promise<void>
    close(): void
    setItem(newItem: T): void
    handleSave(result: SaveResult<T>): void
    handleRemove(): void
    handleCancel(e: { canceled: T; original?: T }): void
}

export function createModalForm<T extends IEntity>({
    box,
    service,
    model,
    itemDefaults,
    closeOnSave,
    closeOnCancel,
    closeOnDelete,
    emit,
    feedback,
}: ModalFormInput<T>): ModalForm<T> {
    const isOpen = box(false)
    const item = box<T>(undefined as unknown as T)

    function setItem(newItem: T) {
        item.value = newItem
    }
    function close() {
        emit("close", item.value)
        isOpen.value = false
    }
    async function open(given?: T) {
        let itemValue = given ?? model()
        try {
            const defaults = itemDefaults()
            const defaultValues = typeof defaults !== "function" ? deepCopy(defaults || {}) : {}
            if (itemValue == null) {
                itemValue = await service.newEntity(defaultValues)
            }
            if (!itemValue?.$id) {
                // make sure model is converted to an entity and $id is accessible
                itemValue = service.toEntity(itemValue || defaultValues)
            }
            if (service != null && !isNewEntity(itemValue.$id)) {
                // archived-inclusive like the details route — the hosted form carries the Restore button
                itemValue = (await service.details(itemValue.$id, { archived: ArchivedFilter.included })) || itemValue
            }
            if (typeof defaults === "function") {
                itemValue = await (defaults as (item: T) => Promise<T>)(itemValue)
            }
            item.value = itemValue
            isOpen.value = true
            emit("open", item.value, setItem)
        } catch (ex: any) {
            console.error("Fetching details failed", { id: itemValue?.$id, ex })
            feedback.fail(
                itemValue?.$title
                    ? feedbackText(feedbackTexts.fetchingTitleFailed, { title: itemValue.$title })
                    : feedbackText(feedbackTexts.fetchingItemFailed, { id: itemValue?.$id }),
                // optional chaining: a network failure carries no response
                ex?.response?.status == 403 ? feedbackText(feedbackTexts.notAllowed) : ex?.response?.data
            )
        }
    }
    function handleCancel(e: { canceled: T; original?: T }): void {
        if (closeOnCancel()) {
            emit("cancel", e)
            close()
        }
    }
    function handleSave({ saved, isNew }: SaveResult<T>): void {
        emit("save", { saved, isNew })
        emit("update:modelValue", saved)
        if (closeOnSave()) {
            close()
        }
    }
    function handleRemove() {
        emit("remove", item.value)
        if (closeOnDelete()) {
            close()
        }
    }

    return { item, isOpen, open, close, setItem, handleSave, handleRemove, handleCancel }
}

/** the events an owned modal sends */
export type OwnedModalEvent<T> = ["update:modelValue", T | undefined] | ["save", SaveResult<T>] | ["cancel"]

export type OwnedModalInput<T extends IEntity & { id: number }> = {
    box: BoxFactory
    /** the class a fresh item is built from, so `$id` and `$title` answer */
    Entity: { new (): T }
    /** the item as its owner holds it when the modal opens */
    modelValue(): T | undefined
    itemDefaults(): Record<string, unknown> | undefined
    emit(...event: OwnedModalEvent<T>): void
}
export type OwnedModal<T extends IEntity & { id: number }> = {
    item: Box<T>
    isOpen: Box<boolean>
    /** a fresh `Entity` with the owner's item and a copy of the defaults over it */
    handleOpen(): void
    handleCancel(): void
    /** hands the item to the owner — `isNew` when its `id` is 0 — and closes; nothing is sent to a server */
    handleSubmit(): void
}

/** a modal over an item its owner keeps, such as a row of an owned collection: it edits a copy and hands it back */
export function createOwnedModal<T extends IEntity & { id: number }>({
    box,
    Entity,
    modelValue,
    itemDefaults,
    emit,
}: OwnedModalInput<T>): OwnedModal<T> {
    const item = box<T>(modelValue() || ({ id: 0 } as T))
    const isOpen = box(false)

    function handleOpen() {
        item.value = Object.assign(new Entity(), {
            ...(modelValue() || {}),
            ...deepCopy(itemDefaults() || {}),
        })
        isOpen.value = true
    }
    function handleCancel() {
        emit("cancel")
        isOpen.value = false
    }
    function handleSubmit() {
        emit("save", { saved: item.value, isNew: item.value.id == 0 })
        emit("update:modelValue", item.value)
        isOpen.value = false
    }

    return { item, isOpen, handleOpen, handleCancel, handleSubmit }
}
