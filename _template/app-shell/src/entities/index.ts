import type { App } from "vue"
import type { RouteRecordRaw } from "vue-router"

// node scaffold.mjs <Entity> registers each slice it generates here — its import and its entry in plugins:
//   import { plugin as productPlugin } from "./products"
//   export const plugins = [productPlugin]
export const plugins: any[] = []

export default {
    install(app: App<Element>, { routes }: { routes: Array<RouteRecordRaw> }) {
        plugins.forEach((plugin) => app.use(plugin as any, { routes }))
    },
}
