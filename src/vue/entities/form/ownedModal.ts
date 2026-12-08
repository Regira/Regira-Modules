import { unref, type Ref } from "vue"
import type { IEntity, SaveResult } from "../../../core/entities/abstractions"
import { createOwnedModal, type OwnedModalEvent } from "../../../core/entities/form/modal"
import { vueBox } from "../../box"

type Input<T> = {
    props: {
        modelValue?: T
        itemDefaults?: Ref<Record<string, unknown>> | Record<string, unknown>
    }
    emit: {
        (e: "update:modelValue", args?: T): void
        (e: "save", args: SaveResult<T>): void
        (e: "cancel"): void
    }
}

export function useOwnedModal<T extends IEntity & { id: number }>(Entity: { new (): T }, { props, emit }: Input<T>) {
    const modal = createOwnedModal<T>({
        box: vueBox,
        Entity,
        modelValue: () => props.modelValue,
        itemDefaults: () => unref(props.itemDefaults),
        emit: (...event: OwnedModalEvent<T>) => (emit as (...args: unknown[]) => void)(...event),
    })

    return {
        item: modal.item as Ref<T>,
        isOpen: modal.isOpen as Ref<boolean>,

        handleOpen: modal.handleOpen,
        handleCancel: modal.handleCancel,
        handleSubmit: modal.handleSubmit,
    }
}

export default useOwnedModal
