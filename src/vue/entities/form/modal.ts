import { unref, type Ref, getCurrentInstance } from "vue"
import { type FeedbackOut } from "../../ui"
import type { IEntity, IEntityService, SaveResult } from "../../../core/entities/abstractions"
import { createModalForm, type ModalFormEvent, type ModalItemDefaults } from "../../../core/entities/form/modal"
import { vueBox } from "../../box"
import type { FormEmits, FormProps } from "./form"

export interface FormModalEmits<T extends IEntity> extends FormEmits<T> {
    (e: "open", item: T, update: (newItem: T) => void): void
    (e: "close", item?: T): void
}
export interface FormModalProps<T extends IEntity> extends FormProps<T> {
    title?: string
    fullWidth?: boolean
    closeOnSave?: boolean
    closeOnDelete?: boolean
}
export const formModalDefaults = {
    closeOnSave: false,
    closeOnDelete: true,
}

export interface FormModalIn<T extends IEntity> {
    entityService: IEntityService<T>
    model: Ref<T | undefined>
    itemDefaults?: Ref<Record<string, unknown>> | Record<string, unknown> | Ref<object> | ((item: T) => Promise<T>)
    closeOnSave?: boolean
    closeOnCancel?: boolean
    closeOnDelete?: boolean
    emit: FormModalEmits<T>
    feedback?: FeedbackOut
}
export interface FormModalOut<T extends IEntity> {
    item: Ref<T>
    isOpen: Ref<boolean>
    feedback?: FeedbackOut
    close(): void
    open(): void
    handleSave({ saved, isNew }: SaveResult<T>): void
    handleRemove(): void
    handleCancel(e: { canceled: T; original?: T }): void
}

export function useModalForm<T extends IEntity>({
    entityService,
    model,
    itemDefaults,
    closeOnSave,
    closeOnCancel,
    closeOnDelete,
    emit,
    feedback,
}: FormModalIn<T>): FormModalOut<T> {
    // the app's `$feedback` when none is passed, resolved here: only a component's setup reaches its app
    const sink = feedback ?? (getCurrentInstance()?.appContext.config.globalProperties.$feedback as FeedbackOut)

    const modal = createModalForm<T>({
        box: vueBox,
        service: entityService,
        model: () => model.value,
        // a function is the defaults themselves, never a getter of them
        itemDefaults: () => (typeof itemDefaults === "function" ? itemDefaults : (unref(itemDefaults) as ModalItemDefaults<T> | undefined)),
        closeOnSave: () => closeOnSave,
        closeOnCancel: () => closeOnCancel,
        closeOnDelete: () => closeOnDelete,
        emit: (...event: ModalFormEvent<T>) => (emit as (...args: unknown[]) => void)(...event),
        feedback: sink,
    })

    return {
        item: modal.item as Ref<T>,
        isOpen: modal.isOpen as Ref<boolean>,

        feedback,

        close: modal.close,
        open: modal.open,

        handleSave: modal.handleSave,
        handleRemove: modal.handleRemove,
        handleCancel: modal.handleCancel,
    }
}
export const useModal = useModalForm
