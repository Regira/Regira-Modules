/** what the preloader needs of a type's pool: a read whose rows land in it */
export type PreloadPool = {
    list(so?: object): Promise<unknown>
}
export type PreloaderInput = {
    /**
     * the pool a type's rows are preloaded into, by the type's name; the framework layer makes it persistent. One that
     * throws fails that type's entry with the error, as a failed `list` does.
     */
    poolFor(typeName: string): PreloadPool
}
/** one settled `list` per preloaded type, in the order the types were given */
export type PreloadResult = Array<PromiseSettledResult<unknown>>
export type Preloader = {
    /**
     * Drops the previous batch, then lists every row of each type (`{ pageSize: 0 }`) into its pool. A type whose pool
     * cannot be made — no service is registered for it — fails its own entry; the others still preload. Returns
     * `ready()`.
     */
    preload(types: Array<{ name: string }>): Promise<PreloadResult>
    /**
     * Settles once every `list` of the current batch has settled, a failed one included. Called before any `preload`,
     * it settles at once with no results.
     */
    ready(): Promise<PreloadResult>
}

/** the error a type with no service registered under its name fails its preload entry with */
export function noServiceFor(typeName: string): Error {
    return new Error(`No service is registered for "${typeName}": add it to the service provider before preloading it`)
}

/** Preloads entity types into their pools, so the views that read them later find their rows there. */
export function createPreloader({ poolFor }: PreloaderInput): Preloader {
    let batch: Array<Promise<unknown>> = []

    function list(typeName: string): Promise<unknown> {
        try {
            return poolFor(typeName).list({ pageSize: 0 })
        } catch (error) {
            return Promise.reject(error)
        }
    }
    function preload(types: Array<{ name: string }>) {
        batch = types.map((type) => list(type.name))
        return ready()
    }
    function ready(): Promise<PreloadResult> {
        return Promise.allSettled(batch)
    }

    return { preload, ready }
}
