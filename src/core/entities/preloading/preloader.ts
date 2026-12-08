/** what the preloader needs of a type's pool: a read whose rows land in it */
export type PreloadPool = {
    list(so?: object): Promise<unknown>
}
export type PreloaderInput = {
    /** the pool a type's rows are preloaded into, by the type's name; the framework layer makes it persistent */
    poolFor(typeName: string): PreloadPool
}
/** one settled `list` per preloaded type, in the order the types were given */
export type PreloadResult = Array<PromiseSettledResult<unknown>>
export type Preloader = {
    /**
     * Drops the previous batch, then lists every row of each type (`{ pageSize: 0 }`) into its pool. Returns `ready()`.
     */
    preload(types: Array<{ name: string }>): Promise<PreloadResult>
    /**
     * Settles once every `list` of the current batch has settled, a failed one included. A batch that stopped part-way
     * — a type whose pool could not be made — keeps it waiting until a later `preload` completes a batch. Called before
     * any `preload`, it settles at once with no results.
     */
    ready(): Promise<PreloadResult>
}

/** Preloads entity types into their pools, so the views that read them later find their rows there. */
export function createPreloader({ poolFor }: PreloaderInput): Preloader {
    const preloaderTypes: Array<string> = []
    const promises: Array<Promise<unknown>> = []

    function preload(types: Array<{ name: string }>) {
        // clear first
        promises.length = 0
        preloaderTypes.length = 0
        for (const type of types) {
            preloaderTypes.push(type.name)
            promises.push(poolFor(type.name).list({ pageSize: 0 }))
        }
        return ready()
    }
    async function ready(): Promise<PreloadResult> {
        return await new Promise((resolve) => {
            // a type is listed, but its list has not started: wait and try again
            async function checkReady() {
                if (preloaderTypes.length > promises.length) {
                    setTimeout(checkReady, 50)
                    return
                }
                resolve(await Promise.allSettled(promises))
            }
            checkReady()
        })
    }

    return { preload, ready }
}
