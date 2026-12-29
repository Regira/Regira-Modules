import type { AllowedComponentProps, VNodeProps } from "vue"

export enum ModalType {
    normal = "Normal",
    success = "Success",
    warning = "Warning",
    danger = "Danger",
}

export type ModalProps = {
    title?: string
    isVisible: boolean
    showHeader?: boolean
    showFooter?: boolean
    fullWidth?: boolean
    size?: "sm" | "md" | "lg" | "xl"
    type?: ModalType
    /** footer button-label overrides (i18n); defaults are English */
    labels?: { cancel?: string; submit?: string }
}
export type ModalEmits = {
    (e: "submit"): void
    (e: "cancel"): void
    (e: "close"): void
}
export type ModalSlots = {
    /** `titleId`: the id that names the dialog (`aria-labelledby`) — put it on the slot's heading */
    title?(props: { titleId: string }): any
    "header-close-button"?(props: { handleClose: () => void }): any
    default?(): any
    buttons?(): any
    "footer-close-button"?(props: { handleCancel: () => void }): any
    "footer-submit-button"?(props: {
        /** submits: emits `submit` */
        handleSubmit: () => void
        /** @deprecated use `handleSubmit` — the same function: it submits, it does not close. Removed in the next major version. */
        handleClose: () => void
    }): any
}
export const modalDefaults = {
    showHeader: true,
    showFooter: true,
    type: ModalType.normal,
}

/** any component implementing the modal contract (props checked at the registration site) */
export type ModalComponent = new (...args: any[]) => {
    $props: ModalProps & AllowedComponentProps & VNodeProps
}
