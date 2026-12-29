import type { HttpClient, HttpRequestConfig } from "../http/client"

/** `scheme://host[:port]` of a URL, a relative one read against the page; `undefined` when there is no page to read it against */
function originOf(url: string): string | undefined {
    try {
        const { protocol, host } = new URL(url, globalThis.document?.baseURI ?? globalThis.location?.href)
        // not `URL.origin`: that is "null" for every custom scheme (`capacitor://localhost`), which would make them all equal
        return `${protocol}//${host}`
    } catch {
        return undefined
    }
}

/** the URL a request goes to, put together as axios does: only `scheme://` and `//` leave the `baseURL` out */
function fullUrl(baseURL: string | undefined, url = ""): string {
    if (!baseURL || /^([a-z][a-z\d+\-.]*:)?\/\//i.test(url)) return url
    return url ? `${baseURL.replace(/\/+$/, "")}/${url.replace(/^\/+/, "")}` : baseURL
}

function parseTokenOrigin(value: string): string {
    // without a scheme it would read as a path of the page, and hand the token to the page's own origin
    const origin = /^[a-z][a-z\d+\-.]*:\/\/[^/]/i.test(value) ? originOf(value) : undefined
    if (origin == null)
        throw new Error(`auth.tokenOrigins: "${value}" is not an origin. Write it with its scheme, as in "https://files.example.com".`)
    return origin
}

/**
 * Tells whether a request may carry the bearer token: it goes to the origin of the client's own `baseURL` (the page's
 * origin without one), or to one of `tokenOrigins`. An absolute URL, or a `baseURL` given with the request, can lead
 * anywhere else, and the token is not that host's to read.
 */
export function createTokenScope(http: HttpClient, tokenOrigins: Array<string> = []) {
    const allowed = new Set<string | undefined>(tokenOrigins.map(parseTokenOrigin))
    return ({ baseURL, url }: HttpRequestConfig): boolean => {
        // read per request: an app may set `defaults.baseURL` after auth is installed
        const apiBase = http.defaults?.baseURL
        const origin = originOf(fullUrl(baseURL ?? apiBase, url))
        return origin === originOf(apiBase ?? "") || allowed.has(origin)
    }
}
