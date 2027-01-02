import { watch, type App } from "vue"
import type { HttpClient } from "../../core/http/client"
import { addBearerHeader, autoLogoutOnFailedRequest } from "./auth-axios"
import { useAuthStore, type IAuthStore } from "./store"
import routeGuard from "./route-guard"
import type { ITokenManager } from "../../core/auth/token-manager"
import { parseTokenOrigins } from "../../core/auth/token-scope"
import { createAuth, setGlobalAuth, type IAuthOptions } from "./auth"
import type { IAuthData } from "../../core/auth/AuthData"

// setInterval's delay is a 32-bit signed int: past 2^31-1 ms (24.8 days) the browser fires at once, every tick
const MAX_TIMER_DELAY = 2 ** 31 - 1

type Input<TStore extends IAuthStore, TTokenManager extends ITokenManager> = IAuthOptions & {
    tokenManager: TTokenManager
    authStore?: TStore
    axios: HttpClient
    enableRouteGuard?: boolean
    enabled?: boolean
    onAuthenticationChange?(auth: IAuthData): void
}

const plugin = {
    async install<TStore extends IAuthStore = IAuthStore, TTokenManager extends ITokenManager = ITokenManager>(
        app: App,
        options: Input<TStore, TTokenManager>
    ) {
        const {
            clientApp,
            loginUrl,
            credentialUrls,
            tokenOrigins,
            tokenManager,
            authStore,
            axios,
            enableRouteGuard = true,
            enabled = true,
            onAuthenticationChange = () => {},
        } = options
        const { $router: router } = app.config.globalProperties

        const auth = createAuth({
            enabled,
            tokenManager,
            axios,
            clientApp,
            loginUrl,
            credentialUrls,
        })

        const store = authStore ?? useAuthStore()

        // keep the store's enabled flag in sync with the plugin option so isRequired
        // is correct when auth is disabled
        store.$patch({ enabled })

        if (enabled) {
            app.config.globalProperties.$auth = {
                ...auth,
                // the spread would freeze auth's clientApp getter at its current value — re-declare it so
                // $auth keeps reading through to the service options
                get clientApp() {
                    return auth.clientApp
                },
                get authData() {
                    return store.authData
                },
                get isAuthenticated() {
                    return !!store.authData?.isAuthenticated
                },
                // the store's route-driven flag (auth enabled, current route not allowAnonymous), as
                // useAuthStore().isRequired reads it
                get isRequired() {
                    return store.isRequired
                },
            }

            if (clientApp) {
                // the default store reads through to the service options (already set by createAuth), so this
                // is a no-op there; it's what seeds a CUSTOM authStore that keeps its own state.
                store.setClientApp(clientApp)
            }
        } else {
            app.config.globalProperties.$auth = { enabled: false }
        }
        // script-side access to the same object (useGlobalAuth) — templates use $auth
        setGlobalAuth(app.config.globalProperties.$auth)

        if (enabled) {
            addBearerHeader(axios, tokenManager, { tokenOrigins })

            let tokenInterval: ReturnType<typeof setInterval> | undefined

            watch(
                () => store.isAuthenticated,
                () => {
                    clearInterval(tokenInterval)
                    // a token without exp (expires 0) has no lifetime to time a check by; the 401 interceptor below
                    // still signs it out once the server refuses it
                    if (store.isAuthenticated && store.authData.expires > 0) {
                        // triggers login-popup when token becomes invalid
                        tokenInterval = setInterval(() => store.validateToken(), Math.min(store.authData.expires * 1000, MAX_TIMER_DELAY))
                    }
                    onAuthenticationChange(store.authData)
                }
            )

            // check saved (cookie, localStorage) token
            await store.validateToken()
            // check route permissions
            if (enableRouteGuard) {
                const check = routeGuard({ router, store })
                const checkCurrentRoute = () => {
                    const result = check(router.currentRoute.value)
                    if (result !== true) router.replace(result)
                }
                // the router's first navigation started when it was installed, before this guard existed (the token
                // was still being validated above): a reload or deep link to a gated page went through unchecked
                router
                    .isReady()
                    .then(checkCurrentRoute)
                    .catch(() => {}) // a failed first navigation has no route to check
                // a new token changes who may see the page on screen without any navigation: another account
                // signing in on it, a refresh or a tenant switch with other roles
                watch(() => store.authData?.token, checkCurrentRoute)
            }
            // log user out when token is invalidated (so loginPopup can appear automatically)
            autoLogoutOnFailedRequest(axios, store, { tokenOrigins })
        } else {
            onAuthenticationChange({ isAuthenticated: false } as IAuthData)
        }
    },
}

export default {
    install<TStore extends IAuthStore = IAuthStore, TTokenManager extends ITokenManager = ITokenManager>(
        app: App,
        options: Input<TStore, TTokenManager>
    ): Promise<void> {
        // checked before the async part, so that `app.use` throws: a rejected promise nobody awaits would leave the app
        // running with half its auth installed
        if (options.enabled !== false) parseTokenOrigins(options.tokenOrigins)
        return plugin.install(app, options)
    },
}
