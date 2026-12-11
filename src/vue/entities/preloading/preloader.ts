import type { EntityBase, IEntity, IEntityService } from "../../../core/entities/abstractions"
import { get } from "../../../core/ioc/ServiceProvider"
import { createPreloader, noServiceFor } from "../../../core/entities/preloading/preloader"
import usePooling from "../pooling"
import type { App } from "vue"

// one preloader for the app: each type's rows land in the default pool, kept through its cleanup
const preloader = createPreloader({
    poolFor(typeName) {
        const service = get<IEntityService<IEntity>>(typeName)
        if (!service) throw noServiceFor(typeName)
        return usePooling(service, typeName, undefined, true)
    },
})

function preload(types: Array<EntityBase & { name: string }>): Promise<unknown> {
    return preloader.preload(types)
}
function ready(): Promise<unknown> {
    return preloader.ready()
}

export const plugin = {
    install(_: App) {},
    preload,
    ready,
}

export function usePreloader() {
    return { preload, ready }
}

export default plugin
