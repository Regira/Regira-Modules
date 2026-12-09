import { createApp } from "vue"
import { createPinia } from "pinia"
import type { RouteRecordRaw } from "vue-router"
import { initAxios } from "@regira/modules/vue/http"
import { plugin as servicesPlugin, type IServiceProvider } from "@regira/modules/vue/ioc"
import { plugin as appPlugin, AppStatus, whenAppReady } from "@regira/modules/vue/app"
import { plugin as langPlugin } from "@regira/modules/vue/lang"
import { useLang } from "@regira/modules/vue/lang" // document.title, and (auth) the signed-in account's culture
import { iconPlugin, screenPlugin, loadingPlugin, feedbackPlugin } from "@regira/modules/vue/ui"
import { focus, grow, clickOutside } from "@regira/modules/vue/directives"
import "bootstrap/dist/css/bootstrap.min.css"
import "bootstrap-icons/font/bootstrap-icons.css"
import "@regira/modules/style.css"
import "@regira/modules/theme.css" // the professional look (surfaces, one-field selectors, chips, modals) — opt-in, drop it for plain Bootstrap
import "@/assets/theme.scss" // the app theme — MUST come after bootstrap + regira styles so its overrides win
import { plugin as authPlugin, LocalStorageTokenManager } from "@regira/modules/vue/auth" // @auth:only
import { plugin as userPlugin } from "@/infrastructure/user-plugin" // @auth:only
import { plugin as langStoragePlugin } from "@/infrastructure/lang-plugin"
import { preloaderPlugin, defaultPoolCache, PoolCache } from "@regira/modules/vue/entities"
import { plugin as debugPlugin } from "@regira/modules/vue/debug"
import dateExtensions from "@regira/modules/extensions/date-extensions"
import entityPlugins from "@/entities"
import { routerFactory } from "@/router"
import appConfig, { createConfig } from "@/app-config"
import App from "@/App.vue"

dateExtensions.use() // serialize Dates to JSON as local time with their UTC offset

fetch(`${appConfig.baseUrl}/config.json`)
    .then((r) => r.json())
    .then(async (raw) => {
        const config = createConfig(raw)
        const axios = initAxios({ api: config.api, includeCredentials: config.includeCredentials })
        const translations = await fetch(`${appConfig.baseUrl}/data/translations.json`).then((r) => r.json())

        const app = createApp(App)
        app.use(createPinia())
        app.use(appPlugin, { culture: config.culture })
        app.use(servicesPlugin, {
            configure: (sp: IServiceProvider) => sp.add("axios", () => axios).add(PoolCache.name, () => defaultPoolCache),
        })

        app.use(iconPlugin, { source: "bs" })
        app.use(screenPlugin)
        app.use(loadingPlugin) // the built-in spinner; pass { img } to show your own image instead
        app.use(feedbackPlugin, { autoHideDelay: 2500 })
        app.use(langPlugin, { defaultLang: "en", messages: translations })
        app.use(langStoragePlugin) // restores the language picked on an earlier visit and saves every change

        document.title = useLang().translateMessage(config.title) || document.title // browser-tab title from config.title (culture-keyed); re-set on culture change if you localize it

        app.use(focus)
        app.use(grow)
        app.use(clickOutside)

        const entityRoutes: Array<RouteRecordRaw> = []
        app.use(entityPlugins, { routes: entityRoutes })
        app.use(routerFactory([...entityRoutes]))
        app.use(preloaderPlugin)
        app.use(debugPlugin, { isDebug: config.isDebug })

        // @auth:block-start
        const { setLangCode } = useLang()
        app.use(authPlugin, {
            axios,
            tokenManager: new LocalStorageTokenManager(),
            clientApp: config.clientApp,
            loginUrl: config.loginUrl, // unset: login() posts to "auth" under the axios base — set only for another endpoint
            onAuthenticationChange: (auth) => {
                app.config.globalProperties.$setAppStatus(auth.isAuthenticated ? AppStatus.Ready : AppStatus.Init)
                if (auth.isAuthenticated && auth.culture) setLangCode(auth.culture.split("-")[0])
                // the pool is per tab: the next account must not see the previous one's rows
                if (!auth.isAuthenticated) defaultPoolCache.clear()
            },
        })
        app.use(userPlugin)
        // @auth:block-end

        app.config.globalProperties.$setAppStatus(AppStatus.Mounting)
        app.mount("#app")
        app.config.globalProperties.$setAppStatus(AppStatus.Ready) // @noauth:only — no auth → advance to Ready manually
        await whenAppReady()
    })
