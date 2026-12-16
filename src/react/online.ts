import { useMemo, useSyncExternalStore } from "react"
import { sharedOnline } from "../core/online/online"

export type OnlineOut = {
    /** the browser's online state, or what the app last set */
    isOnline: boolean
    /** sets the app's one online state — from what a request answered, say — and re-renders every `useOnline` user */
    setOnline(value: boolean): void
}

const subscribe = (listener: () => void) => sharedOnline().subscribe(listener)
const getSnapshot = () => sharedOnline().get()
const setOnline = (value: boolean) => sharedOnline().set(value)
// what a server renders, and what hydration starts from before it reads the browser
const getServerSnapshot = () => true

/**
 * The app's one online state, which follows the browser's online and offline events: every component that uses it
 * re-renders on a change. Needs no `RegiraProvider`; on a server it is online.
 */
export function useOnline(): OnlineOut {
    const isOnline = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
    return useMemo(() => ({ isOnline, setOnline }), [isOnline])
}
