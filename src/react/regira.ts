import type { createBrowserRouter } from "react-router"
import { createBoxStore, type BoxStore } from "./box"
import type { Box } from "../core/box"
import type { HttpClient } from "../core/http/client"
import { createLangState, type LangState } from "../core/lang/lang"
import type { ITranslationMessages } from "../core/lang/translate"
import { fillArgs, setDefaultErrorTranslator, type ErrorTranslator } from "../core/feedback/errors"
import { createFeedback, type FeedbackState } from "../core/feedback/feedback"
import { createAuth, type IAuth } from "../core/auth/auth"
import type { IAuthOptions } from "../core/auth/auth-service"
import type { ITokenManager } from "../core/auth/token-manager"
import type { IAuthData } from "../core/auth/AuthData"
import { createAuthState, type AuthState } from "../core/auth/auth-state"
import { installBearerHeader, autoLogoutOnFailedRequest, type AuthSession } from "../core/auth/auth-axios"
import { createOnAuthenticated, type AuthSignal } from "../core/auth/on-authenticated"
import { isAnonymous, pathByName, routeAllows, routeNames, trackBack, type BackTrail } from "./route"

/** the data router an app makes with `createBrowserRouter` (or `createMemoryRouter`, `createHashRouter`) */
export type DataRouter = ReturnType<typeof createBrowserRouter>

// setInterval's delay is a 32-bit signed int: past 2^31-1 ms (24.8 days) the browser fires at once, every tick
const MAX_TIMER_DELAY = 2 ** 31 - 1

export type RegiraLangOptions = {
    /** the active and the fallback language; `"en"` when left out */
    defaultLang?: string
    /** the messages, or a function that loads them, which {@link Regira.start} awaits */
    messages: ITranslationMessages | (() => Promise<ITranslationMessages>)
}
export type RegiraAuthOptions = IAuthOptions & {
    tokenManager: ITokenManager
    axios: HttpClient
    /** `false` installs auth disabled: nothing is gated, and `onAuthenticated` handlers run once (default `true`) */
    enabled?: boolean
    /** checks every route a navigation lands on, and the page on screen when a new token arrives (default `true`) */
    enableRouteGuard?: boolean
    /**
     * the named route a signed-in user is sent to for a page they may not see, with `?url=` the page (default
     * `"forbidden"`); with the route guard on, `start()` rejects when the router has no route of that name. The name
     * goes in the route's own `handle`, not one its `lazy` brings, which is unknown until the route has loaded
     */
    forbiddenRoute?: string
    /** runs whenever the user signs in or out */
    onAuthenticationChange?(auth: IAuthData): void
}
export type RegiraOptions = {
    /** the app's data router; the route guard, `isRequired` and `useNavigateByName` read its routes */
    router?: DataRouter
    lang?: RegiraLangOptions
    /** left out, the app has no auth: `onAuthenticated` handlers run once, and nothing is gated */
    auth?: RegiraAuthOptions
}
export type OnAuthenticatedOptions = {
    /** run the handler straight away when an authenticated token is already present (default `true`) */
    immediate?: boolean
}

/** The app-wide state a React app shares: one per app, made before it renders, and handed to `RegiraProvider`. */
export interface Regira {
    readonly router?: DataRouter
    lang: LangState & {
        /** the messages are in: a view can wait for them before it shows text */
        loaded: Box<boolean>
    }
    /** the auth setup — the service, the token manager, the audience — when the app has auth */
    readonly auth?: IAuth
    authState: AuthState
    /** what the axios interceptor needs of the auth state, for an app that installs it on another axios instance too */
    authSession: AuthSession
    /** the app-wide feedback */
    feedback: FeedbackState
    /**
     * auth started: the stored token was checked. Until then a page is not guarded, as no one is signed in yet. A
     * component reads it as `useAuth().ready`, and re-renders when it flips
     */
    ready: Box<boolean>

    /**
     * Loads the messages, and starts auth: the bearer header, a check of the stored token, the timer that checks it
     * again before it expires, the route guard, and the interceptor that asks for a sign-in after a 401 — in the order
     * the Vue plugin installs them. Call it once, before or after the first render.
     */
    start(): Promise<void>
    /**
     * Stops the token timer, the route guard and every subscription the app made, takes its interceptors off the
     * axios instance, and hands back the error translator it replaced. A `start()` still checking the stored token
     * installs nothing more once it is done, and a `start()` after it installs no auth.
     */
    dispose(): void
    /**
     * Runs `handler` whenever an authenticated token arrives — signing in, a refresh, a stored token restored on a
     * reload — for app-lifetime work. Returns the function that stops it. A component uses `useOnAuthenticated`.
     */
    onAuthenticated(handler: () => unknown, options?: OnAuthenticatedOptions): () => void
    /** the URL of a named route of the router; throws for a name no route has */
    pathByName(route: Parameters<typeof pathByName>[1]): string
}

/** the stores a hook subscribes to: one per part, so a language switch does not re-render what reads auth */
export type RegiraStores = { lang: BoxStore; auth: BoxStore; feedback: BoxStore }
const STORES = Symbol("regira.stores")
export const storesOf = (regira: Regira): RegiraStores => (regira as unknown as Record<symbol, RegiraStores>)[STORES]!
/** what `onAuthenticated` watches: a hook compares it across a pause of its subscription to tell whether a token came */
const AUTH_SIGNAL = Symbol("regira.authSignal")
export const authSignalOf = (regira: Regira): (() => AuthSignal) => (regira as unknown as Record<symbol, () => AuthSignal>)[AUTH_SIGNAL]!
/** the router's entry before the current one, for a details page's way back to the overview it came from */
const BACK = Symbol("regira.back")
export const backOf = (regira: Regira): BackTrail | undefined => (regira as unknown as Record<symbol, BackTrail | undefined>)[BACK]

// The live apps' error translators, newest last: the newest is the default, and when the last app goes, the default
// it found is handed back. One app is the usual case; a test makes and disposes many.
const translators: Array<ErrorTranslator> = []
let translatorBefore: ErrorTranslator | undefined
function registerTranslator(translator: ErrorTranslator) {
    const replaced = setDefaultErrorTranslator(translator)
    if (translators.length === 0) translatorBefore = replaced
    translators.push(translator)
}
function unregisterTranslator(translator: ErrorTranslator) {
    const index = translators.indexOf(translator)
    if (index === -1) return
    translators.splice(index, 1)
    setDefaultErrorTranslator(translators[translators.length - 1] ?? translatorBefore)
}

export function createRegira({ router, lang: langOptions, auth: authOptions }: RegiraOptions = {}): Regira {
    const stores: RegiraStores = { lang: createBoxStore(), auth: createBoxStore(), feedback: createBoxStore() }

    const langState = createLangState({ box: stores.lang.box })
    const lang = Object.assign(langState, { loaded: stores.lang.box(false) })
    // the default error translator: this app's messages, in the active language and else the fallback one
    const translator: ErrorTranslator = (message, args) =>
        lang.messages.value[message] == null ? undefined : lang.translate(message, fillArgs(args))
    registerTranslator(translator)

    const enabled = authOptions?.enabled ?? true
    const auth = authOptions ? createAuth({ ...authOptions, enabled }) : undefined
    const matches = () => router?.state.matches ?? []
    const authState = createAuthState({ box: stores.auth.box, service: () => auth?.service, isAnonymousRoute: () => isAnonymous(matches()) })
    // `clientApp` lives in the service options, outside any box: a switch notifies the readers itself
    const setClientApp = authState.setClientApp
    authState.setClientApp = (value) => {
        setClientApp(value)
        stores.auth.notify()
    }
    const authSession: AuthSession = {
        isAuthenticated: authState.isAuthenticated,
        authData: () => authState.authData.value,
        validateToken: authState.validateToken,
        requireAuth: () => void (authState.authRequired.value = true),
    }
    const ready = stores.auth.box(false)
    const feedback = createFeedback({ box: stores.feedback.box })

    const stops: Array<() => void> = []
    let disposed = false
    // `isRequired` reads the route: a navigation re-renders what reads auth
    if (router) stops.push(router.subscribe(() => stores.auth.notify()))
    // made with the regira, before a RouterProvider renders the router, so it has seen every navigation a page shows
    const trail = router ? trackBack(router) : undefined
    if (trail) stops.push(trail.stop)

    const watched = {
        // an app without auth, or with auth installed disabled, has no token to wait for: nothing is gated there
        disabled: () => !auth || !enabled,
        authData: () => authState.authData.value,
    }
    const authSignal = createOnAuthenticated({ ...watched, handler: () => {} }).signal
    function onAuthenticated(handler: () => unknown, { immediate = true }: OnAuthenticatedOptions = {}) {
        const { signal, onSignal } = createOnAuthenticated({ ...watched, handler })
        let last = signal()
        if (immediate) onSignal(last)
        return stores.auth.subscribe(() => {
            const next = signal()
            if (next !== last) onSignal((last = next))
        })
    }

    function pathOf(route: Parameters<typeof pathByName>[1]) {
        if (!router) throw new Error("createRegira({ router }) was given no router to find the route in")
        return pathByName(router.routes, route)
    }

    /** the guard: a page marked for signed-in users asks for a sign-in, and one they may not see sends them away */
    function checkRoute() {
        if (!router || !authState.enabled.value || !ready.value) return
        const current = matches()
        if (isAnonymous(current)) return
        if (!authState.isAuthenticated()) {
            authState.authRequired.value = true
            return
        }
        if (!routeAllows(current, authView(authState, ready.value))) {
            const { pathname, search, hash } = router.state.location
            // the guard runs in the router's subscription: an error there would stop the router notifying the rest
            try {
                const to = pathOf({ name: forbiddenRoute(), search: { url: pathname + search + hash } })
                void router.navigate(to, { replace: true })
            } catch (error) {
                console.error(error)
            }
        }
    }

    const forbiddenRoute = () => authOptions?.forbiddenRoute ?? "forbidden"

    let started: Promise<void> | undefined
    async function startAuth() {
        // a disposed app stays stopped: nothing it would install could be taken off again
        if (disposed) return
        if (!auth || !authOptions) {
            ready.value = true
            return
        }
        const { axios, tokenManager, tokenOrigins, enableRouteGuard = true, onAuthenticationChange = () => {} } = authOptions
        authState.enabled.value = enabled
        if (!enabled) {
            onAuthenticationChange({ isAuthenticated: false } as IAuthData)
            ready.value = true
            return
        }
        // names come from the routes' own `handle`: one a `lazy` route brings is unknown until that route has loaded
        if (enableRouteGuard && router && !routeNames(router.routes).has(forbiddenRoute())) {
            throw new Error(
                `The route guard sends a refused page to the route named "${forbiddenRoute()}", which the router lacks: ` +
                    `add one with \`handle: { name: "${forbiddenRoute()}", allowAnonymous: true }\`, or name another in \`auth.forbiddenRoute\``
            )
        }
        const bearer = installBearerHeader(axios, tokenManager, { tokenOrigins })
        stops.push(() => axios.interceptors.request.eject(bearer))

        let tokenTimer: ReturnType<typeof setInterval> | undefined
        let wasAuthenticated = authState.isAuthenticated()
        stops.push(() => clearInterval(tokenTimer))
        stops.push(
            stores.auth.subscribe(() => {
                const isAuthenticated = authState.isAuthenticated()
                if (isAuthenticated === wasAuthenticated) return
                wasAuthenticated = isAuthenticated
                clearInterval(tokenTimer)
                // a token without exp (expires 0) has no lifetime to time a check by; the 401 interceptor still signs
                // it out once the server refuses it
                const { expires } = authState.authData.value
                if (isAuthenticated && expires > 0) {
                    // triggers the sign-in prompt when the token becomes invalid
                    tokenTimer = setInterval(() => void authState.validateToken(), Math.min(expires * 1000, MAX_TIMER_DELAY))
                }
                onAuthenticationChange(authState.authData.value)
            })
        )

        // check the saved (cookie, localStorage) token
        await authState.validateToken()
        if (disposed) return
        ready.value = true
        if (enableRouteGuard && router) {
            checkRoute()
            stops.push(router.subscribe((state) => state.navigation.state === "idle" && checkRoute()))
            // a new token changes who may see the page on screen without any navigation
            let token = authState.authData.value.token
            stops.push(
                stores.auth.subscribe(() => {
                    if (authState.authData.value.token === token) return
                    token = authState.authData.value.token
                    checkRoute()
                })
            )
        }
        // sign the user out when the token is refused, so the sign-in prompt can appear
        const logout = autoLogoutOnFailedRequest(axios, authSession, { tokenOrigins })
        stops.push(() => axios.interceptors.response.eject(logout))
    }
    async function startLang() {
        if (!langOptions) {
            lang.loaded.value = true
            return
        }
        const { defaultLang = "en", messages } = langOptions
        lang.setLangCode(defaultLang)
        lang.fallbackLangCode.value = defaultLang
        lang.replaceMessages(typeof messages === "function" ? await messages() : messages)
        lang.loaded.value = true
    }

    const regira: Regira = {
        router,
        lang,
        auth,
        authState,
        authSession,
        feedback,
        ready,
        start: () => (started ??= Promise.all([startLang(), startAuth()]).then(() => {})),
        dispose() {
            disposed = true
            stops.splice(0).forEach((stop) => stop())
            unregisterTranslator(translator)
        },
        onAuthenticated,
        pathByName: pathOf,
    }
    Object.defineProperty(regira, STORES, { value: stores })
    Object.defineProperty(regira, AUTH_SIGNAL, { value: authSignal })
    Object.defineProperty(regira, BACK, { value: trail })
    return regira
}

/** what a component reads of the auth state on this render */
export interface AuthView {
    /**
     * auth started: the stored token was checked (`regira.ready`). Until then no one is signed in yet, so a view that
     * shows who is signed in, or sends a visitor to sign in, waits for it
     */
    ready: boolean
    enabled: boolean
    setEnabled(value: boolean): void
    authData: IAuthData
    setAuthData(value: IAuthData): void
    /** a sign-in is needed: what a sign-in prompt shows for */
    authRequired: boolean
    setAuthRequired(value: boolean): void

    /** auth is enabled and the page is not open to anonymous visitors */
    isRequired: boolean
    isAuthenticated: boolean
    displayName: string | undefined
    hasPermission(permission: string): boolean
    hasRole(role: string): boolean
    hasClaim(type: string, value?: string): boolean
    getClaimValue(type: string): string | Array<string> | undefined
    /** the JWT audience, read from the service options, which own it, each time it is read: the view keeps no copy */
    readonly clientApp: string | undefined
    setClientApp(value?: string): void

    login(input: { username: string; password: string }): Promise<boolean>
    validateToken(): Promise<boolean>
    /** Re-issues the token: `o` is sent as the query string of `POST auth/refresh/` (e.g. `{ tenantId }`). */
    refresh(o?: Record<string, unknown>): Promise<boolean>
    logout(): void
}

export function authView(state: AuthState, ready: boolean): AuthView {
    return {
        ready,
        enabled: state.enabled.value,
        setEnabled: (value) => void (state.enabled.value = value),
        authData: state.authData.value,
        setAuthData: (value) => void (state.authData.value = value),
        authRequired: state.authRequired.value,
        setAuthRequired: (value) => void (state.authRequired.value = value),
        isRequired: state.isRequired(),
        isAuthenticated: state.isAuthenticated(),
        displayName: state.displayName(),
        hasPermission: state.hasPermission,
        hasRole: state.hasRole,
        hasClaim: state.hasClaim,
        getClaimValue: state.getClaimValue,
        get clientApp() {
            return state.clientApp()
        },
        setClientApp: state.setClientApp,
        login: state.login,
        validateToken: state.validateToken,
        refresh: state.refresh,
        logout: state.logout,
    }
}
