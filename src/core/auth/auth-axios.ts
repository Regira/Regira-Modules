import { startsWith } from "../../utilities/string-utility"
import type { HttpClient, HttpRequestConfig } from "../http/client"
import { maskAxiosError } from "./error-logging"
import { createTokenScope } from "./token-scope"
import type { IAuthData } from "./AuthData"
import type { ITokenManager } from "./token-manager"

export type BearerOptions = {
    /** the origins besides the `baseURL`'s that get the token; see `IAuthOptions.tokenOrigins` */
    tokenOrigins?: Array<string>
}

export function addBearerHeader<T extends HttpClient>(axios: T, tokenManager: ITokenManager, options?: BearerOptions): T {
    installBearerHeader(axios, tokenManager, options)
    return axios
}

/**
 * installs the request interceptor that sets `Authorization: Bearer <token>` on a request to the `baseURL`'s origin or
 * one of `tokenOrigins`; returns its id, for `eject`
 */
export function installBearerHeader(axios: HttpClient, tokenManager: ITokenManager, { tokenOrigins }: BearerOptions = {}): number {
    const inScope = createTokenScope(axios, tokenOrigins)
    return axios.interceptors.request.use((config: HttpRequestConfig) => {
        if (tokenManager.token && inScope(config)) {
            config.headers ??= {}
            config.headers["Authorization"] = `Bearer ${tokenManager.token}`
        }
        return config
    })
}

/** what the interceptor needs of the auth state */
export type AuthSession = {
    isAuthenticated(): boolean
    authData(): IAuthData | undefined
    validateToken(): Promise<boolean>
    /** flags that a sign-in is needed, which prompts the login popup */
    requireAuth(): void
}

/**
 * installs the response interceptor that asks for a sign-in after a 401 from an origin that gets the token; returns its
 * id, for `eject`
 */
export function autoLogoutOnFailedRequest(axios: HttpClient, session: AuthSession, { tokenOrigins }: BearerOptions = {}): number {
    const inScope = createTokenScope(axios, tokenOrigins)
    return axios.interceptors.response.use(
        (response) => response,
        async (error) => {
            const { config } = error
            // Every failed request passes through here, so nothing that reaches this line may carry a
            // credential to the console — `maskAxiosError` logs the error field by field with the request's
            // Authorization header, body and query masked (see error-logging.ts). Nothing is mutated, so the
            // error rejected below still holds the real header for a retry to reuse. The axios instance is
            // not logged at all — noise, and a leak vector for any default header.
            // The signed-in user is logged by NAMED field, never as `{ ...authData }`: `_decodedToken`
            // is private to TypeScript only, so a spread ships the whole decoded claim bag — every custom
            // claim the issuer put in the token — into telemetry that captures console output verbatim.
            // These four are the diagnostics that make a failed request readable, and none is replayable.
            const { isAuthenticated, userId, name, role } = session.authData() ?? ({} as IAuthData)
            console.error("axios error", { error: maskAxiosError(error), auth: { isAuthenticated, userId, name, role } })
            // Deliberately narrower than error-logging's `isAuthUrl`: this decides whether a 401 should log
            // the user out, and only the `auth/` calls made with a token (validate, refresh, password) may
            // skip that. A failed login is not exempted — it needs no exemption, since `isAuthenticated` is
            // false while logging in. A request that failed before it was built carries no config at all.
            // Nor does a 401 of another origin count: the token was not sent there, so it says nothing about the
            // session, and signing in again would not help.
            const isRefused = [401 /*, 403*/].includes(error.response?.status) && inScope(config ?? {})
            if (isRefused && !startsWith(config?.url || "", "auth/", true)) {
                session.requireAuth()
                // will log user out when token expired and prompt login popup
                if (session.isAuthenticated()) {
                    await session.validateToken()
                }
            }
            return Promise.reject(error)
        }
    )
}
