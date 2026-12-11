import { useCallback, useEffect, useReducer, useState } from "react"
import type { Box } from "../core/box"
import { isNewEntity, type IEntity, type IEntityService } from "../core/entities/abstractions"
import { get } from "../core/ioc/ServiceProvider"
import { PoolCache as CorePoolCache, type IPoolCache, type PoolCacheOptions } from "../core/entities/pooling/PoolCache"
import { createPoolHandler, type IPoolHandler } from "../core/entities/pooling/pool"
import { reactBox, useBoxStore, storeOf } from "./box"

/** One box per entity, shared by every view that shows it: an edit re-renders the views of that entity only. */
export class PoolCache extends CorePoolCache {
    constructor(options: PoolCacheOptions = {}) {
        super({ ...options, box: reactBox })
    }
}

/** the pool every store shares unless it is given another */
export const defaultPoolCache = new PoolCache()

/** the pooled store of an entity type over its service: its reads land in the pool, and `fromPool` reads it back */
export function createStore<T extends IEntity>(
    service: IEntityService<T>,
    type: string,
    cache: IPoolCache = defaultPoolCache,
    persistent = false
): IPoolHandler<T> {
    return createPoolHandler<T>({ service, type, cache, persistent })
}

/**
 * The store of an entity type, made on first use with the service the IoC container holds under `type`, in place of
 * Pinia's `defineStore`: `export const useProductStore = defineEntityStore<Product>(Product.name)`. The function is a
 * plain one, so it can be called outside a component too.
 */
export function defineEntityStore<T extends IEntity>(
    type: string,
    { cache, persistent }: { cache?: IPoolCache; persistent?: boolean } = {}
): () => IPoolHandler<T> {
    let store: IPoolHandler<T> | undefined
    return () => {
        if (store) return store
        const service = get<IEntityService<T>>(type)
        if (!service) throw new Error(`No service is registered for "${type}": add it to the service provider before using its store`)
        return (store = createStore(service, type, cache, persistent))
    }
}

/**
 * One pooled entity — the instance every view of its id shares — and the way to edit it: `update((item) => …)` edits
 * it in place and re-renders every component that shows it, and only those. Copying the entity into `useState` drops
 * it out of the pool. An entity that is not pooled yet is added after the render, so a render never writes the pool.
 * A new entity (no id) is not pooled: the hook keeps the first one it is given while the id it is given stays the
 * same, and `update` edits it and re-renders this component. To start over on another new item, or to show the same
 * id from another store, remount the component with a `key`.
 */
export function usePooledEntity<T extends IEntity>(pool: IPoolHandler<T>, item: T): [T, (change: (item: T) => void) => void] {
    // the entity made of `item`, kept while its id stays: a new entity lives here, outside the pool, and an item made
    // inline on every render still finds its edits
    const made = pool.toEntity(item)
    // keyed on the id alone: a store made inline is a new object on every render, and a pooled entity is read from the
    // pool this render is given anyway
    const [kept, setKept] = useState(() => ({ id: made?.$id, entity: made }))
    let entity = kept.entity
    if (!Object.is(kept.id, made?.$id)) {
        // another id: start from this render's item; the re-render this asks for finds it kept
        setKept({ id: made?.$id, entity: made })
        entity = made
    }
    const pooled = !isNewEntity(entity?.$id)
    const box = pooled ? (pool.fromCache(entity.$id) as Box<T> | undefined) : undefined
    const [, rerender] = useReducer((count: number) => count + 1, 0)
    useBoxStore(storeOf(box))
    useEffect(() => {
        if (pooled && box == null) {
            pool.get(entity)
            rerender()
        }
    }, [pool, pooled, box, entity?.$id])

    const update = useCallback(
        (change: (item: T) => void) => {
            const current = pooled ? (pool.fromCache(entity.$id) as Box<T> | undefined) : undefined
            if (current) {
                change(current.value)
                current.value = current.value
            } else {
                change(entity)
                rerender()
            }
        },
        [pool, pooled, entity]
    )
    return [box?.value ?? entity, update]
}
