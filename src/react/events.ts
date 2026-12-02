/** `"signingIn"` → `"onSigningIn"`; a v-model's `"update:modelValue"` → `"onChange"` */
export function callbackName(event: string): string {
    return event === "update:modelValue" ? "onChange" : `on${event[0]!.toUpperCase()}${event.slice(1)}`
}

/**
 * The `emit` a controller sends its events to, as callback props: each event calls the callback of the same name on
 * the latest render's props (`save` → `onSave`, `update:modelValue` → `onChange`); one the props leave out is dropped.
 */
export function toEmit(latest: { current: object }) {
    return (event: string, ...args: Array<unknown>) => {
        const callback = (latest.current as Record<string, unknown>)[callbackName(event)]
        if (typeof callback === "function") callback(...args)
    }
}
