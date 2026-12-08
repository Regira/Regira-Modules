import type { IEntity, IEntityService } from "../core/entities/abstractions"
import type { IPoolCache } from "../core/entities/pooling/PoolCache"
import { get } from "../core/ioc/ServiceProvider"
import { createPreloader, type PreloadResult } from "../core/entities/preloading/preloader"
import { createStore, defaultPoolCache } from "./pooling"

export type PreloadOptions = {
    /** the pool the rows land in; `defaultPoolCache`, the one `defineEntityStore` reads, when left out */
    cache?: IPoolCache
}

// the cache of the batch `preload` is starting: the pools of its types are made while it runs
let batchCache: IPoolCache = defaultPoolCache
const preloader = createPreloader({
    poolFor(type) {
        const service = get<IEntityService<IEntity>>(type)
        if (!service) {
            // a failed list, as a failing service's is: the batch completes, and `whenPreloaded` reports it
            const error = new Error(`No service is registered for "${type}": add it to the service provider before preloading it`)
            return { list: () => Promise.reject(error) }
        }
        return createStore(service, type, batchCache, true)
    },
})

/**
 * Lists every row of each entity type (`{ pageSize: 0 }`) into the pool, with the service the IoC container holds
 * under the type's name, as `defineEntityStore` finds it: `preload([Country, Currency])`. The types are kept through
 * the pool's cleanup. Each call replaces the batch the one before started. Returns `whenPreloaded()`. One preloader
 * serves the app; call it outside a render — from `regira.onAuthenticated`, an effect or a route loader.
 */
export function preload(types: Array<{ name: string }>, { cache = defaultPoolCache }: PreloadOptions = {}): Promise<PreloadResult> {
    batchCache = cache
    return preloader.preload(types)
}

/**
 * Settles once every list of the latest `preload` has settled, a failed one included: one `PromiseSettledResult` per
 * type, in the order they were given. Called before any `preload`, it settles at once with no results.
 */
export function whenPreloaded(): Promise<PreloadResult> {
    return preloader.ready()
}
