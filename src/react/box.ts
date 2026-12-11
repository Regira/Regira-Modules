import { useCallback, useEffect, useInsertionEffect, useState, useSyncExternalStore } from "react"
import type { Box, BoxFactory } from "../core/box"

const STORE = Symbol("regira.store")

/**
 * A version and its listeners. Every box the store makes bumps the version when it is assigned, so a component that
 * reads the store with {@link useBoxStore} re-renders after any of its boxes changed. A controller only ever assigns
 * a box (the core's rule 3), so noticing assignments is all a box has to do.
 */
export interface BoxStore {
    box: BoxFactory
    subscribe(listener: () => void): () => void
    getSnapshot(): number
    /** bumps the version without an assignment, for state the store's boxes do not hold */
    notify(): void
}

export function createBoxStore(): BoxStore {
    let version = 0
    const listeners = new Set<() => void>()
    const notify = () => {
        version++
        listeners.forEach((listener) => listener())
    }
    const store: BoxStore = {
        subscribe(listener) {
            listeners.add(listener)
            return () => void listeners.delete(listener)
        },
        getSnapshot: () => version,
        notify,
        box<T>(initial: T): Box<T> {
            let current = initial
            const box = {
                get value() {
                    return current
                },
                // every assignment notifies, the same value too: re-assigning an entity after editing it in place is
                // how a view tells the others it changed
                set value(next: T) {
                    current = next
                    notify()
                },
            }
            Object.defineProperty(box, STORE, { value: store })
            return box
        },
    }
    return store
}

/** a box with a store of its own, so a change re-renders only the components that read this box — the pool's */
export const reactBox: BoxFactory = <T>(initial: T): Box<T> => createBoxStore().box(initial)

/** the store a box was made by, if a {@link BoxStore} made it */
export const storeOf = (box: Box<unknown> | undefined): BoxStore | undefined => (box as Record<symbol, BoxStore> | undefined)?.[STORE]

const noStore = { subscribe: () => () => {}, getSnapshot: () => 0 }

/** re-renders the component whenever a box of `store` is assigned; returns the store's version */
export function useBoxStore(store: Pick<BoxStore, "subscribe" | "getSnapshot"> | undefined): number {
    const { subscribe, getSnapshot } = store ?? noStore
    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/** a box's value, re-rendering the component when the box is assigned */
export function useBox<T>(box: Box<T>): T {
    useBoxStore(storeOf(box))
    return box.value
}

/**
 * A controller, created once on the first render with a store of its own, and the store's version, which changes
 * whenever one of its boxes is assigned. What the controller is given on the first render is what it keeps, as a
 * Vue composable's setup does.
 */
export function useController<C>(create: (box: BoxFactory, store: BoxStore) => C): [C, number, BoxStore] {
    const [{ controller, store }] = useState(() => {
        const store = createBoxStore()
        return { store, controller: create(store.box, store) }
    })
    const version = useBoxStore(store)
    return [controller, version, store]
}

/**
 * A callback that always calls what `fn` is on the latest committed render, under one identity. It is for events and
 * effects: called during a render, it calls the previous render's `fn`.
 */
export function useEvent<A extends Array<unknown>, R>(fn: (...args: A) => R): (...args: A) => R {
    const latest = useLatest(fn)
    return useCallback((...args: A) => latest.current(...args), [latest])
}

/**
 * An object whose `current` is what `value` was on the latest committed render: read by the callbacks and effects a
 * controller keeps, not by a render, which reads its own `value`. It is set before any layout effect runs, so a
 * child's layout effect calling up into it sees this render's value; a render React discards never sets it.
 */
export function useLatest<T>(value: T): { current: T } {
    const [latest] = useState(() => ({ current: value }))
    useInsertionEffect(() => {
        latest.current = value
    })
    return latest
}

/**
 * Whether the component is mounted, for a controller to drop an answer that arrives after the view is gone. A flag the
 * mount effect sets and its cleanup clears, not a one-way end: StrictMode mounts the same controller again after its
 * cleanup.
 */
export function useActive(): () => boolean {
    const [mounted] = useState(() => ({ current: true }))
    useEffect(() => {
        mounted.current = true
        return () => void (mounted.current = false)
    }, [mounted])
    return () => mounted.current
}
