/**
 * Whether the app is online: one value for the whole app, which the framework layers wrap (Vue's `sharedIsOnline()`,
 * React's `useOnline()`). It follows the browser's online and offline events, and stays writable: an app may set it
 * from what its requests answer.
 */
export interface OnlineSource {
    get(): boolean
    /** sets the value; the listeners hear it only when it changed */
    set(value: boolean): void
    /** calls `listener` with the new value on every change; returns the function that stops it */
    subscribe(listener: (value: boolean) => void): () => void
}

/**
 * A source of its own, starting from `navigator.onLine` and following the browser's events from then on. A server
 * may have no navigator, or one without `onLine` (Node does): online there. Without a window it listens to nothing.
 */
export function createOnlineSource(): OnlineSource {
    let value = typeof navigator === "undefined" ? true : (navigator.onLine ?? true)
    const listeners = new Set<(value: boolean) => void>()
    const source: OnlineSource = {
        get: () => value,
        set(next) {
            if (next === value) return
            value = next
            // a copy: a listener that subscribes or stops during the call changes the next change's listeners, not this one's
            for (const listener of [...listeners]) listener(value)
        },
        subscribe(listener) {
            listeners.add(listener)
            return () => void listeners.delete(listener)
        },
    }
    if (typeof window !== "undefined") {
        const checkOnline = () => source.set(navigator.onLine)
        window.addEventListener("offline", checkOnline)
        window.addEventListener("online", checkOnline)
    }
    return source
}

// made on first use, so an import has no side effect (server-side rendering included)
let shared: OnlineSource | undefined

/** the app's one {@link OnlineSource}, made on first use */
export function sharedOnline(): OnlineSource {
    return (shared ??= createOnlineSource())
}
