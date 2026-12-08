import { customRef, hasInjectionContext, inject, type Ref } from "vue"
import { sharedOnline } from "../../core/online/online"

export type IsOnline = { isOnline: Ref<boolean> }

// one ref for the whole app, made on first use so an import has no side effect (server-side rendering included). It
// reads and writes the core's shared online source, so it follows the browser's online and offline events, and stays
// writable: an app may set it from what its requests answer
let shared: Ref<boolean> | undefined
export function sharedIsOnline(): Ref<boolean> {
    if (shared == null) {
        const source = sharedOnline()
        shared = customRef<boolean>((track, trigger) => {
            source.subscribe(() => trigger())
            return {
                get() {
                    track()
                    return source.get()
                },
                set: (value) => source.set(value),
            }
        })
    }
    return shared
}

export function useOnlineChecker(): IsOnline {
    // in setup, what the app provides under "isOnline" (the plugin provides the shared ref); elsewhere the shared ref
    const provided = hasInjectionContext() ? inject<Ref<boolean> | null>("isOnline", null) : null
    return { isOnline: provided ?? sharedIsOnline() }
}

export default useOnlineChecker
